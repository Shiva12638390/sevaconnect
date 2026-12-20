import io
from datetime import datetime, timedelta, timezone
from bson import ObjectId
from PIL import Image
import pytest

from app.config import Settings, get_settings
from app.main import create_app
from app.seed import SEEDED_DEMO_EMAILS, seed_database
from app.services.notification_service import dispatch_email
from scripts.create_admin import create_admin_from_env
from scripts.delete_demo_users import delete_demo_users
from tests.conftest import auth_headers, login_as


def _make_png_bytes(color=(15, 118, 110)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=color).save(buf, format="PNG")
    return buf.getvalue()


@pytest.mark.asyncio
async def test_health_and_security_headers(client):
    res_live = await client.get("/health")
    assert res_live.status_code == 200
    assert res_live.json() == {"status": "ok"}

    for endpoint in ("/health", "/api/health"):
        res = await client.get(endpoint)
        assert res.status_code == 200
        data = res.json()
        assert data["status"] == "ok"
        assert res.headers.get("x-content-type-options") == "nosniff"
        assert res.headers.get("x-frame-options") == "DENY"
        assert res.headers.get("referrer-policy") == "strict-origin-when-cross-origin"
        assert "default-src 'none'" in res.headers.get("content-security-policy", "")


def test_production_mode_disables_docs_validates_secrets_and_gates_seed(monkeypatch):
    # Weak defaults fail production safety check
    bad_prod = Settings(ENV="production", MONGODB_URI="mongodb+srv://user:pass@cluster.mongodb.net/")
    with pytest.raises(RuntimeError):
        bad_prod.validate_production_safety()

    good_prod = Settings(
        ENV="production",
        MONGODB_URI="mongodb+srv://user:pass@cluster.mongodb.net/",
        JWT_SECRET="a" * 64,
        QR_HMAC_SECRET="b" * 64,
        FRONTEND_URL="https://sevaconnect.onrender.com",
        CORS_ORIGINS="https://sevaconnect.onrender.com,http://localhost:5173",
        ALLOW_DEMO_GOOGLE_AUTH=False,
    )
    good_prod.validate_production_safety()
    assert good_prod.cors_origin_list == ["https://sevaconnect.onrender.com"]
    assert good_prod.docs_enabled is False

    monkeypatch.setenv("ENV", "production")
    monkeypatch.setenv("JWT_SECRET", "a" * 64)
    monkeypatch.setenv("QR_HMAC_SECRET", "b" * 64)
    monkeypatch.setenv("FRONTEND_URL", "https://sevaconnect.onrender.com")
    monkeypatch.setenv("CORS_ORIGINS", "https://sevaconnect.onrender.com")
    get_settings.cache_clear()
    try:
        prod_app = create_app()
        assert prod_app.docs_url is None
        assert prod_app.redoc_url is None
        assert prod_app.openapi_url is None
    finally:
        get_settings.cache_clear()


@pytest.mark.asyncio
async def test_seed_refuses_non_development_and_outbox_disabled_in_prod(test_db, monkeypatch):
    monkeypatch.setenv("ENV", "production")
    get_settings.cache_clear()
    try:
        with pytest.raises(RuntimeError, match="dev-only"):
            await seed_database(test_db, demo_password="Password123!", demo_pin="123456")

        sent = await dispatch_email(
            test_db,
            recipient="user@example.org",
            subject="Reset",
            body="Secret reset token=abc123",
            redact_outbox_body=True,
        )
        assert sent is False
        outbox = await test_db.message_outbox.find_one(
            {"recipient": "user@example.org"}, sort=[("created_at", -1)]
        )
        assert outbox["delivery_status"] == "unconfigured"
        assert "abc123" not in outbox["body"]
    finally:
        get_settings.cache_clear()


@pytest.mark.asyncio
async def test_registration_hardening_and_non_enumerating_errors(client):
    # Role injection and terms=False rejected with 422
    inject = await client.post(
        "/api/auth/register",
        json={
            "email": "attacker@example.org",
            "password": "StrongPass1",
            "full_name": "Test User",
            "role": "admin",
        },
    )
    assert inject.status_code == 422

    no_terms = await client.post(
        "/api/auth/register",
        json={
            "email": "terms@example.org",
            "password": "StrongPass1",
            "full_name": "Terms User",
            "accepted_terms": False,
        },
    )
    assert no_terms.status_code == 422

    # Duplicate email returns generic error (no email-existence leak)
    dup = await client.post(
        "/api/auth/register",
        json={
            "email": "priya.sharma@example.org",
            "password": "StrongPass1",
            "full_name": "Another User",
            "accepted_terms": True,
        },
        headers={"X-Forwarded-For": "198.51.100.120"},
    )
    assert dup.status_code == 400
    assert "already exists" not in dup.json()["detail"].lower()

    # Per-account rate limit blocks repeated attempts on same email even across IPs
    for idx in range(4):
        res = await client.post(
            "/api/auth/register",
            json={
                "email": "priya.sharma@example.org",
                "password": "StrongPass1",
                "full_name": "Another User",
                "accepted_terms": True,
            },
            headers={"X-Forwarded-For": f"198.51.100.{121 + idx}"},
        )
        assert res.status_code == 400
    limited = await client.post(
        "/api/auth/register",
        json={
            "email": "priya.sharma@example.org",
            "password": "StrongPass1",
            "full_name": "Another User",
            "accepted_terms": True,
        },
        headers={"X-Forwarded-For": "198.51.100.130"},
    )
    assert limited.status_code == 429


@pytest.mark.asyncio
async def test_gridfs_avatar_id_upload_replacement_and_account_deletion(client, test_db):
    priya = await login_as(client, "priya.sharma@example.org")
    priya_id = priya["user"]["id"]
    hdrs = auth_headers(priya["access_token"])

    # Upload avatar to GridFS
    av1 = await client.post(
        "/api/volunteers/me/avatar",
        files={"file": ("avatar1.png", _make_png_bytes((15, 118, 110)), "image/png")},
        headers=hdrs,
    )
    assert av1.status_code == 200
    assert av1.json()["meta"]["storage"] == "gridfs"
    user_doc = await test_db.users.find_one({"_id": ObjectId(priya_id)})
    first_file_id = ObjectId(user_doc["photo_file"]["file_id"])
    assert await test_db["fs.files"].find_one({"_id": first_file_id}) is not None

    # ID card PDF renders with GridFS avatar embedded
    id_pdf = await client.get("/api/reports/volunteers/me/id-card.pdf", headers=hdrs)
    assert id_pdf.status_code == 200
    assert id_pdf.content.startswith(b"%PDF-")

    # Download avatar directly from GridFS
    av_get = await client.get(f"/api/volunteers/{priya_id}/avatar", headers=hdrs)
    assert av_get.status_code == 200
    assert av_get.content.startswith(b"\x89PNG")

    # Replace avatar -> old GridFS file is deleted
    av2 = await client.post(
        "/api/volunteers/me/avatar",
        files={"file": ("avatar2.png", _make_png_bytes((249, 115, 22)), "image/png")},
        headers=hdrs,
    )
    assert av2.status_code == 200
    assert await test_db["fs.files"].find_one({"_id": first_file_id}) is None

    # Upload ID document to GridFS and verify attachment filename header
    id_up = await client.post(
        "/api/volunteers/me/id-document",
        files={"file": ("aadhaar copy.png", _make_png_bytes((30, 41, 59)), "image/png")},
        headers=hdrs,
    )
    assert id_up.status_code == 200
    id_dl = await client.get(f"/api/volunteers/{priya_id}/id-document", headers=hdrs)
    assert id_dl.status_code == 200
    assert id_dl.headers["x-content-type-options"] == "nosniff"
    assert "attachment" in id_dl.headers["content-disposition"]

    user_after = await test_db.users.find_one({"_id": ObjectId(priya_id)})
    photo_fid = ObjectId(user_after["photo_file"]["file_id"])
    id_fid = ObjectId(user_after["id_document"]["file_id"])

    # Wrong password rejected on account delete
    bad_del = await client.post(
        "/api/volunteers/me/delete-account",
        json={"confirm_text": "DELETE", "current_password": "WrongPassword9"},
        headers=hdrs,
    )
    assert bad_del.status_code == 403

    # Correct password permanently deletes user and GridFS files
    ok_del = await client.post(
        "/api/volunteers/me/delete-account",
        json={"confirm_text": "DELETE", "current_password": "Password123!"},
        headers=hdrs,
    )
    assert ok_del.status_code == 200
    assert await test_db.users.find_one({"_id": ObjectId(priya_id)}) is None
    assert await test_db["fs.files"].find_one({"_id": photo_fid}) is None
    assert await test_db["fs.files"].find_one({"_id": id_fid}) is None

    # Sole admin cannot self-delete
    admin = await login_as(client, "admin@sevaconnect.org")
    sole_admin = await client.post(
        "/api/volunteers/me/delete-account",
        json={"confirm_text": "DELETE", "current_password": "Password123!"},
        headers=auth_headers(admin["access_token"]),
    )
    assert sole_admin.status_code == 409


@pytest.mark.asyncio
async def test_create_admin_and_delete_demo_users_scripts(test_db):
    # Create production admin from env args
    res = await create_admin_from_env(
        test_db,
        email="founder@realngo.org",
        password="ProdAdminPass99!",
        full_name="Founder Admin",
        city="Bengaluru",
    )
    assert res["action"] == "created"
    created = await test_db.users.find_one({"email": "founder@realngo.org"})
    assert created["role"] == "admin"
    assert created["status"] == "approved"

    # Dry-run delete_demo_users removes nothing
    dry = await delete_demo_users(test_db, apply=False)
    assert dry["mode"] == "dry-run"
    assert dry["matched_users"] == len(SEEDED_DEMO_EMAILS)
    assert dry["deleted_users"] == 0

    # Apply delete_demo_users removes seeded accounts while preserving real founder admin
    applied = await delete_demo_users(test_db, apply=True)
    assert applied["deleted_users"] == len(SEEDED_DEMO_EMAILS)
    assert await test_db.users.find_one({"email": "founder@realngo.org"}) is not None
    assert await test_db.users.find_one({"email": "admin@sevaconnect.org"}) is None


@pytest.mark.asyncio
async def test_coordinator_google_provisioning_role_switcher_and_event_assignment(client, test_db, monkeypatch):
    admin = await login_as(client, "admin@sevaconnect.org")
    admin_hdrs = auth_headers(admin["access_token"])

    existing_coord = await login_as(client, "coord.north@sevaconnect.org")
    coord_hdrs = auth_headers(existing_coord["access_token"])

    # Non-admin cannot provision coordinators or change user roles
    forbidden_prov = await client.post(
        "/api/volunteers/coordinators",
        json={"email": "unauth.coord@gmail.com"},
        headers=coord_hdrs,
    )
    assert forbidden_prov.status_code == 403

    # Pre-provision two Google Sign-In coordinators (ensures sparse google_sub index allows multiple records)
    c1 = await client.post(
        "/api/volunteers/coordinators",
        json={"email": "JackDawson80009@gmail.com", "full_name": "Jack Dawson", "city": "Bengaluru"},
        headers=admin_hdrs,
    )
    assert c1.status_code == 201, c1.text
    d1 = c1.json()
    assert d1["action"] == "created"
    assert d1["user"]["email"] == "jackdawson80009@gmail.com"
    assert d1["user"]["role"] == "coordinator"
    assert d1["user"]["status"] == "approved"
    assert d1["user"]["background_check_status"] == "cleared"

    doc1 = await test_db.users.find_one({"email": "jackdawson80009@gmail.com"})
    assert doc1["password_hash"] is None
    assert "google_sub" not in doc1

    c2 = await client.post(
        "/api/volunteers/coordinators",
        json={"email": "second.coord@gmail.com"},
        headers=admin_hdrs,
    )
    assert c2.status_code == 201, c2.text
    assert c2.json()["user"]["role"] == "coordinator"

    # When Google OAuth verifies that email, login matches pre-provisioned coordinator and links google_sub
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "test-google-client-id")
    get_settings.cache_clear()

    def _fake_verify(token, req, audience):
        assert token == "mock-google-id-token-123"
        assert audience == "test-google-client-id"
        return {
            "sub": "google-sub-jack-9009",
            "email": "jackdawson80009@gmail.com",
            "email_verified": True,
            "name": "Jack Dawson",
        }

    monkeypatch.setattr("app.routers.auth.google_id_token.verify_oauth2_token", _fake_verify)
    g_login = await client.post("/api/auth/google", json={"id_token": "mock-google-id-token-123"})
    assert g_login.status_code == 200, g_login.text
    g_data = g_login.json()
    assert g_data["user"]["role"] == "coordinator"
    assert g_data["user"]["status"] == "approved"
    linked_doc = await test_db.users.find_one({"email": "jackdawson80009@gmail.com"})
    assert linked_doc["google_sub"] == "google-sub-jack-9009"

    # Promote an existing volunteer via /coordinators and verify old refresh token is revoked
    reg = await client.post(
        "/api/auth/register",
        json={
            "email": "promote.me@example.com",
            "password": "StrongPass9!",
            "full_name": "Promote Volunteer",
            "phone": "+91 9876543211",
            "city": "Pune",
            "pincode": "411001",
            "skills": ["logistics"],
            "accepted_terms": True,
        },
    )
    assert reg.status_code == 201, reg.text
    old_refresh = reg.json()["refresh_token"]
    promoted = await client.post(
        "/api/volunteers/coordinators",
        json={"email": "promote.me@example.com"},
        headers=admin_hdrs,
    )
    assert promoted.status_code == 200, promoted.text
    assert promoted.json()["action"] == "updated"
    assert promoted.json()["user"]["role"] == "coordinator"
    assert promoted.json()["user"]["status"] == "approved"

    ref_res = await client.post("/api/auth/refresh", json={"refresh_token": old_refresh})
    assert ref_res.status_code == 401

    # Admin can query ?role=all and ?role=coordinator; coordinators stay scoped to volunteers
    all_res = await client.get("/api/volunteers?role=all", headers=admin_hdrs)
    assert all_res.status_code == 200
    roles_seen = {u["role"] for u in all_res.json()["items"]}
    assert {"admin", "coordinator", "volunteer"}.issubset(roles_seen)

    coord_only = await client.get("/api/volunteers?role=coordinator", headers=admin_hdrs)
    assert coord_only.status_code == 200
    assert {u["role"] for u in coord_only.json()["items"]} == {"coordinator"}

    coord_all = await client.get("/api/volunteers?role=all", headers=coord_hdrs)
    assert coord_all.status_code == 200
    assert all(u["role"] == "volunteer" for u in coord_all.json()["items"])

    # Role switcher: cannot demote self or sole admin; can switch promoted user back to volunteer
    self_demote = await client.patch(
        f"/api/volunteers/{admin['user']['id']}/role",
        json={"role": "coordinator"},
        headers=admin_hdrs,
    )
    assert self_demote.status_code == 409

    promoted_id = promoted.json()["user"]["id"]
    demote_back = await client.patch(
        f"/api/volunteers/{promoted_id}/role",
        json={"role": "volunteer"},
        headers=admin_hdrs,
    )
    assert demote_back.status_code == 200
    assert demote_back.json()["role"] == "volunteer"

    # Admin can assign coordinator to event and cannot assign a plain volunteer
    ev_list = await client.get("/api/events?bucket=upcoming", headers=admin_hdrs)
    ev_id = ev_list.json()["items"][0]["id"]
    bad_assign = await client.put(
        f"/api/events/{ev_id}",
        json={"coordinator_ids": [promoted_id]},
        headers=admin_hdrs,
    )
    assert bad_assign.status_code == 400

    jack_id = c1.json()["user"]["id"]
    good_assign = await client.put(
        f"/api/events/{ev_id}",
        json={"coordinator_ids": [jack_id]},
        headers=admin_hdrs,
    )
    assert good_assign.status_code == 200
    assert good_assign.json()["coordinator_ids"] == [jack_id]


@pytest.mark.asyncio
async def test_coordinator_roll_call_and_manual_attendance_scoping(client, test_db):
    admin = await login_as(client, "admin@sevaconnect.org")
    coord_north = await login_as(client, "coord.north@sevaconnect.org")
    coord_west = await login_as(client, "coord.west@sevaconnect.org")
    priya = await login_as(client, "priya.sharma@example.org")
    rohan = await login_as(client, "rohan.gupta@example.org")

    now = datetime.now(timezone.utc)
    delhi_ev = (
        await client.post(
            "/api/events",
            json={
                "title": "Yamuna Cleanliness Drive",
                "description": "Coordinator roll-call attendance test mission.",
                "cause": "Environment",
                "start_at": (now + timedelta(minutes=1)).isoformat(),
                "end_at": (now + timedelta(hours=4)).isoformat(),
                "address": "ITO Ghat",
                "city": "New Delhi",
                "volunteers_needed": 10,
                "coordinator_ids": [coord_north["user"]["id"]],
            },
            headers=auth_headers(admin["access_token"]),
        )
    ).json()
    await test_db.events.update_one(
        {"_id": ObjectId(delhi_ev["id"])},
        {"$set": {"start_at": now - timedelta(hours=6), "end_at": now + timedelta(hours=2)}},
    )

    # Unassigned coordinator is strictly blocked (403) from marking attendance on Delhi event
    denied = await client.post(
        "/api/attendance/staff-mark",
        json={"event_id": delhi_ev["id"], "volunteer_id": priya["user"]["id"], "action": "checkin"},
        headers=auth_headers(coord_west["access_token"]),
    )
    assert denied.status_code == 403

    # Assigned coordinator checks Priya in via roll call, duplicates rejected (409), then checks out
    ci = await client.post(
        "/api/attendance/staff-mark",
        json={"event_id": delhi_ev["id"], "volunteer_id": priya["user"]["id"], "action": "checkin"},
        headers=auth_headers(coord_north["access_token"]),
    )
    assert ci.status_code == 201, ci.text
    assert ci.json()["action"] == "checkin"

    dup_ci = await client.post(
        "/api/attendance/staff-mark",
        json={"event_id": delhi_ev["id"], "volunteer_id": priya["user"]["id"], "action": "checkin"},
        headers=auth_headers(coord_north["access_token"]),
    )
    assert dup_ci.status_code == 409

    co = await client.post(
        "/api/attendance/staff-mark",
        json={
            "event_id": delhi_ev["id"],
            "volunteer_id": priya["user"]["id"],
            "action": "checkout",
            "auto_approve": True,
        },
        headers=auth_headers(coord_north["access_token"]),
    )
    assert co.status_code == 200, co.text
    assert co.json()["attendance"]["approval_status"] == "approved"
    assert co.json()["attendance"]["duration_hours"] >= 0.05

    # Assigned coordinator marks Rohan present directly (logs completed + approved roll-call session)
    pres = await client.post(
        "/api/attendance/staff-mark",
        json={
            "event_id": delhi_ev["id"],
            "volunteer_id": rohan["user"]["id"],
            "action": "present",
            "hours": 3.5,
            "auto_approve": True,
        },
        headers=auth_headers(coord_north["access_token"]),
    )
    assert pres.status_code == 201, pres.text
    assert pres.json()["attendance"]["approval_status"] == "approved"
    assert pres.json()["attendance"]["duration_hours"] == 3.5

    # Assigned coordinator submits auto-approved manual entry for Rohan (non-overlapping with present slot)
    manual_staff = await client.post(
        "/api/attendance/manual",
        json={
            "event_id": delhi_ev["id"],
            "volunteer_id": rohan["user"]["id"],
            "check_in_at": (now - timedelta(hours=5, minutes=45)).isoformat(),
            "check_out_at": (now - timedelta(hours=3, minutes=45)).isoformat(),
            "notes": "Coordinator verified morning setup",
            "auto_approve": True,
        },
        headers=auth_headers(coord_north["access_token"]),
    )
    assert manual_staff.status_code == 201, manual_staff.text
    assert manual_staff.json()["approval_status"] == "approved"
    assert manual_staff.json()["duration_hours"] == 2.0

    # Volunteer profile verified hours include newly approved sessions
    rohan_me = await client.get("/api/volunteers/me", headers=auth_headers(rohan["access_token"]))
    assert rohan_me.status_code == 200
    assert rohan_me.json()["total_verified_hours"] >= 5.5
