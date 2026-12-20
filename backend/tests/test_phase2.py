from datetime import datetime, timedelta, timezone
from bson import ObjectId
import pytest

from app.services.scheduler_service import run_qr_maintenance_job
from tests.conftest import auth_headers, login_as


@pytest.mark.asyncio
async def test_qr_pin_login_lockout_and_success(client, test_db):
    priya = await login_as(client, "priya.sharma@example.org")
    rohan = await login_as(client, "rohan.gupta@example.org")
    tanya = await login_as(client, "tanya.verma@example.org")  # pending volunteer

    # Pending volunteer cannot get QR ID token
    assert (await client.get("/api/qr/my-id-token", headers=auth_headers(tanya["access_token"]))).status_code == 403

    qr_res = await client.get("/api/qr/my-id-token", headers=auth_headers(priya["access_token"]))
    assert qr_res.status_code == 200
    qr_token = qr_res.json()["token"]
    assert qr_res.json()["qr_data_uri"].startswith("data:image/png;base64,")

    rohan_qr = (await client.get("/api/qr/my-id-token", headers=auth_headers(rohan["access_token"]))).json()["token"]

    # Photographed QR with wrong PIN fails and triggers per-account & per-IP lockout after 5 attempts
    ip1 = {"X-Forwarded-For": "198.51.100.40"}
    for _ in range(5):
        bad = await client.post("/api/auth/qr-login", json={"qr_token": qr_token, "pin": "999999"}, headers=ip1)
        assert bad.status_code == 401

    # Different IP attempting Priya's QR -> locked out per account (429)
    acct_locked = await client.post(
        "/api/auth/qr-login",
        json={"qr_token": qr_token, "pin": "123456"},
        headers={"X-Forwarded-For": "198.51.100.77"},
    )
    assert acct_locked.status_code == 429

    # Same IP attempting Rohan's QR -> locked out per IP (429)
    ip_locked = await client.post(
        "/api/auth/qr-login",
        json={"qr_token": rohan_qr, "pin": "123456"},
        headers=ip1,
    )
    assert ip_locked.status_code == 429

    # Valid Rohan QR + PIN from clean IP succeeds
    ok = await client.post(
        "/api/auth/qr-login",
        json={"qr_token": rohan_qr, "pin": "123456"},
        headers={"X-Forwarded-For": "198.51.100.88"},
    )
    assert ok.status_code == 200
    assert ok.json()["user"]["email"] == "rohan.gupta@example.org"


@pytest.mark.asyncio
async def test_qr_grace_period_vs_immediate_revocation_and_suspension(client, test_db):
    admin = await login_as(client, "admin@sevaconnect.org")
    coord = await login_as(client, "coord.north@sevaconnect.org")
    priya = await login_as(client, "priya.sharma@example.org")

    events = (await client.get("/api/events?assigned_only=true&bucket=upcoming", headers=auth_headers(coord["access_token"]))).json()["items"]
    delhi_ev = events[0]
    now = datetime.now(timezone.utc)
    await test_db.events.update_one(
        {"_id": ObjectId(delhi_ev["id"])},
        {"$set": {"start_at": now - timedelta(minutes=20), "end_at": now + timedelta(hours=3), "status": "open"}},
    )

    # Priya gets offline cached QR v1
    qr_v1 = (await client.get("/api/qr/my-id-token", headers=auth_headers(priya["access_token"]))).json()["token"]

    # Simulate scheduled 30-day rotation
    await test_db.users.update_one(
        {"_id": ObjectId(priya["user"]["id"])},
        {"$set": {"qr_rotated_at": datetime.now(timezone.utc) - timedelta(days=31)}},
    )
    maint = await run_qr_maintenance_job(test_db)
    assert maint["rotated_qrs"] >= 1

    # Cached v1 STILL works during scheduled rotation grace period
    grace_scan = await client.post(
        "/api/qr/scan-volunteer",
        json={"qr_token": qr_v1, "event_id": delhi_ev["id"], "action": "checkin"},
        headers=auth_headers(coord["access_token"]),
    )
    assert grace_scan.status_code == 200, grace_scan.text

    # Manual revocation immediately clears grace period and rejects v1 AND latest v2
    qr_v2 = (await client.get("/api/qr/my-id-token", headers=auth_headers(priya["access_token"]))).json()["token"]
    revoke_res = await client.post(
        f"/api/qr/users/{priya['user']['id']}/revoke",
        headers=auth_headers(admin["access_token"]),
    )
    assert revoke_res.status_code == 200

    for old_tok in (qr_v1, qr_v2):
        rejected = await client.post(
            "/api/qr/scan-volunteer",
            json={"qr_token": old_tok, "event_id": delhi_ev["id"], "action": "checkin"},
            headers=auth_headers(coord["access_token"]),
        )
        assert rejected.status_code == 403

    # Suspending volunteer immediately revokes even latest issued QR
    qr_v3 = (await client.get("/api/qr/my-id-token", headers=auth_headers(priya["access_token"]))).json()["token"]
    await client.patch(
        f"/api/volunteers/{priya['user']['id']}/status",
        json={"status": "suspended", "reason": "Policy check"},
        headers=auth_headers(admin["access_token"]),
    )
    susp_scan = await client.post(
        "/api/qr/scan-volunteer",
        json={"qr_token": qr_v3, "event_id": delhi_ev["id"], "action": "checkin"},
        headers=auth_headers(coord["access_token"]),
    )
    assert susp_scan.status_code == 403


@pytest.mark.asyncio
async def test_event_self_checkin_window_geofence_and_attendance_approval(client, test_db):
    admin = await login_as(client, "admin@sevaconnect.org")
    coord_west = await login_as(client, "coord.west@sevaconnect.org")
    priya = await login_as(client, "priya.sharma@example.org")
    rohan = await login_as(client, "rohan.gupta@example.org")

    now = datetime.now(timezone.utc)

    # Create a future event (outside check-in window) and a live event (inside window + geofence)
    future_ev = (
        await client.post(
            "/api/events",
            json={
                "title": "Future Literacy Drive",
                "description": "Starts in 5 days so self check-in should fail.",
                "cause": "Education",
                "start_at": (now + timedelta(days=5)).isoformat(),
                "end_at": (now + timedelta(days=5, hours=4)).isoformat(),
                "address": "Connaught Place",
                "city": "New Delhi",
                "lat": 28.63,
                "lng": 77.22,
                "volunteers_needed": 5,
            },
            headers=auth_headers(admin["access_token"]),
        )
    ).json()

    live_ev = (
        await client.post(
            "/api/events",
            json={
                "title": "Live Relief Camp",
                "description": "Active now with strict 200m geofence.",
                "cause": "Disaster Relief",
                "start_at": (now + timedelta(minutes=1)).isoformat(),
                "end_at": (now + timedelta(hours=3)).isoformat(),
                "address": "India Gate",
                "city": "New Delhi",
                "lat": 28.6129,
                "lng": 77.2295,
                "geofence_radius_m": 200,
                "require_geofence": True,
                "volunteers_needed": 5,
            },
            headers=auth_headers(admin["access_token"]),
        )
    ).json()
    await test_db.events.update_one(
        {"_id": ObjectId(live_ev["id"])},
        {"$set": {"start_at": now - timedelta(hours=3), "end_at": now + timedelta(hours=3)}},
    )

    # Approve Priya for both events
    for ev_id in (future_ev["id"], live_ev["id"]):
        app = (
            await client.post(f"/api/events/{ev_id}/apply", json={}, headers=auth_headers(priya["access_token"]))
        ).json()
        await client.patch(
            f"/api/applications/{app['id']}",
            json={"status": "approved"},
            headers=auth_headers(admin["access_token"]),
        )

    # Unassigned coordinator (west) cannot fetch event QR or scan for Delhi event
    assert (
        await client.get(f"/api/qr/events/{live_ev['id']}/token", headers=auth_headers(coord_west["access_token"]))
    ).status_code == 403

    future_qr = (
        await client.get(f"/api/qr/events/{future_ev['id']}/token", headers=auth_headers(admin["access_token"]))
    ).json()["token"]
    live_qr = (
        await client.get(f"/api/qr/events/{live_ev['id']}/token", headers=auth_headers(admin["access_token"]))
    ).json()["token"]

    # Future event self check-in fails (outside window)
    assert (
        await client.post(
            "/api/qr/self-checkin",
            json={"qr_token": future_qr, "lat": 28.63, "lng": 77.22},
            headers=auth_headers(priya["access_token"]),
        )
    ).status_code == 403

    # Live event self check-in fails if GPS missing or >200m away
    assert (
        await client.post(
            "/api/qr/self-checkin",
            json={"qr_token": live_qr},
            headers=auth_headers(priya["access_token"]),
        )
    ).status_code == 403
    assert (
        await client.post(
            "/api/qr/self-checkin",
            json={"qr_token": live_qr, "lat": 28.65, "lng": 77.25},
            headers=auth_headers(priya["access_token"]),
        )
    ).status_code == 403

    # Inside geofence succeeds; duplicate within 60s rejected
    ok_in = await client.post(
        "/api/qr/self-checkin",
        json={"qr_token": live_qr, "lat": 28.6130, "lng": 77.2295},
        headers=auth_headers(priya["access_token"]),
    )
    assert ok_in.status_code == 200
    assert ok_in.json()["action"] == "checkin"

    dup = await client.post(
        "/api/qr/self-checkin",
        json={"qr_token": live_qr, "lat": 28.6130, "lng": 77.2295},
        headers=auth_headers(priya["access_token"]),
    )
    assert dup.status_code == 409

    # Admin check-in + offline checkout (>60s later) for Rohan + attendance approval
    rohan_qr = (await client.get("/api/qr/my-id-token", headers=auth_headers(rohan["access_token"]))).json()["token"]
    t_in = now - timedelta(hours=2)
    t_out = now
    scan_in = await client.post(
        "/api/qr/scan-volunteer",
        json={"qr_token": rohan_qr, "event_id": live_ev["id"], "action": "checkin", "scanned_at_offline": t_in.isoformat()},
        headers=auth_headers(admin["access_token"]),
    )
    assert scan_in.status_code == 200
    scan_out = await client.post(
        "/api/qr/scan-volunteer",
        json={"qr_token": rohan_qr, "event_id": live_ev["id"], "action": "checkout", "scanned_at_offline": t_out.isoformat()},
        headers=auth_headers(admin["access_token"]),
    )
    assert scan_out.status_code == 200
    att_id = scan_out.json()["attendance"]["id"]
    assert scan_out.json()["attendance"]["duration_hours"] == 2.0

    # Pending hours don't update total_verified_hours until approved
    rohan_before = (await client.get("/api/volunteers/me", headers=auth_headers(rohan["access_token"]))).json()
    assert rohan_before["total_verified_hours"] == 16.0  # seeded value

    # Approve attendance -> recomputes from actual approved attendance records (2.0 hrs)
    app_att = await client.patch(
        f"/api/attendance/{att_id}/approve",
        json={"approval_status": "adjusted", "adjusted_hours": 2.5, "notes": "Verified + setup"},
        headers=auth_headers(admin["access_token"]),
    )
    assert app_att.status_code == 200
    assert app_att.json()["approval_status"] == "adjusted"

    rohan_after = (await client.get("/api/volunteers/me", headers=auth_headers(rohan["access_token"]))).json()
    assert rohan_after["total_verified_hours"] >= 2.5

    # Scan ledger captured all attempts
    scans = (await client.get(f"/api/qr/scans?event_id={live_ev['id']}", headers=auth_headers(admin["access_token"]))).json()["items"]
    outcomes = {s["outcome"] for s in scans}
    assert "success" in outcomes
    assert "outside_geofence" in outcomes
    assert "duplicate" in outcomes
