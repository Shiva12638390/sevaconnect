import asyncio
from datetime import datetime, timedelta, timezone
from bson import ObjectId
import pytest
from mongomock_motor import AsyncMongoMockClient
from starlette.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.config import get_settings
from app.dependencies import get_db
from app.main import create_app
import app.main as main_module
import app.routers.communications as comm_router
from app.seed import seed_database
from app.services.scheduler_service import MAX_REMINDER_ATTEMPTS, run_shift_reminder_job
from tests.conftest import auth_headers, login_as


@pytest.mark.asyncio
async def test_shift_reminder_retry_queue_and_delivery(test_db):
    priya = await test_db.users.find_one({"email": "priya.sharma@example.org"})
    rohan = await test_db.users.find_one({"email": "rohan.gupta@example.org"})
    assert priya and rohan

    lit_event = await test_db.events.find_one({"title": {"$regex": "Weekend Literacy"}})
    assert lit_event
    now = datetime.now(timezone.utc)

    # Shift A inside 24h window for Priya (tests 3 failures -> failed_permanent)
    shift_a_id = (
        await test_db.shifts.insert_one(
            {
                "event_id": lit_event["_id"],
                "title": "Evening Pack Test Shift",
                "description": "Test reminder queue",
                "start_at": now + timedelta(hours=10),
                "end_at": now + timedelta(hours=13),
                "capacity": 5,
                "assigned_volunteer_ids": [priya["_id"]],
                "required_skills": [],
                "created_at": now,
            }
        )
    ).inserted_id

    async def always_fail(db, **kwargs) -> bool:
        return False

    async def always_succeed(db, **kwargs) -> bool:
        return True

    # Attempt 1: transient failure -> stays pending, sent_at remains None
    res1 = await run_shift_reminder_job(test_db, email_sender=always_fail, sms_sender=always_fail)
    assert res1["enqueued"] >= 1
    assert res1["retried"] >= 1
    assert res1["sent"] == 0

    rem = await test_db.reminder_deliveries.find_one(
        {"shift_id": shift_a_id, "volunteer_id": priya["_id"], "reminder_type": "24h", "channel": "email"}
    )
    assert rem is not None
    assert rem["status"] == "pending"
    assert rem["attempts"] == 1
    assert rem["sent_at"] is None

    # Attempt 2 & 3 -> reaches MAX_REMINDER_ATTEMPTS and transitions to failed_permanent
    for expected_attempts in range(2, MAX_REMINDER_ATTEMPTS + 1):
        await test_db.reminder_deliveries.update_one(
            {"_id": rem["_id"]},
            {"$set": {"next_retry_at": now - timedelta(seconds=10)}},
        )
        res_retry = await run_shift_reminder_job(test_db, email_sender=always_fail, sms_sender=always_fail)
        rem = await test_db.reminder_deliveries.find_one({"_id": rem["_id"]})
        assert rem["attempts"] == expected_attempts
        if expected_attempts < MAX_REMINDER_ATTEMPTS:
            assert rem["status"] == "pending"
        else:
            assert res_retry["failed_permanent"] >= 1
            assert rem["status"] == "failed_permanent"

    # Shift B inside 2h window for Rohan: fail once, then recover on retry
    shift_b_id = (
        await test_db.shifts.insert_one(
            {
                "event_id": lit_event["_id"],
                "title": "Urgent Morning Intake",
                "description": "Test retry recovery",
                "start_at": now + timedelta(hours=1, minutes=20),
                "end_at": now + timedelta(hours=4),
                "capacity": 4,
                "assigned_volunteer_ids": [rohan["_id"]],
                "required_skills": [],
                "created_at": now,
            }
        )
    ).inserted_id

    await run_shift_reminder_job(test_db, email_sender=always_fail, sms_sender=always_fail)
    rem_b = await test_db.reminder_deliveries.find_one(
        {"shift_id": shift_b_id, "volunteer_id": rohan["_id"], "reminder_type": "2h", "channel": "email"}
    )
    assert rem_b is not None
    assert rem_b["status"] == "pending"
    assert rem_b["attempts"] == 1

    # Make due again (both 24h & 2h reminders for shift B) and deliver successfully
    await test_db.reminder_deliveries.update_many(
        {"shift_id": shift_b_id},
        {"$set": {"next_retry_at": now - timedelta(seconds=5)}},
    )
    res_ok = await run_shift_reminder_job(test_db, email_sender=always_succeed, sms_sender=always_succeed)
    assert res_ok["sent"] >= 2

    rem_b_after = await test_db.reminder_deliveries.find_one({"_id": rem_b["_id"]})
    assert rem_b_after["status"] == "sent"
    assert rem_b_after["sent_at"] is not None

    notif = await test_db.notifications.find_one({"user_id": rohan["_id"], "type": "shift_reminder"})
    assert notif is not None


@pytest.mark.asyncio
async def test_scoped_announcements_and_bulk_communications(client, test_db):
    admin = await login_as(client, "admin@sevaconnect.org")
    coord_north = await login_as(client, "coord.north@sevaconnect.org")
    coord_west = await login_as(client, "coord.west@sevaconnect.org")
    priya = await login_as(client, "priya.sharma@example.org")

    lit_ev = await test_db.events.find_one({"title": {"$regex": "Weekend Literacy"}})
    bandra_ev = await test_db.events.find_one({"title": {"$regex": "Bandra Beach"}})
    assert lit_ev and bandra_ev

    # Coordinator cannot post global announcement -> 403
    deny_global = await client.post(
        "/api/announcements",
        json={"title": "Global Test", "body": "Should fail", "scope": "global", "target_role": "all"},
        headers=auth_headers(coord_north["access_token"]),
    )
    assert deny_global.status_code == 403

    # Coordinator cannot post on unassigned event -> 403
    deny_other = await client.post(
        "/api/announcements",
        json={
            "title": "West Beach Update",
            "body": "Unauthorized coord",
            "scope": "event",
            "event_id": str(bandra_ev["_id"]),
            "target_role": "volunteer",
        },
        headers=auth_headers(coord_north["access_token"]),
    )
    assert deny_other.status_code == 403

    # North coordinator posts on assigned event -> 201
    ok_north = await client.post(
        "/api/announcements",
        json={
            "title": "Gate 2 Parking Info",
            "body": "Enter from North Gate with QR card.",
            "scope": "event",
            "event_id": str(lit_ev["_id"]),
            "target_role": "volunteer",
            "pinned": True,
        },
        headers=auth_headers(coord_north["access_token"]),
    )
    assert ok_north.status_code == 201

    # West coordinator posts on Bandra Beach event -> 201
    ok_west = await client.post(
        "/api/announcements",
        json={
            "title": "Bandra Tide Alert",
            "body": "Bring rubber boots.",
            "scope": "event",
            "event_id": str(bandra_ev["_id"]),
            "target_role": "volunteer",
        },
        headers=auth_headers(coord_west["access_token"]),
    )
    assert ok_west.status_code == 201

    # Admin posts global announcement -> 201
    ok_admin = await client.post(
        "/api/announcements",
        json={
            "title": "Annual Safety Briefing",
            "body": "All approved volunteers review safety guidelines.",
            "scope": "global",
            "target_role": "volunteer",
            "pinned": True,
        },
        headers=auth_headers(admin["access_token"]),
    )
    assert ok_admin.status_code == 201

    # Priya sees global + North Literacy Camp announcement, NOT Bandra Beach announcement
    priya_ann = await client.get("/api/announcements", headers=auth_headers(priya["access_token"]))
    assert priya_ann.status_code == 200
    titles = {item["title"] for item in priya_ann.json()["items"]}
    assert "Gate 2 Parking Info" in titles
    assert "Annual Safety Briefing" in titles
    assert "Bandra Tide Alert" not in titles

    # Volunteer denied bulk communication -> 403
    deny_bulk = await client.post(
        "/api/communications/bulk",
        json={"subject": "Test", "body": "Denied", "channels": ["in_app"]},
        headers=auth_headers(priya["access_token"]),
    )
    assert deny_bulk.status_code == 403

    # Admin bulk message filtered to New Delhi volunteers -> 200
    bulk_res = await client.post(
        "/api/communications/bulk",
        json={
            "subject": "Delhi NCR Dispatch",
            "body": "Please confirm your weekend availability.",
            "role": "volunteer",
            "city": "New Delhi",
            "channels": ["email", "sms", "in_app"],
        },
        headers=auth_headers(admin["access_token"]),
    )
    assert bulk_res.status_code == 200
    counts = bulk_res.json()
    assert counts["recipients"] >= 4
    assert counts["email"] == counts["recipients"]
    assert counts["in_app"] == counts["recipients"]


@pytest.mark.asyncio
async def test_emergency_nearby_callout_and_volunteer_response(client, test_db):
    admin = await login_as(client, "admin@sevaconnect.org")
    priya = await login_as(client, "priya.sharma@example.org")
    divya = await login_as(client, "divya.menon@example.org")  # Bengaluru

    # Broadcast emergency callout in central New Delhi requiring "teaching"
    callout_res = await client.post(
        "/api/communications/emergency-callout",
        json={
            "title": "Urgent Shelter Classroom Setup",
            "message": "Need teaching volunteers within 15 km of Connaught Place.",
            "urgency": "critical",
            "lat": 28.6250,
            "lng": 77.2150,
            "radius_km": 15,
            "required_skills": ["teaching"],
        },
        headers=auth_headers(admin["access_token"]),
    )
    assert callout_res.status_code == 201, callout_res.text
    callout = callout_res.json()
    assert callout["notified_count"] >= 1

    # Verify geo + skill isolation in DB document
    callout_doc = await test_db.emergency_callouts.find_one({"_id": ObjectId(callout["id"])})
    assert ObjectId(priya["user"]["id"]) in callout_doc["notified_volunteer_ids"]
    assert ObjectId(divya["user"]["id"]) not in callout_doc["notified_volunteer_ids"]

    # Priya sees callout, responds "I Can Respond", count increments & user_responded flips True
    list_before = await client.get("/api/communications/emergency-callouts", headers=auth_headers(priya["access_token"]))
    assert list_before.status_code == 200
    target_before = next(c for c in list_before.json()["items"] if c["id"] == callout["id"])
    assert target_before["user_responded"] is False

    respond_res = await client.post(
        f"/api/communications/emergency-callouts/{callout['id']}/respond",
        headers=auth_headers(priya["access_token"]),
    )
    assert respond_res.status_code == 200
    assert respond_res.json()["responded_count"] == 1

    list_after = await client.get("/api/communications/emergency-callouts", headers=auth_headers(priya["access_token"]))
    target_after = next(c for c in list_after.json()["items"] if c["id"] == callout["id"])
    assert target_after["user_responded"] is True


@pytest.mark.asyncio
async def test_badges_leaderboard_and_feedback_comment_restrictions(client, test_db):
    admin = await login_as(client, "admin@sevaconnect.org")
    coord_north = await login_as(client, "coord.north@sevaconnect.org")
    coord_west = await login_as(client, "coord.west@sevaconnect.org")
    vikram = await login_as(client, "vikram.singh@example.org")
    rohan = await login_as(client, "rohan.gupta@example.org")
    divya = await login_as(client, "divya.menon@example.org")

    drill_ev = await test_db.events.find_one({"title": {"$regex": "Emergency Flood Preparedness Drill"}})
    assert drill_ev
    drill_id = str(drill_ev["_id"])

    # Approve Vikram's pending attendance on Completed Drill adjusted to 10.5 hours -> unlocks badges!
    vikram_att = await test_db.attendance.find_one(
        {"event_id": drill_ev["_id"], "volunteer_id": ObjectId(vikram["user"]["id"])}
    )
    assert vikram_att is not None

    app_res = await client.patch(
        f"/api/attendance/{vikram_att['_id']}/approve",
        json={"approval_status": "adjusted", "adjusted_hours": 10.5, "notes": "Verified full day drill + debrief"},
        headers=auth_headers(coord_north["access_token"]),
    )
    assert app_res.status_code == 200, app_res.text
    awarded_keys = {b["key"] for b in app_res.json()["new_badges"]}
    assert "hours_10" in awarded_keys

    # Gamification /me reflects milestones and earned flags
    me_gam = await client.get("/api/gamification/me", headers=auth_headers(vikram["access_token"]))
    assert me_gam.status_code == 200
    assert me_gam.json()["total_verified_hours"] == 10.5
    earned_milestones = {m["key"] for m in me_gam.json()["milestones"] if m["earned"]}
    assert {"first_shift", "hours_10", "multi_skill"}.issubset(earned_milestones)

    # Leaderboard ranks approved volunteers & supports city filtering
    lb_all = await client.get("/api/gamification/leaderboard", headers=auth_headers(vikram["access_token"]))
    assert lb_all.status_code == 200
    lb_items = lb_all.json()["items"]
    assert len(lb_items) >= 5
    hours_list = [row["total_verified_hours"] for row in lb_items]
    assert hours_list == sorted(hours_list, reverse=True)

    lb_mumbai = await client.get("/api/gamification/leaderboard?city=Mumbai", headers=auth_headers(vikram["access_token"]))
    assert lb_mumbai.status_code == 200
    assert all(row["city"] == "Mumbai" for row in lb_mumbai.json()["items"])

    # Non-participant Divya cannot submit feedback -> 403
    fb_deny = await client.post(
        f"/api/events/{drill_id}/feedback",
        json={"rating": 5, "organization_rating": 5, "safety_rating": 5, "comment": "Looks nice"},
        headers=auth_headers(divya["access_token"]),
    )
    assert fb_deny.status_code == 403

    # Rohan already has seeded feedback on drill_ev -> duplicate 409
    fb_dup = await client.post(
        f"/api/events/{drill_id}/feedback",
        json={"rating": 4, "organization_rating": 4, "safety_rating": 5, "comment": "Second try"},
        headers=auth_headers(rohan["access_token"]),
    )
    assert fb_dup.status_code == 409

    # Vikram (participant) submits anonymous feedback -> 201
    fb_ok = await client.post(
        f"/api/events/{drill_id}/feedback",
        json={
            "rating": 4,
            "organization_rating": 5,
            "safety_rating": 4,
            "comment": "Need extra drinking water coolers at checkpoint 2.",
            "anonymous": True,
        },
        headers=auth_headers(vikram["access_token"]),
    )
    assert fb_ok.status_code == 201

    # Strict comment restriction: Volunteer & unassigned Coordinator see summary stats ONLY, empty comments
    for token in (vikram["access_token"], divya["access_token"], coord_west["access_token"]):
        fb_view = await client.get(f"/api/events/{drill_id}/feedback", headers=auth_headers(token))
        assert fb_view.status_code == 200
        data = fb_view.json()
        assert data["rating_count"] == 2
        assert data["average_rating"] == 4.5
        assert data["comments_restricted"] is True
        assert data["comments"] == []

    # Assigned Coordinator & Admin see raw comments (respecting anonymous flag)
    fb_coord = await client.get(f"/api/events/{drill_id}/feedback", headers=auth_headers(coord_north["access_token"]))
    assert fb_coord.status_code == 200
    assert fb_coord.json()["comments_restricted"] is False
    assert len(fb_coord.json()["comments"]) == 2
    assert any("checkpoint 2" in c["comment"] and c["author"] == "Anonymous Volunteer" for c in fb_coord.json()["comments"])

    fb_admin = await client.get(f"/api/events/{drill_id}/feedback", headers=auth_headers(admin["access_token"]))
    assert fb_admin.status_code == 200
    assert fb_admin.json()["comments_restricted"] is False
    assert len(fb_admin.json()["comments"]) == 2


@pytest.mark.asyncio
async def test_analytics_overview_and_audit_logs_admin_only(client):
    admin = await login_as(client, "admin@sevaconnect.org")
    coord = await login_as(client, "coord.north@sevaconnect.org")
    priya = await login_as(client, "priya.sharma@example.org")

    for tok in (coord["access_token"], priya["access_token"]):
        assert (await client.get("/api/analytics/overview", headers=auth_headers(tok))).status_code == 403
        assert (await client.get("/api/admin/audit-logs", headers=auth_headers(tok))).status_code == 403

    ov = await client.get("/api/analytics/overview", headers=auth_headers(admin["access_token"]))
    assert ov.status_code == 200
    body = ov.json()
    assert body["kpis"]["total_volunteers"] >= 20
    assert body["kpis"]["total_events"] >= 8
    assert len(body["hours_by_cause"]) >= 1
    assert len(body["volunteers_by_status"]) >= 1
    assert len(body["volunteers_by_city"]) >= 1
    assert len(body["top_volunteers"]) >= 1

    # Perform an audited action, then verify audit log filtering
    await client.post(
        "/api/announcements",
        json={"title": "Audit Smoke Notice", "body": "Verify audit trail", "scope": "global"},
        headers=auth_headers(admin["access_token"]),
    )
    logs = await client.get(
        "/api/admin/audit-logs?action=announcement_created&resource_type=announcement",
        headers=auth_headers(admin["access_token"]),
    )
    assert logs.status_code == 200
    assert logs.json()["total"] >= 1
    assert logs.json()["items"][0]["action"] == "announcement_created"


def test_event_chat_websocket_one_time_ticket_and_member_isolation(temp_upload_dir, monkeypatch):
    monkeypatch.setenv("ENV", "development")
    get_settings.cache_clear()
    mock_client = AsyncMongoMockClient()
    ws_db = mock_client["ngo_vms_ws_test"]
    asyncio.run(seed_database(ws_db, demo_password="Password123!", demo_pin="123456"))

    async def _fake_connect():
        return ws_db

    async def _fake_close():
        return None

    monkeypatch.setattr(main_module, "connect_to_mongo", _fake_connect)
    monkeypatch.setattr(main_module, "close_mongo_connection", _fake_close)
    monkeypatch.setattr(main_module, "start_scheduler", lambda db: None)
    monkeypatch.setattr(main_module, "stop_scheduler", lambda: None)
    monkeypatch.setattr(comm_router, "get_database", lambda: ws_db)

    app = create_app()
    app.dependency_overrides[get_db] = lambda: ws_db

    try:
        with TestClient(app) as tc:
            priya_login = tc.post("/api/auth/login", json={"email": "priya.sharma@example.org", "password": "Password123!"}).json()
            divya_login = tc.post("/api/auth/login", json={"email": "divya.menon@example.org", "password": "Password123!"}).json()
            coord_west_login = tc.post("/api/auth/login", json={"email": "coord.west@sevaconnect.org", "password": "Password123!"}).json()

            events_resp = tc.get("/api/events?q=Literacy", headers=auth_headers(priya_login["access_token"]))
            lit_event = events_resp.json()["items"][0]
            assert "Literacy" in lit_event["title"]
            lit_id = lit_event["id"]

            # Non-member volunteer & unassigned coordinator cannot mint WS ticket -> 403
            assert tc.post(
                f"/api/events/{lit_id}/chat/ws-ticket",
                headers=auth_headers(divya_login["access_token"]),
            ).status_code == 403
            assert tc.post(
                f"/api/events/{lit_id}/chat/ws-ticket",
                headers=auth_headers(coord_west_login["access_token"]),
            ).status_code == 403

            # Reject passing JWT directly in WebSocket query string (code 4401)
            with pytest.raises(WebSocketDisconnect) as exc_jwt:
                with tc.websocket_connect(f"/ws/events/{lit_id}/chat?token={priya_login['access_token']}"):
                    pass
            assert exc_jwt.value.code == 4401

            # Approved event member (Priya) mints one-time ticket
            t_resp = tc.post(
                f"/api/events/{lit_id}/chat/ws-ticket",
                headers=auth_headers(priya_login["access_token"]),
            )
            assert t_resp.status_code == 200
            ticket = t_resp.json()["ticket"]

            # Connect with valid one-time ticket, send message, receive broadcast
            with tc.websocket_connect(f"/ws/events/{lit_id}/chat?ticket={ticket}") as ws:
                ws.send_json({"content": "Arrived at Gandhi Peace Centre! <script>"})
                msg = ws.receive_json()
                assert msg["sender_name"] == "Priya Sharma"
                assert "&lt;script&gt;" in msg["content"]

            # Reusing same one-time ticket is rejected (4401)
            with pytest.raises(WebSocketDisconnect) as exc_reuse:
                with tc.websocket_connect(f"/ws/events/{lit_id}/chat?ticket={ticket}"):
                    pass
            assert exc_reuse.value.code == 4401

            # Persisted in GET messages history for approved members
            hist = tc.get(
                f"/api/events/{lit_id}/messages",
                headers=auth_headers(priya_login["access_token"]),
            )
            assert hist.status_code == 200
            assert hist.json()["total"] >= 1
            assert any("Gandhi Peace Centre" in m["content"] for m in hist.json()["items"])
    finally:
        app.dependency_overrides.clear()
