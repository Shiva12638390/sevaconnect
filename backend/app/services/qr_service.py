import base64
import io
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any
import jwt
from jwt import ExpiredSignatureError, PyJWTError
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo.errors import DuplicateKeyError
import qrcode

from app.config import get_settings
from app.models.schemas import oid_str
from app.services.geo_service import extract_lat_lng, haversine_km
from app.services.time_service import ensure_utc, utcnow


def _utcnow() -> datetime:
    return utcnow()


def _ensure_aware(dt: datetime | None) -> datetime | None:
    return ensure_utc(dt)


def render_qr_data_uri(payload_text: str) -> str:
    qr = qrcode.QRCode(version=None, error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=8, border=2)
    qr.add_data(payload_text)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#0f172a", back_color="#ffffff")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def issue_volunteer_qr_token(user_doc: dict) -> tuple[str, datetime]:
    settings = get_settings()
    now = _utcnow()
    ttl_days = settings.QR_AUTO_ROTATE_DAYS + settings.QR_ROTATION_GRACE_DAYS
    exp = now + timedelta(days=ttl_days)
    payload = {
        "jti": secrets.token_urlsafe(16),
        "sub": oid_str(user_doc["_id"]),
        "ver": int(user_doc.get("qr_version", 1)),
        "typ": "volunteer_id",
        "iat": now,
        "exp": exp,
    }
    token = jwt.encode(payload, settings.QR_HMAC_SECRET, algorithm="HS256")
    return token, exp


def issue_event_qr_token(event_doc: dict) -> tuple[str, datetime, datetime, datetime]:
    settings = get_settings()
    now = _utcnow()
    start_at = _ensure_aware(event_doc["start_at"])
    end_at = _ensure_aware(event_doc["end_at"])
    valid_from = start_at - timedelta(minutes=30)
    valid_until = end_at
    exp = max(now + timedelta(hours=24), end_at + timedelta(hours=2))
    payload = {
        "jti": secrets.token_urlsafe(16),
        "event_id": oid_str(event_doc["_id"]),
        "ver": int(event_doc.get("qr_version", 1)),
        "typ": "event_checkin",
        "iat": now,
        "exp": exp,
    }
    token = jwt.encode(payload, settings.QR_HMAC_SECRET, algorithm="HS256")
    return token, exp, valid_from, valid_until


def issue_single_use_attendance_pass(
    event_doc: dict,
    volunteer_doc: dict,
    exp_minutes: int = 15,
) -> tuple[str, datetime, datetime, datetime]:
    """Issue a short-lived, single-use attendance pass JWT bound to event and volunteer."""
    settings = get_settings()
    now = _utcnow()
    start_at = _ensure_aware(event_doc["start_at"])
    end_at = _ensure_aware(event_doc["end_at"])
    valid_from = start_at - timedelta(minutes=30)
    valid_until = end_at
    exp = now + timedelta(minutes=exp_minutes)
    payload = {
        "jti": secrets.token_urlsafe(16),
        "event_id": oid_str(event_doc["_id"]),
        "sub": oid_str(volunteer_doc["_id"]),
        "ver": int(volunteer_doc.get("qr_version", 1)),
        "event_ver": int(event_doc.get("qr_version", 1)),
        "typ": "attendance_pass",
        "iat": now,
        "exp": exp,
    }
    token = jwt.encode(payload, settings.QR_HMAC_SECRET, algorithm="HS256")
    return token, exp, valid_from, valid_until


async def redeem_single_use_jti(
    db: AsyncIOMotorDatabase,
    jti_key: str,
    *,
    event_id: Any,
    user_id: Any,
    expires_at: datetime,
) -> bool:
    """Atomically claim a single-use QR JTI. Returns False if already redeemed."""
    try:
        await db.used_qr_jtis.insert_one(
            {
                "jti_key": jti_key,
                "event_id": event_id,
                "user_id": user_id,
                "expires_at": ensure_utc(expires_at),
                "redeemed_at": _utcnow(),
            }
        )
        return True
    except DuplicateKeyError:
        return False


def decode_qr_jwt_unverified_sub(raw_token: str) -> str | None:
    """Safely peek subject after verifying signature without enforcing expiry (used only for rate-limit bucket key)."""
    settings = get_settings()
    try:
        claims = jwt.decode(
            raw_token,
            settings.QR_HMAC_SECRET,
            algorithms=["HS256"],
            options={"verify_exp": False},
        )
        if claims.get("typ") == "volunteer_id" and claims.get("sub"):
            return str(claims["sub"])
    except PyJWTError:
        pass
    return None


async def verify_volunteer_qr_token(
    db: AsyncIOMotorDatabase,
    raw_token: str,
) -> tuple[dict | None, dict | None, str, str]:
    """Returns (user_doc, claims, outcome, reason). outcome == 'success' if valid."""
    settings = get_settings()
    try:
        claims = jwt.decode(
            raw_token,
            settings.QR_HMAC_SECRET,
            algorithms=["HS256"],
            options={"require": ["exp", "sub", "ver", "typ", "jti"]},
        )
    except ExpiredSignatureError:
        return None, None, "expired", "QR code has expired. Refresh online to obtain a rotated code."
    except PyJWTError:
        return None, None, "invalid", "Invalid or tampered QR code."

    if claims.get("typ") != "volunteer_id":
        return None, claims, "invalid", "QR code is not a volunteer ID card."

    from app.models.schemas import parse_oid

    user_oid = parse_oid(str(claims["sub"]))
    if not user_oid:
        return None, claims, "invalid", "Malformed volunteer ID in QR."

    user = await db.users.find_one({"_id": user_oid})
    if not user:
        return None, claims, "invalid", "Volunteer account no longer exists."

    if user.get("status") != "approved":
        return user, claims, "revoked", f"Volunteer QR revoked (account status: {user.get('status')})."

    token_ver = int(claims["ver"])
    active_ver = int(user.get("qr_version", 1))
    grace_ver = user.get("qr_grace_version")
    grace_until = _ensure_aware(user.get("qr_grace_until"))
    now = _utcnow()

    if token_ver == active_ver:
        return user, claims, "success", "Verified active QR."

    if grace_ver is not None and token_ver == int(grace_ver) and grace_until and grace_until > now:
        return user, claims, "success", "Verified within scheduled rotation grace period."

    return user, claims, "revoked", "QR code has been rotated or manually revoked."


async def verify_event_qr_token(
    db: AsyncIOMotorDatabase,
    raw_token: str,
    volunteer_user: dict,
    *,
    lat: float | None = None,
    lng: float | None = None,
) -> tuple[dict | None, dict | None, str, str]:
    settings = get_settings()
    try:
        claims = jwt.decode(
            raw_token,
            settings.QR_HMAC_SECRET,
            algorithms=["HS256"],
            options={"require": ["exp", "event_id", "ver", "typ", "jti"]},
        )
    except ExpiredSignatureError:
        return None, None, "expired", "Event QR code has expired."
    except PyJWTError:
        return None, None, "invalid", "Invalid event QR code."

    if claims.get("typ") != "event_checkin":
        return None, claims, "invalid", "QR code is not an event check-in code."

    from app.models.schemas import parse_oid

    ev_oid = parse_oid(str(claims["event_id"]))
    if not ev_oid:
        return None, claims, "invalid", "Malformed event ID in QR."

    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        return None, claims, "invalid", "Event not found."

    if int(claims["ver"]) != int(event_doc.get("qr_version", 1)):
        return event_doc, claims, "revoked", "Event QR code was rotated and is no longer valid."

    if event_doc.get("status") in ("completed", "cancelled", "draft"):
        return event_doc, claims, "outside_window", f"Event is {event_doc.get('status')}."

    now = _utcnow()
    valid_from = _ensure_aware(event_doc["start_at"]) - timedelta(minutes=30)
    valid_until = _ensure_aware(event_doc["end_at"])
    if not (valid_from <= now <= valid_until):
        return event_doc, claims, "outside_window", "Self check-in is only valid from 30 minutes before start until event end."

    # Require approved application for this event
    approved_app = await db.applications.find_one(
        {"event_id": ev_oid, "volunteer_id": volunteer_user["_id"], "status": "approved"}
    )
    if not approved_app:
        return event_doc, claims, "invalid", "You need an approved application for this event before self check-in."

    # Optional geofence check
    require_geo = bool(event_doc.get("require_geofence", False))
    ev_coords = extract_lat_lng(event_doc.get("location"))
    radius_m = int(event_doc.get("geofence_radius_m", 250))
    if require_geo and (lat is None or lng is None):
        return event_doc, claims, "outside_geofence", "Location coordinates are required to verify event geofence."

    if lat is not None and lng is not None and ev_coords:
        dist_m = haversine_km(lat, lng, ev_coords[0], ev_coords[1]) * 1000.0
        if dist_m > radius_m:
            return (
                event_doc,
                claims,
                "outside_geofence",
                f"You are {int(dist_m)}m away from the venue (allowed geofence: {radius_m}m).",
            )

    return event_doc, claims, "success", "Event QR verified."


async def verify_attendance_pass_token(
    db: AsyncIOMotorDatabase,
    raw_token: str,
    *,
    expected_event_id: str | None = None,
    redeem: bool = True,
    lat: float | None = None,
    lng: float | None = None,
) -> tuple[dict | None, dict | None, dict | None, str, str]:
    """Verify and optionally redeem a single-use attendance_pass JWT.
    Returns (volunteer_doc, event_doc, claims, outcome, reason).
    """
    settings = get_settings()
    try:
        claims = jwt.decode(
            raw_token,
            settings.QR_HMAC_SECRET,
            algorithms=["HS256"],
            options={"require": ["exp", "event_id", "sub", "ver", "typ", "jti"]},
        )
    except ExpiredSignatureError:
        return None, None, None, "expired", "Attendance pass QR has expired. Refresh to generate a new pass."
    except PyJWTError:
        return None, None, None, "invalid", "Invalid or tampered attendance pass QR."

    if claims.get("typ") != "attendance_pass":
        return None, None, claims, "invalid", "QR code is not an attendance pass."

    if expected_event_id and str(claims["event_id"]) != str(expected_event_id):
        return None, None, claims, "invalid", "Attendance pass belongs to a different event."

    from app.models.schemas import parse_oid

    vol_oid = parse_oid(str(claims["sub"]))
    ev_oid = parse_oid(str(claims["event_id"]))
    if not vol_oid or not ev_oid:
        return None, None, claims, "invalid", "Malformed ID in attendance pass."

    volunteer_doc = await db.users.find_one({"_id": vol_oid})
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not volunteer_doc:
        return None, event_doc, claims, "invalid", "Volunteer account no longer exists."
    if volunteer_doc.get("status") != "approved":
        return (
            volunteer_doc,
            event_doc,
            claims,
            "revoked",
            f"Volunteer QR revoked (account status: {volunteer_doc.get('status')}).",
        )
    if not event_doc:
        return volunteer_doc, None, claims, "invalid", "Event not found."

    if int(claims["ver"]) != int(volunteer_doc.get("qr_version", 1)):
        return volunteer_doc, event_doc, claims, "revoked", "Attendance pass has been rotated or revoked."

    if "event_ver" in claims and int(claims["event_ver"]) != int(event_doc.get("qr_version", 1)):
        return volunteer_doc, event_doc, claims, "revoked", "Event QR was rotated; please refresh attendance pass."

    if event_doc.get("status") in ("completed", "cancelled", "draft"):
        return volunteer_doc, event_doc, claims, "outside_window", f"Event is {event_doc.get('status')}."

    now = _utcnow()
    valid_from = _ensure_aware(event_doc["start_at"]) - timedelta(minutes=30)
    valid_until = _ensure_aware(event_doc["end_at"])
    if not (valid_from <= now <= valid_until):
        return (
            volunteer_doc,
            event_doc,
            claims,
            "outside_window",
            "Attendance pass is only valid from 30 minutes before start until event end.",
        )

    approved_app = await db.applications.find_one(
        {"event_id": ev_oid, "volunteer_id": vol_oid, "status": "approved"}
    )
    if not approved_app:
        return (
            volunteer_doc,
            event_doc,
            claims,
            "invalid",
            "Volunteer does not have an approved application for this event.",
        )

    ev_coords = extract_lat_lng(event_doc.get("location"))
    radius_m = int(event_doc.get("geofence_radius_m", 250))
    if lat is not None and lng is not None and ev_coords:
        dist_m = haversine_km(lat, lng, ev_coords[0], ev_coords[1]) * 1000.0
        if dist_m > radius_m:
            return (
                volunteer_doc,
                event_doc,
                claims,
                "outside_geofence",
                f"Coordinates are {int(dist_m)}m away from the venue (allowed geofence: {radius_m}m).",
            )

    if redeem:
        exp_val = claims["exp"]
        exp_dt = (
            datetime.fromtimestamp(int(exp_val), tz=timezone.utc)
            if isinstance(exp_val, (int, float))
            else _ensure_aware(exp_val)
        )
        redeemed = await redeem_single_use_jti(
            db,
            f"attendance_pass:{claims['jti']}",
            event_id=ev_oid,
            user_id=vol_oid,
            expires_at=exp_dt,
        )
        if not redeemed:
            return volunteer_doc, event_doc, claims, "duplicate", "This attendance pass has already been redeemed."

    return volunteer_doc, event_doc, claims, "success", "Attendance pass verified."


async def record_qr_scan(
    db: AsyncIOMotorDatabase,
    *,
    scan_type: str,
    jti: str | None,
    token_version: int | None,
    actor_user_id: Any,
    target_user_id: Any = None,
    event_id: Any = None,
    outcome: str,
    reason: str,
    geo: dict | None = None,
    ip_address: str | None = None,
) -> dict:
    doc = {
        "scan_type": scan_type,
        "jti": jti,
        "token_version": token_version,
        "actor_user_id": actor_user_id,
        "target_user_id": target_user_id,
        "event_id": event_id,
        "outcome": outcome,
        "reason": reason,
        "geo": geo,
        "ip_address": ip_address,
        "scanned_at": _utcnow(),
    }
    res = await db.qr_scans.insert_one(doc)
    doc["_id"] = res.inserted_id
    return doc
