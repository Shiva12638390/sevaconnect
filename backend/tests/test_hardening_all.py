import csv
import io
from datetime import datetime, timedelta, timezone
from bson import ObjectId
from PIL import Image
import pypdfium2 as pdfium
import pytest
from mongomock_motor import AsyncMongoMockClient

from app.services.scheduler_service import run_event_lifecycle_job
from scripts.migrate_and_reconcile import migrate_and_reconcile
from tests.conftest import auth_headers, login_as


def _make_png_bytes(color=(15, 118, 110)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=color).save(buf, format="PNG")
    return buf.getvalue()


@pytest.mark.asyncio
async def test_issue1_limits_past_date_rejection_xss_and_structured_address(client):
    admin = await login_as(client, "admin@sevaconnect.org")
    priya = await login_as(client, "priya.sharma@example.org")
    now = datetime.now(timezone.utc)

    # Boundaries accepted: title=100, desc=1000, volunteers_needed=10000, full_name=60
    ok_ev = await client.post(
        "/api/events",
        json={
            "title": "E" * 100,
            "description": "D" * 1000,
            "cause": "Education",
            "start_at": (now + timedelta(days=3)).isoformat(),
            "end_at": (now + timedelta(days=3, hours=4)).isoformat(),
            "house_building": "14B",
            "street": "MG Road",
            "area": "Indiranagar",
            "landmark": "Near Metro",
            "state": "Karnataka",
            "city": "Bengaluru",
            "pincode": "560001",
            "volunteers_needed": 10000,
        },
        headers=auth_headers(admin["access_token"]),
    )
    assert ok_ev.status_code == 201, ok_ev.text
    ev_json = ok_ev.json()
    assert ev_json["house_building"] == "14B"
    assert ev_json["area"] == "Indiranagar"
    assert ev_json["state"] == "Karnataka"
    assert "14B" in ev_json["address"]

    # Over boundaries rejected: title=101, desc=1001, volunteers_needed=10001, past start_at
    for bad_payload in (
        {"title": "E" * 101},
        {"description": "D" * 1001},
        {"volunteers_needed": 10001},
        {"start_at": (now - timedelta(minutes=15)).isoformat()},
    ):
        base = {
            "title": "Valid Title",
            "description": "Valid event description text.",
            "cause": "Education",
            "start_at": (now + timedelta(days=2)).isoformat(),
            "end_at": (now + timedelta(days=2, hours=3)).isoformat(),
            "address": "Connaught Place",
            "city": "New Delhi",
            "volunteers_needed": 10,
        }
        base.update(bad_payload)
        res = await client.post("/api/events", json=base, headers=auth_headers(admin["access_token"]))
        assert res.status_code == 422, bad_payload

    # full_name max 60 accepted, 61 rejected; XSS tags stripped cleanly
    ok_name = await client.put(
        "/api/volunteers/me",
        json={
            "full_name": "A" * 60,
            "bio": "<script>alert(1)</script><b>Community Helper</b>",
            "house_building": "Flat 4",
            "street": "Park Street",
            "area": "Sector 15",
            "state": "Delhi",
        },
        headers=auth_headers(priya["access_token"]),
    )
    assert ok_name.status_code == 200, ok_name.text
    assert "<script>" not in ok_name.json()["bio"]
    assert "<b>" not in ok_name.json()["bio"]
    assert "Community Helper" in ok_name.json()["bio"]
    assert ok_name.json()["house_building"] == "Flat 4"
    assert ok_name.json()["state"] == "Delhi"

    bad_name = await client.put(
        "/api/volunteers/me",
        json={"full_name": "A" * 61},
        headers=auth_headers(priya["access_token"]),
    )
    assert bad_name.status_code == 422


@pytest.mark.asyncio
async def test_issue4_kannada_hindi_and_60char_name_pdfs(client, test_db):
    admin = await login_as(client, "admin@sevaconnect.org")
    rohan = await login_as(client, "rohan.gupta@example.org")
    priya = await login_as(client, "priya.sharma@example.org")

    events = (await client.get("/api/events", headers=auth_headers(admin["access_token"]))).json()["items"]
    completed_ev = next(e for e in events if e["status"] == "completed")

    # Kannada name (valid single Indian script) + 60-char Latin name
    for name in ("ಕನ್ನಡ ಸ್ವಯಂಸೇವಕ", "प्रिया शर्मा", "M" * 60):
        upd = await client.put(
            "/api/volunteers/me",
            json={"full_name": name},
            headers=auth_headers(priya["access_token"]),
        )
        assert upd.status_code == 200, (name, upd.text)
        id_pdf = await client.get("/api/reports/volunteers/me/id-card.pdf", headers=auth_headers(priya["access_token"]))
        assert id_pdf.status_code == 200
        doc = pdfium.PdfDocument(id_pdf.content)
        assert len(doc) >= 1
        assert doc[0].render(scale=1).width > 300

    # Certificate in Kannada for Rohan
    await client.put(
        "/api/volunteers/me",
        json={"full_name": "ರೋಹನ್ ಗುಪ್ತಾ"},
        headers=auth_headers(rohan["access_token"]),
    )
    cert_pdf = await client.get(
        f"/api/reports/volunteers/me/certificate/{completed_ev['id']}.pdf",
        headers=auth_headers(rohan["access_token"]),
    )
    assert cert_pdf.status_code == 200
    cert_doc = pdfium.PdfDocument(cert_pdf.content)
    assert len(cert_doc) >= 1
    assert cert_doc[0].render(scale=1).width > 400


@pytest.mark.asyncio
async def test_issue5_lifecycle_cron_closes_overdue_events_shifts_and_blocks_mutations(client, test_db):
    admin = await login_as(client, "admin@sevaconnect.org")
    priya = await login_as(client, "priya.sharma@example.org")
    rohan = await login_as(client, "rohan.gupta@example.org")
    now = datetime.now(timezone.utc)

    ev = (
        await client.post(
            "/api/events",
            json={
                "title": "Lifecycle Overdue Camp",
                "description": "Tests automatic event + shift closure and mutation blocks.",
                "cause": "Environment",
                "start_at": (now + timedelta(minutes=1)).isoformat(),
                "end_at": (now + timedelta(hours=3)).isoformat(),
                "address": "Lodhi Garden",
                "city": "New Delhi",
                "volunteers_needed": 5,
            },
            headers=auth_headers(admin["access_token"]),
        )
    ).json()

    sh = (
        await client.post(
            f"/api/events/{ev['id']}/shifts",
            json={
                "title": "Morning Shift",
                "start_at": (now + timedelta(minutes=2)).isoformat(),
                "end_at": (now + timedelta(hours=2)).isoformat(),
                "capacity": 3,
            },
            headers=auth_headers(admin["access_token"]),
        )
    ).json()

    app_priya = (
        await client.post(f"/api/events/{ev['id']}/apply", json={}, headers=auth_headers(priya["access_token"]))
    ).json()
    await client.patch(
        f"/api/applications/{app_priya['id']}",
        json={"status": "approved"},
        headers=auth_headers(admin["access_token"]),
    )
    app_rohan_pending = (
        await client.post(f"/api/events/{ev['id']}/apply", json={}, headers=auth_headers(rohan["access_token"]))
    ).json()

    # Create an open attendance record and move event end_at into the past
    await test_db.events.update_one(
        {"_id": ObjectId(ev["id"])},
        {"$set": {"start_at": now - timedelta(hours=4), "end_at": now - timedelta(minutes=5)}},
    )
    await test_db.shifts.update_one(
        {"_id": ObjectId(sh["id"])},
        {"$set": {"start_at": now - timedelta(hours=4), "end_at": now - timedelta(minutes=5)}},
    )
    await test_db.attendance.insert_one(
        {
            "event_id": ObjectId(ev["id"]),
            "volunteer_id": ObjectId(priya["user"]["id"]),
            "check_in_at": now - timedelta(hours=3),
            "check_out_at": None,
            "duration_hours": 0.0,
            "method": "self_qr",
            "approval_status": "pending",
            "notes": "Self check-in",
            "created_at": now - timedelta(hours=3),
        }
    )

    summary = await run_event_lifecycle_job(test_db)
    assert summary["completed_events"] >= 1
    assert summary["closed_shifts"] >= 1
    assert summary["auto_checked_out"] >= 1

    ev_after = await test_db.events.find_one({"_id": ObjectId(ev["id"])})
    sh_after = await test_db.shifts.find_one({"_id": ObjectId(sh["id"])})
    att_after = await test_db.attendance.find_one({"event_id": ObjectId(ev["id"])})
    assert ev_after["status"] == "completed"
    assert sh_after["status"] == "closed"
    assert att_after["approval_status"] == "incomplete"
    assert att_after["checkout_method"] == "auto_checkout"
    assert att_after["duration_hours"] <= 3.92  # capped at event end_at

    # All mutations on ended/completed event are blocked with 409
    assert (
        await client.put(
            f"/api/events/{ev['id']}",
            json={"title": "Edited"},
            headers=auth_headers(admin["access_token"]),
        )
    ).status_code == 409
    assert (
        await client.patch(
            f"/api/events/{ev['id']}/status",
            json={"status": "open"},
            headers=auth_headers(admin["access_token"]),
        )
    ).status_code == 409
    assert (
        await client.post(
            f"/api/events/{ev['id']}/shifts",
            json={
                "title": "Late Shift",
                "start_at": (now + timedelta(hours=1)).isoformat(),
                "end_at": (now + timedelta(hours=2)).isoformat(),
                "capacity": 2,
            },
            headers=auth_headers(admin["access_token"]),
        )
    ).status_code == 409
    assert (
        await client.patch(
            f"/api/applications/{app_rohan_pending['id']}",
            json={"status": "approved"},
            headers=auth_headers(admin["access_token"]),
        )
    ).status_code == 409
    assert (
        await client.post(f"/api/shifts/{sh['id']}/signup", headers=auth_headers(priya["access_token"]))
    ).status_code == 409
    # Withdrawing a pending application remains allowed
    wd = await client.delete(
        f"/api/applications/{app_rohan_pending['id']}",
        headers=auth_headers(rohan["access_token"]),
    )
    assert wd.status_code == 200


@pytest.mark.asyncio
async def test_issue6_capping_overlap_and_incomplete_audit_adjustment(client, test_db):
    admin = await login_as(client, "admin@sevaconnect.org")
    priya = await login_as(client, "priya.sharma@example.org")
    now = datetime.now(timezone.utc)

    # Completed event from [now - 5h, now - 2h] (3 hours max)
    ev = (
        await client.post(
            "/api/events",
            json={
                "title": "Past Capping Event",
                "description": "Verify manual hours cap to scheduled window.",
                "cause": "Healthcare",
                "start_at": (now + timedelta(minutes=1)).isoformat(),
                "end_at": (now + timedelta(hours=3)).isoformat(),
                "address": "AIIMS Gate",
                "city": "New Delhi",
                "volunteers_needed": 5,
            },
            headers=auth_headers(admin["access_token"]),
        )
    ).json()
    app = (
        await client.post(f"/api/events/{ev['id']}/apply", json={}, headers=auth_headers(priya["access_token"]))
    ).json()
    await client.patch(
        f"/api/applications/{app['id']}",
        json={"status": "approved"},
        headers=auth_headers(admin["access_token"]),
    )

    ev_start = now - timedelta(hours=5)
    ev_end = now - timedelta(hours=2)
    await test_db.events.update_one(
        {"_id": ObjectId(ev["id"])},
        {"$set": {"start_at": ev_start, "end_at": ev_end, "status": "completed"}},
    )

    # 0-overlap rejected (400)
    no_overlap = await client.post(
        "/api/attendance/manual",
        json={
            "event_id": ev["id"],
            "check_in_at": (now - timedelta(hours=8)).isoformat(),
            "check_out_at": (now - timedelta(hours=6)).isoformat(),
            "notes": "Outside window",
        },
        headers=auth_headers(priya["access_token"]),
    )
    assert no_overlap.status_code == 400

    # Submitting 6 hours overlapping [ev_start - 1h, ev_end + 2h] is capped to 3.0h
    capped_res = await client.post(
        "/api/attendance/manual",
        json={
            "event_id": ev["id"],
            "check_in_at": (ev_start - timedelta(hours=1)).isoformat(),
            "check_out_at": (ev_end + timedelta(hours=1, minutes=30)).isoformat(),
            "notes": "Arrived early and stayed late",
        },
        headers=auth_headers(priya["access_token"]),
    )
    assert capped_res.status_code == 201, capped_res.text
    assert capped_res.json()["duration_hours"] == 3.0
    att_id = capped_res.json()["id"]

    # Overlapping attendance on same window rejected with 409
    overlap_res = await client.post(
        "/api/attendance/manual",
        json={
            "event_id": ev["id"],
            "check_in_at": (ev_start + timedelta(minutes=30)).isoformat(),
            "check_out_at": (ev_end - timedelta(minutes=30)).isoformat(),
            "notes": "Duplicate overlapping session",
        },
        headers=auth_headers(priya["access_token"]),
    )
    assert overlap_res.status_code == 409

    # Mark incomplete and require >=3 char audit note when approving/adjusting
    await test_db.attendance.update_one({"_id": ObjectId(att_id)}, {"$set": {"approval_status": "incomplete"}})
    no_note = await client.patch(
        f"/api/attendance/{att_id}/approve",
        json={"approval_status": "approved", "notes": "ok"},
        headers=auth_headers(admin["access_token"]),
    )
    assert no_note.status_code == 400

    adj_ok = await client.patch(
        f"/api/attendance/{att_id}/approve",
        json={"approval_status": "adjusted", "adjusted_hours": 2.5, "notes": "Verified partial shift"},
        headers=auth_headers(admin["access_token"]),
    )
    assert adj_ok.status_code == 200
    assert adj_ok.json()["duration_hours"] == 2.5

    # Check audit log captured before_value & after_value
    audit_doc = await test_db.audit_logs.find_one({"resource_id": att_id, "action": "attendance_adjusted"})
    assert audit_doc is not None
    assert audit_doc["before_value"]["approval_status"] == "incomplete"
    assert audit_doc["after_value"]["duration_hours"] == 2.5


@pytest.mark.asyncio
async def test_issue7_events_buckets_today_only_stats_drafts_and_cover(client, test_db):
    admin = await login_as(client, "admin@sevaconnect.org")
    priya = await login_as(client, "priya.sharma@example.org")
    now = datetime.now(timezone.utc)

    # Create a draft event and an ongoing/today event
    draft_ev = (
        await client.post(
            "/api/events",
            json={
                "title": "Secret Draft Event",
                "description": "Only staff should see drafts.",
                "cause": "Education",
                "start_at": (now + timedelta(days=4)).isoformat(),
                "end_at": (now + timedelta(days=4, hours=3)).isoformat(),
                "address": "Connaught Place",
                "city": "New Delhi",
                "volunteers_needed": 5,
                "status": "draft",
            },
            headers=auth_headers(admin["access_token"]),
        )
    ).json()
    assert draft_ev["status"] == "draft"
    assert draft_ev["nearby_alerts_sent"] == 0

    # Volunteer cannot see draft in /events or /events/public or bucket=drafts
    vol_all = (await client.get("/api/events", headers=auth_headers(priya["access_token"]))).json()
    assert all(e["id"] != draft_ev["id"] for e in vol_all["items"])
    vol_drafts = (await client.get("/api/events?bucket=drafts", headers=auth_headers(priya["access_token"]))).json()
    assert vol_drafts["items"] == []
    pub_res = (await client.get("/api/events/public")).json()
    assert all(e["id"] != draft_ev["id"] for e in pub_res["items"])

    # Admin sees draft in bucket=drafts
    adm_drafts = (await client.get("/api/events?bucket=drafts", headers=auth_headers(admin["access_token"]))).json()
    assert any(e["id"] == draft_ev["id"] for e in adm_drafts["items"])

    # Cover image upload & public read
    cov_up = await client.post(
        f"/api/events/{draft_ev['id']}/cover",
        files={"file": ("cover.png", _make_png_bytes(), "image/png")},
        headers=auth_headers(admin["access_token"]),
    )
    assert cov_up.status_code == 200
    assert cov_up.json()["has_cover_image"] is True
    assert cov_up.json()["cover_image_url"] == f"/api/events/{draft_ev['id']}/cover"
    cov_get = await client.get(f"/api/events/{draft_ev['id']}/cover")
    assert cov_get.status_code == 200
    assert cov_get.content.startswith(b"\x89PNG")

    # Today + ongoing event + stats
    live_ev = (
        await client.post(
            "/api/events",
            json={
                "title": "Today Ongoing Drive",
                "description": "Running right now in IST today.",
                "cause": "Food Security",
                "start_at": (now + timedelta(minutes=1)).isoformat(),
                "end_at": (now + timedelta(hours=2)).isoformat(),
                "address": "India Gate",
                "city": "New Delhi",
                "volunteers_needed": 10,
            },
            headers=auth_headers(admin["access_token"]),
        )
    ).json()
    await test_db.events.update_one(
        {"_id": ObjectId(live_ev["id"])},
        {"$set": {"start_at": now - timedelta(minutes=30)}},
    )

    ongoing_res = (await client.get("/api/events?bucket=ongoing&today_only=true&include_stats=true", headers=auth_headers(admin["access_token"]))).json()
    assert "page" in ongoing_res and "total_all" in ongoing_res
    found = next(e for e in ongoing_res["items"] if e["id"] == live_ev["id"])
    assert "stats" in found
    assert set(found["stats"].keys()) == {"registrations_count", "confirmed_count", "checked_in_count", "verified_hours"}

    # sort_by=registrations & sort_by=hours work cleanly
    by_regs = await client.get("/api/events?sort_by=registrations&sort_dir=desc&include_stats=true", headers=auth_headers(admin["access_token"]))
    assert by_regs.status_code == 200
    reg_counts = [e["stats"]["registrations_count"] for e in by_regs.json()["items"]]
    assert reg_counts == sorted(reg_counts, reverse=True)

    by_hrs = await client.get("/api/events?sort_by=hours&sort_dir=desc&include_stats=true", headers=auth_headers(admin["access_token"]))
    assert by_hrs.status_code == 200
    hrs_vals = [e["stats"]["verified_hours"] for e in by_hrs.json()["items"]]
    assert hrs_vals == sorted(hrs_vals, reverse=True)


@pytest.mark.asyncio
async def test_issue8_and_issue9_geofence_ping_and_single_use_attendance_pass(client, test_db):
    admin = await login_as(client, "admin@sevaconnect.org")
    priya = await login_as(client, "priya.sharma@example.org")
    rohan = await login_as(client, "rohan.gupta@example.org")
    now = datetime.now(timezone.utc)

    ev = (
        await client.post(
            "/api/events",
            json={
                "title": "Geofence & Pass Event",
                "description": "Tests geofence-ping and single-use attendance pass.",
                "cause": "Disaster Relief",
                "start_at": (now + timedelta(minutes=1)).isoformat(),
                "end_at": (now + timedelta(hours=3)).isoformat(),
                "address": "Connaught Place",
                "city": "New Delhi",
                "lat": 28.6315,
                "lng": 77.2167,
                "geofence_radius_m": 150,
                "volunteers_needed": 5,
            },
            headers=auth_headers(admin["access_token"]),
        )
    ).json()
    await test_db.events.update_one(
        {"_id": ObjectId(ev["id"])},
        {"$set": {"start_at": now - timedelta(minutes=30)}},
    )

    for v in (priya, rohan):
        app = (
            await client.post(f"/api/events/{ev['id']}/apply", json={}, headers=auth_headers(v["access_token"]))
        ).json()
        await client.patch(
            f"/api/applications/{app['id']}",
            json={"status": "approved"},
            headers=auth_headers(admin["access_token"]),
        )

    # Poor GPS accuracy >150m rejected (400)
    poor_gps = await client.post(
        "/api/attendance/geofence-ping",
        json={"event_id": ev["id"], "lat": 28.6315, "lng": 77.2167, "accuracy_m": 250},
        headers=auth_headers(priya["access_token"]),
    )
    assert poor_gps.status_code == 400

    # Outside geofence returns action=outside
    outside = await client.post(
        "/api/attendance/geofence-ping",
        json={"event_id": ev["id"], "lat": 28.65, "lng": 77.25, "accuracy_m": 15},
        headers=auth_headers(priya["access_token"]),
    )
    assert outside.status_code == 200
    assert outside.json()["action"] == "outside"

    # Inside geofence checks in with method=geofence
    inside = await client.post(
        "/api/attendance/geofence-ping",
        json={"event_id": ev["id"], "lat": 28.6315, "lng": 77.2167, "accuracy_m": 10},
        headers=auth_headers(priya["access_token"]),
    )
    assert inside.status_code == 200
    assert inside.json()["action"] == "checkin"
    assert inside.json()["attendance"]["method"] == "geofence"
    att_id = inside.json()["attendance"]["id"]

    # Backdate check_in_at by 10 minutes, ping outside -> checks out via geofence
    await test_db.attendance.update_one(
        {"_id": ObjectId(att_id)},
        {"$set": {"check_in_at": now - timedelta(minutes=10)}},
    )
    left_geo = await client.post(
        "/api/attendance/geofence-ping",
        json={"event_id": ev["id"], "lat": 28.65, "lng": 77.25, "accuracy_m": 10},
        headers=auth_headers(priya["access_token"]),
    )
    assert left_geo.status_code == 200
    assert left_geo.json()["action"] == "checkout"
    assert left_geo.json()["attendance"]["duration_hours"] >= 0.15

    # Single-use attendance pass for Rohan
    pass_res = await client.get(f"/api/qr/events/{ev['id']}/pass", headers=auth_headers(rohan["access_token"]))
    assert pass_res.status_code == 200, pass_res.text
    pass_token = pass_res.json()["token"]

    scan_ok = await client.post(
        "/api/qr/scan-volunteer",
        json={"qr_token": pass_token, "event_id": ev["id"], "action": "checkin"},
        headers=auth_headers(admin["access_token"]),
    )
    assert scan_ok.status_code == 200, scan_ok.text
    assert scan_ok.json()["attendance"]["method"] == "attendance_pass_qr"

    # Replaying the same single-use attendance_pass is blocked with 409
    scan_replay = await client.post(
        "/api/qr/scan-volunteer",
        json={"qr_token": pass_token, "event_id": ev["id"], "action": "checkin"},
        headers=auth_headers(admin["access_token"]),
    )
    assert scan_replay.status_code == 409

    scans = await test_db.qr_scans.find({"event_id": ObjectId(ev["id"])}).to_list(length=50)
    assert len(scans) >= 2
    assert any(s["outcome"] == "duplicate" for s in scans)


@pytest.mark.asyncio
async def test_issue11_issue12_analytics_audit_export_bookmarks_nearby_and_reconcile(client, test_db):
    admin = await login_as(client, "admin@sevaconnect.org")
    priya = await login_as(client, "priya.sharma@example.org")
    now = datetime.now(timezone.utc)

    # Bookmarks + /nearby excludes ended/cancelled/draft + sorting
    events = (await client.get("/api/events?bucket=upcoming", headers=auth_headers(priya["access_token"]))).json()["items"]
    target_ev = events[0]
    bm_add = await client.post(f"/api/events/{target_ev['id']}/bookmark", headers=auth_headers(priya["access_token"]))
    assert bm_add.status_code == 200
    assert bm_add.json()["is_bookmarked"] is True

    bm_list = (await client.get("/api/events/bookmarks/me", headers=auth_headers(priya["access_token"]))).json()
    assert any(e["id"] == target_ev["id"] for e in bm_list["items"])
    bm_list2 = (await client.get("/api/volunteers/me/bookmarks", headers=auth_headers(priya["access_token"]))).json()
    assert any(e["id"] == target_ev["id"] for e in bm_list2["items"])

    nearby = (
        await client.get(
            "/api/events/nearby?city=New%20Delhi&radius_km=50&sort_by=spots_left",
            headers=auth_headers(priya["access_token"]),
        )
    ).json()
    assert all(e["status"] in ("open", "full") for e in nearby["items"])
    spots = [e["open_spots"] for e in nearby["items"]]
    assert spots == sorted(spots, reverse=True)
    matched_bm = next((e for e in nearby["items"] if e["id"] == target_ev["id"]), None)
    if matched_bm:
        assert matched_bm["is_bookmarked"] is True

    bm_del = await client.delete(f"/api/events/{target_ev['id']}/bookmark", headers=auth_headers(priya["access_token"]))
    assert bm_del.status_code == 200
    assert bm_del.json()["is_bookmarked"] is False

    # Analytics KPIs match raw DB collections
    ov = (await client.get("/api/analytics/overview", headers=auth_headers(admin["access_token"]))).json()
    kpis = ov["kpis"]
    raw_approved_atts = await test_db.attendance.find({"approval_status": {"$in": ["approved", "adjusted"]}}).to_list(length=None)
    expected_hours = round(sum(float(a.get("duration_hours", 0.0)) for a in raw_approved_atts), 2)
    assert kpis["total_verified_hours"] == expected_hours
    assert kpis["total_volunteers"] == await test_db.users.count_documents({"role": "volunteer"})
    assert kpis["total_events"] == await test_db.events.count_documents({})

    # Date-filtered analytics & impact PDF
    iso_from = (now - timedelta(days=1)).isoformat()
    iso_to = (now + timedelta(days=30)).isoformat()
    ov_filtered = await client.get(
        "/api/analytics/overview",
        params={"date_from": iso_from, "date_to": iso_to},
        headers=auth_headers(admin["access_token"]),
    )
    assert ov_filtered.status_code == 200
    imp_pdf = await client.get(
        "/api/reports/admin/impact.pdf",
        params={"period": "monthly", "date_from": iso_from, "date_to": iso_to},
        headers=auth_headers(admin["access_token"]),
    )
    assert imp_pdf.status_code == 200
    assert imp_pdf.content.startswith(b"%PDF-")

    # Audit log filters + CSV & PDF export
    audit_list = await client.get(
        "/api/admin/audit-logs?actor_role=admin&page=1&page_size=20",
        headers=auth_headers(admin["access_token"]),
    )
    assert audit_list.status_code == 200
    assert "page" in audit_list.json() and "page_size" in audit_list.json()

    audit_csv = await client.get(
        "/api/admin/audit-logs/export.csv?actor_role=admin",
        headers=auth_headers(admin["access_token"]),
    )
    assert audit_csv.status_code == 200
    rows = list(csv.reader(io.StringIO(audit_csv.content.decode("utf-8-sig"))))
    assert len(rows) >= 2

    audit_pdf = await client.get(
        "/api/admin/audit-logs/export.pdf?actor_role=admin",
        headers=auth_headers(admin["access_token"]),
    )
    assert audit_pdf.status_code == 200
    assert audit_pdf.content.startswith(b"%PDF-")
    assert len(pdfium.PdfDocument(audit_pdf.content)) >= 1

    # Migration & reconciliation script dry-run + apply
    mock_client = AsyncMongoMockClient()
    rec_db = mock_client["reconcile_test_db"]
    ev_oid = ObjectId()
    sh_oid = ObjectId()
    vol_oid = ObjectId()
    await rec_db.users.insert_one(
        {
            "_id": vol_oid,
            "email": "rec@example.org",
            "role": "volunteer",
            "status": "approved",
            "total_verified_hours": 99.0,
            "events_completed": 5,
        }
    )
    await rec_db.events.insert_one(
        {
            "_id": ev_oid,
            "title": "Overdue Reconcile Event",
            "status": "open",
            "start_at": now - timedelta(hours=5),
            "end_at": now - timedelta(hours=2),
            "volunteers_needed": 5,
            "approved_count": 9,
        }
    )
    await rec_db.shifts.insert_one(
        {
            "_id": sh_oid,
            "event_id": ev_oid,
            "title": "Shift 1",
            "status": "open",
            "start_at": now - timedelta(hours=5),
            "end_at": now - timedelta(hours=2),
            "capacity": 5,
            "assigned_volunteer_ids": [],
        }
    )
    await rec_db.applications.insert_one(
        {"event_id": ev_oid, "volunteer_id": vol_oid, "status": "approved"}
    )
    await rec_db.attendance.insert_many(
        [
            {
                "event_id": ev_oid,
                "volunteer_id": vol_oid,
                "check_in_at": now - timedelta(hours=5),
                "check_out_at": None,
                "duration_hours": 0.0,
                "approval_status": "pending",
                "notes": "Forgot checkout",
            },
            {
                "event_id": ev_oid,
                "volunteer_id": vol_oid,
                "check_in_at": now - timedelta(hours=5),
                "check_out_at": now - timedelta(hours=1),
                "duration_hours": 8.0,  # exceeds 3h event window!
                "approval_status": "approved",
                "notes": "Over-cap row",
            },
        ]
    )

    dry = await migrate_and_reconcile(rec_db, apply=False)
    assert dry["mode"] == "dry-run"
    assert dry["overdue_events_matched"] == 1
    assert dry["overdue_events_closed"] == 0
    assert dry["open_shifts_matched"] == 1
    assert dry["unclosed_attendance_matched"] == 1
    assert dry["over_cap_attendance_matched"] == 1
    assert dry["event_approved_counts_matched"] == 1
    assert dry["user_totals_matched"] == 1

    applied = await migrate_and_reconcile(rec_db, apply=True)
    assert applied["mode"] == "apply"
    assert applied["overdue_events_closed"] == 1
    assert applied["open_shifts_closed"] == 1
    assert applied["unclosed_attendance_fixed"] == 1
    assert applied["over_cap_attendance_reclamped"] == 1
    assert applied["event_approved_counts_updated"] == 1
    assert applied["user_totals_reconciled"] == 1

    ev_rec = await rec_db.events.find_one({"_id": ev_oid})
    sh_rec = await rec_db.shifts.find_one({"_id": sh_oid})
    user_rec = await rec_db.users.find_one({"_id": vol_oid})
    assert ev_rec["status"] == "completed"
    assert ev_rec["approved_count"] == 1
    assert sh_rec["status"] == "closed"
    assert user_rec["total_verified_hours"] == 3.0
    assert user_rec["events_completed"] == 1


def test_serializers_normalize_naive_utc_datetimes():
    from datetime import datetime, timezone
    from bson import ObjectId
    from app.models.schemas import (
        serialize_attendance,
        serialize_event,
        serialize_shift,
        serialize_user,
    )

    naive = datetime(2026, 12, 20, 6, 30, 0)
    oid = ObjectId()
    ev = serialize_event({"_id": oid, "title": "T", "start_at": naive, "end_at": naive, "created_at": naive})
    sh = serialize_shift({"_id": oid, "event_id": oid, "start_at": naive, "end_at": naive})
    att = serialize_attendance({"_id": oid, "event_id": oid, "volunteer_id": oid, "check_in_at": naive})
    usr = serialize_user({"_id": oid, "email": "u@example.com", "created_at": naive})

    for dt_val in (ev["start_at"], ev["end_at"], sh["start_at"], sh["end_at"], att["check_in_at"], usr["created_at"]):
        assert dt_val is not None
        assert dt_val.tzinfo == timezone.utc
