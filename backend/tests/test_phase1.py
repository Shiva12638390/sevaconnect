import asyncio
import io
from datetime import datetime, timedelta, timezone
from PIL import Image
import pytest

from tests.conftest import auth_headers, login_as


def _make_png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=(15, 118, 110)).save(buf, format="PNG")
    return buf.getvalue()


@pytest.mark.asyncio
async def test_seed_counts_and_health(client, test_db):
    res = await client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["phase"] == 1

    assert await test_db.users.count_documents({"role": "admin"}) == 1
    assert await test_db.users.count_documents({"role": "coordinator"}) == 2
    assert await test_db.users.count_documents({"role": "volunteer"}) == 20
    assert await test_db.events.count_documents({}) == 8
    assert await test_db.shifts.count_documents({}) == 16


@pytest.mark.asyncio
async def test_registration_onboarding_and_qr_pin_validation(client, test_db):
    reg = await client.post(
        "/api/auth/register",
        json={
            "email": "new.vol@example.org",
            "password": "StrongPass1",
            "full_name": "Aarav Desai",
            "skills": ["Teaching", "Logistics"],
            "city": "New Delhi",
            "pincode": "110001",
            "alert_radius_km": 25,
        },
    )
    assert reg.status_code == 201, reg.text
    data = reg.json()
    assert data["user"]["status"] == "pending"
    assert data["user"]["role"] == "volunteer"
    assert data["user"]["lat"] is not None

    vol_token = data["access_token"]
    events = (await client.get("/api/events/public?status=open")).json()["items"]
    open_ev_id = events[0]["id"]

    # Pending volunteer cannot apply yet
    blocked_apply = await client.post(
        f"/api/events/{open_ev_id}/apply",
        json={"note": "Want to help"},
        headers=auth_headers(vol_token),
    )
    assert blocked_apply.status_code == 403

    # QR PIN validation: reject <6 digits and non-digits
    bad_pin = await client.put(
        "/api/volunteers/me/qr-pin",
        json={"pin": "12345", "current_password": "StrongPass1"},
        headers=auth_headers(vol_token),
    )
    assert bad_pin.status_code == 422

    alpha_pin = await client.put(
        "/api/volunteers/me/qr-pin",
        json={"pin": "12ab56", "current_password": "StrongPass1"},
        headers=auth_headers(vol_token),
    )
    assert alpha_pin.status_code == 422

    # Valid >=6 digit PIN requires matching current_password and stores Argon2id slow hash
    wrong_pw = await client.put(
        "/api/volunteers/me/qr-pin",
        json={"pin": "654321", "current_password": "WrongPassword!"},
        headers=auth_headers(vol_token),
    )
    assert wrong_pw.status_code == 403

    ok_pin = await client.put(
        "/api/volunteers/me/qr-pin",
        json={"pin": "654321", "current_password": "StrongPass1"},
        headers=auth_headers(vol_token),
    )
    assert ok_pin.status_code == 200
    stored_user = await test_db.users.find_one({"email": "new.vol@example.org"})
    assert stored_user["qr_pin_hash"].startswith("$argon2")

    # Admin approves volunteer + clears background check
    admin_session = await login_as(client, "admin@sevaconnect.org")
    vol_id = data["user"]["id"]
    approve_res = await client.patch(
        f"/api/volunteers/{vol_id}/status",
        json={"status": "approved", "reason": "Onboarding verified"},
        headers=auth_headers(admin_session["access_token"]),
    )
    assert approve_res.status_code == 200
    assert approve_res.json()["status"] == "approved"

    bg_res = await client.patch(
        f"/api/volunteers/{vol_id}/background-check",
        json={"background_check_status": "cleared", "notes": "ID checked"},
        headers=auth_headers(admin_session["access_token"]),
    )
    assert bg_res.status_code == 200
    assert bg_res.json()["background_check_status"] == "cleared"


@pytest.mark.asyncio
async def test_login_rate_limit_per_account_and_ip_and_password_reset(client, test_db):
    # 5 bad attempts from IP-1 on priya.sharma@example.org
    ip1 = {"X-Forwarded-For": "203.0.113.10"}
    for _ in range(5):
        r = await client.post(
            "/api/auth/login",
            json={"email": "priya.sharma@example.org", "password": "WrongPassword1"},
            headers=ip1,
        )
        assert r.status_code == 401

    # 6th attempt from same IP -> 429
    r_locked_ip = await client.post(
        "/api/auth/login",
        json={"email": "priya.sharma@example.org", "password": "Password123!"},
        headers=ip1,
    )
    assert r_locked_ip.status_code == 429

    # Different IP attempting same account is ALSO locked (per-account lockout)
    r_locked_acct = await client.post(
        "/api/auth/login",
        json={"email": "priya.sharma@example.org", "password": "Password123!"},
        headers={"X-Forwarded-For": "203.0.113.99"},
    )
    assert r_locked_acct.status_code == 429

    # Same IP attempting a different account is ALSO blocked (per-IP lockout)
    r_locked_other_acct = await client.post(
        "/api/auth/login",
        json={"email": "rohan.gupta@example.org", "password": "Password123!"},
        headers=ip1,
    )
    assert r_locked_other_acct.status_code == 429

    # Forgot password & Reset password flow + refresh token revocation
    rohan = await login_as(client, "rohan.gupta@example.org")
    old_refresh = rohan["refresh_token"]

    for _ in range(3):
        fp = await client.post(
            "/api/auth/forgot-password",
            json={"email": "rohan.gupta@example.org"},
            headers={"X-Forwarded-For": "198.51.100.5"},
        )
        assert fp.status_code == 200

    # 4th forgot-password hits rate limit
    fp_limit = await client.post(
        "/api/auth/forgot-password",
        json={"email": "rohan.gupta@example.org"},
        headers={"X-Forwarded-For": "198.51.100.5"},
    )
    assert fp_limit.status_code == 429

    # Extract reset token from dev outbox email
    outbox_mail = await test_db.message_outbox.find_one(
        {"channel": "email", "recipient": "rohan.gupta@example.org"},
        sort=[("created_at", -1)],
    )
    assert outbox_mail is not None
    reset_token = outbox_mail["body"].split("token=")[1].splitlines()[0].strip()

    rp = await client.post(
        "/api/auth/reset-password",
        json={"token": reset_token, "new_password": "NewPassword99!"},
    )
    assert rp.status_code == 200

    # Reusing token fails
    rp_reuse = await client.post(
        "/api/auth/reset-password",
        json={"token": reset_token, "new_password": "NewPassword99!"},
    )
    assert rp_reuse.status_code == 400

    # Old refresh token was revoked by password reset
    ref = await client.post("/api/auth/refresh", json={"refresh_token": old_refresh})
    assert ref.status_code == 401

    # Login with new password works
    rohan_new = await login_as(client, "rohan.gupta@example.org", "NewPassword99!")
    assert rohan_new["access_token"]


@pytest.mark.asyncio
async def test_private_file_upload_validation_and_rbac(client):
    priya = await login_as(client, "priya.sharma@example.org")
    rohan = await login_as(client, "rohan.gupta@example.org")
    coord = await login_as(client, "coord.north@sevaconnect.org")
    admin = await login_as(client, "admin@sevaconnect.org")
    priya_id = priya["user"]["id"]

    # Reject spoofed executable pretending to be jpg
    spoof = await client.post(
        "/api/volunteers/me/id-document",
        files={"file": ("fake.jpg", b"MZ\x90\x00not-a-jpeg", "image/jpeg")},
        headers=auth_headers(priya["access_token"]),
    )
    assert spoof.status_code == 415

    # Reject oversized > 5MB
    oversized = await client.post(
        "/api/volunteers/me/id-document",
        files={"file": ("big.pdf", b"%PDF-1.4\n" + b"0" * (5 * 1024 * 1024 + 100), "application/pdf")},
        headers=auth_headers(priya["access_token"]),
    )
    assert oversized.status_code == 413

    # Valid PNG ID upload succeeds
    valid_png = await client.post(
        "/api/volunteers/me/id-document",
        files={"file": ("id_card.png", _make_png_bytes(), "image/png")},
        headers=auth_headers(priya["access_token"]),
    )
    assert valid_png.status_code == 200

    # Owner and Admin can download; another volunteer and Coordinator are denied (403)
    assert (await client.get(f"/api/volunteers/{priya_id}/id-document", headers=auth_headers(priya["access_token"]))).status_code == 200
    assert (await client.get(f"/api/volunteers/{priya_id}/id-document", headers=auth_headers(admin["access_token"]))).status_code == 200
    assert (await client.get(f"/api/volunteers/{priya_id}/id-document", headers=auth_headers(rohan["access_token"]))).status_code == 403
    assert (await client.get(f"/api/volunteers/{priya_id}/id-document", headers=auth_headers(coord["access_token"]))).status_code == 403


@pytest.mark.asyncio
async def test_coordinator_strict_event_scoping(client):
    coord_north = await login_as(client, "coord.north@sevaconnect.org")
    admin = await login_as(client, "admin@sevaconnect.org")

    # Coordinator north is assigned only to Delhi NCR events, NOT Mumbai events
    all_events = (await client.get("/api/events", headers=auth_headers(admin["access_token"]))).json()["items"]
    mumbai_event = next(e for e in all_events if e["city"] == "Mumbai")
    delhi_event = next(e for e in all_events if e["city"] == "New Delhi")

    # Denied unassigned event applications & suggestions
    assert (
        await client.get(
            f"/api/events/{mumbai_event['id']}/applications",
            headers=auth_headers(coord_north["access_token"]),
        )
    ).status_code == 403
    assert (
        await client.get(
            f"/api/events/{mumbai_event['id']}/suggested-volunteers",
            headers=auth_headers(coord_north["access_token"]),
        )
    ).status_code == 403

    # Allowed on assigned event
    assert (
        await client.get(
            f"/api/events/{delhi_event['id']}/applications",
            headers=auth_headers(coord_north["access_token"]),
        )
    ).status_code == 200

    # Volunteer roster for coord_north excludes Mumbai/Bengaluru volunteers not on North events
    scoped_vols = (
        await client.get("/api/volunteers", headers=auth_headers(coord_north["access_token"]))
    ).json()["items"]
    scoped_emails = {v["email"] for v in scoped_vols}
    assert "priya.sharma@example.org" in scoped_emails
    assert "divya.menon@example.org" not in scoped_emails
    assert all("id_document_meta" not in v for v in scoped_vols)


@pytest.mark.asyncio
async def test_nearby_events_push_alerts_and_atomic_capacity_and_shift_conflicts(client, test_db):
    admin = await login_as(client, "admin@sevaconnect.org")
    priya = await login_as(client, "priya.sharma@example.org")
    rohan = await login_as(client, "rohan.gupta@example.org")
    neha = await login_as(client, "neha.kapoor@example.org")

    # Subscribe Priya to Web Push
    sub_res = await client.post(
        "/api/notifications/push-subscribe",
        json={
            "endpoint": "https://push.example.org/sub/priya-device-1",
            "keys": {"p256dh": "BEl62iUYgUivxIkv69yViEuiBIa-Ib9", "auth": "tBHItJI5svbpez7KI4CCXg"},
        },
        headers=auth_headers(priya["access_token"]),
    )
    assert sub_res.status_code == 201

    # Nearby query by pincode fallback (400050 Bandra Mumbai within 10km)
    nearby_mumbai = await client.get("/api/events/nearby?pincode=400050&radius_km=10")
    assert nearby_mumbai.status_code == 200
    mumbai_items = nearby_mumbai.json()["items"]
    assert len(mumbai_items) >= 1
    assert mumbai_items[0]["distance_km"] <= 10.0

    # Admin creates a 1-spot event in central Delhi -> triggers nearby alerts to Priya (within 25km)
    now = datetime.now(timezone.utc)
    ev_start = now + timedelta(days=14, hours=2)
    ev_end = ev_start + timedelta(hours=4)
    ev_res = await client.post(
        "/api/events",
        json={
            "title": "Connaught Place First-Aid Desk",
            "description": "1-spot rapid medical booth in central Delhi.",
            "cause": "Healthcare",
            "start_at": ev_start.isoformat(),
            "end_at": ev_end.isoformat(),
            "address": "Connaught Place Inner Circle",
            "city": "New Delhi",
            "pincode": "110001",
            "lat": 28.6315,
            "lng": 77.2167,
            "geofence_radius_m": 200,
            "required_skills": ["first_aid"],
            "volunteers_needed": 1,
        },
        headers=auth_headers(admin["access_token"]),
    )
    assert ev_res.status_code == 201, ev_res.text
    created_ev = ev_res.json()
    assert created_ev["nearby_alerts_sent"] >= 1

    priya_notifs = (
        await client.get("/api/notifications", headers=auth_headers(priya["access_token"]))
    ).json()
    assert any("Connaught Place First-Aid Desk" in n["title"] for n in priya_notifs["items"])

    # Create 2 overlapping shifts on the new event (shift A capacity=1)
    sh_a = (
        await client.post(
            f"/api/events/{created_ev['id']}/shifts",
            json={
                "title": "Morning Booth Shift",
                "start_at": ev_start.isoformat(),
                "end_at": (ev_start + timedelta(hours=2)).isoformat(),
                "capacity": 1,
            },
            headers=auth_headers(admin["access_token"]),
        )
    ).json()

    # Create another event & overlapping shift to verify shift conflict detection
    ev2 = (
        await client.post(
            "/api/events",
            json={
                "title": "Overlapping Reading Session",
                "description": "Overlapping educational event for testing shift conflict detection.",
                "cause": "Education",
                "start_at": ev_start.isoformat(),
                "end_at": ev_end.isoformat(),
                "address": "Mandi House",
                "city": "New Delhi",
                "pincode": "110001",
                "volunteers_needed": 5,
            },
            headers=auth_headers(admin["access_token"]),
        )
    ).json()
    sh_overlap = (
        await client.post(
            f"/api/events/{ev2['id']}/shifts",
            json={
                "title": "Overlapping Teaching Slot",
                "start_at": (ev_start + timedelta(minutes=30)).isoformat(),
                "end_at": (ev_start + timedelta(hours=2, minutes=30)).isoformat(),
                "capacity": 3,
            },
            headers=auth_headers(admin["access_token"]),
        )
    ).json()

    # Unapproved volunteer cannot sign up for shift (403)
    unapproved_sh = await client.post(
        f"/api/shifts/{sh_a['id']}/signup",
        headers=auth_headers(rohan["access_token"]),
    )
    assert unapproved_sh.status_code == 403

    # Rohan & Neha both apply for 1-spot event -> concurrent approval allows ONLY 1
    app_rohan = (
        await client.post(f"/api/events/{created_ev['id']}/apply", json={}, headers=auth_headers(rohan["access_token"]))
    ).json()
    app_neha = (
        await client.post(f"/api/events/{created_ev['id']}/apply", json={}, headers=auth_headers(neha["access_token"]))
    ).json()

    res_a, res_b = await asyncio.gather(
        client.patch(
            f"/api/applications/{app_rohan['id']}",
            json={"status": "approved"},
            headers=auth_headers(admin["access_token"]),
        ),
        client.patch(
            f"/api/applications/{app_neha['id']}",
            json={"status": "approved"},
            headers=auth_headers(admin["access_token"]),
        ),
    )
    statuses = sorted([res_a.status_code, res_b.status_code])
    assert statuses == [200, 409]

    ev_after = (await client.get(f"/api/events/{created_ev['id']}")).json()
    assert ev_after["approved_count"] == 1
    assert ev_after["status"] == "full"

    winner_session = rohan if res_a.status_code == 200 else neha
    # Also approve winner for ev2 so we can test overlapping shift conflict
    app_ev2 = (
        await client.post(f"/api/events/{ev2['id']}/apply", json={}, headers=auth_headers(winner_session["access_token"]))
    ).json()
    assert (
        await client.patch(
            f"/api/applications/{app_ev2['id']}",
            json={"status": "approved"},
            headers=auth_headers(admin["access_token"]),
        )
    ).status_code == 200

    # Sign up for sh_a succeeds; overlapping sh_overlap fails with 409
    assert (
        await client.post(f"/api/shifts/{sh_a['id']}/signup", headers=auth_headers(winner_session["access_token"]))
    ).status_code == 200
    conflict_res = await client.post(
        f"/api/shifts/{sh_overlap['id']}/signup",
        headers=auth_headers(winner_session["access_token"]),
    )
    assert conflict_res.status_code == 409
    assert "conflict" in conflict_res.json()["detail"].lower()

    # Withdrawing approved application reopens full event and removes shift assignment
    winner_app_id = app_rohan["id"] if res_a.status_code == 200 else app_neha["id"]
    w_res = await client.delete(
        f"/api/applications/{winner_app_id}",
        headers=auth_headers(winner_session["access_token"]),
    )
    assert w_res.status_code == 200
    ev_reopened = (await client.get(f"/api/events/{created_ev['id']}")).json()
    assert ev_reopened["approved_count"] == 0
    assert ev_reopened["status"] == "open"


@pytest.mark.asyncio
async def test_concurrent_shift_signup_and_auto_suggest_matching(client):
    admin = await login_as(client, "admin@sevaconnect.org")
    priya = await login_as(client, "priya.sharma@example.org")
    ananya = await login_as(client, "ananya.iyer@example.org")

    # Event[0] is Weekend Literacy & STEM Camp where Priya & Ananya are both approved
    events = (await client.get("/api/events", headers=auth_headers(admin["access_token"]))).json()["items"]
    literacy_ev = next(e for e in events if "Literacy" in e["title"])

    # Auto-suggest returns scored volunteers
    sug_res = await client.get(
        f"/api/events/{literacy_ev['id']}/suggested-volunteers",
        headers=auth_headers(admin["access_token"]),
    )
    assert sug_res.status_code == 200
    suggestions = sug_res.json()["items"]
    assert len(suggestions) >= 5
    assert suggestions[0]["match_score"] >= suggestions[-1]["match_score"]

    # Create a 1-spot shift and race Priya & Ananya concurrently
    ev_start = datetime.fromisoformat(literacy_ev["start_at"])
    sh = (
        await client.post(
            f"/api/events/{literacy_ev['id']}/shifts",
            json={
                "title": "1-Spot Lab Desk",
                "start_at": (ev_start + timedelta(days=2)).isoformat(),
                "end_at": (ev_start + timedelta(days=2, hours=2)).isoformat(),
                "capacity": 1,
            },
            headers=auth_headers(admin["access_token"]),
        )
    ).json()

    r1, r2 = await asyncio.gather(
        client.post(f"/api/shifts/{sh['id']}/signup", headers=auth_headers(priya["access_token"])),
        client.post(f"/api/shifts/{sh['id']}/signup", headers=auth_headers(ananya["access_token"])),
    )
    assert sorted([r1.status_code, r2.status_code]) == [200, 409]
    shifts_after = (
        await client.get(f"/api/events/{literacy_ev['id']}/shifts", headers=auth_headers(admin["access_token"]))
    ).json()["items"]
    target_sh = next(s for s in shifts_after if s["id"] == sh["id"])
    assert target_sh["assigned_count"] == 1
