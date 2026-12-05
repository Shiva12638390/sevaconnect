import base64
import io
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any
import jwt
from jwt import ExpiredSignatureError, PyJWTError
from motor.motor_asyncio import AsyncIOMotorDatabase
import qrcode

from app.config import get_settings
from app.models.schemas import oid_str
from app.services.geo_service import extract_lat_lng, haversine_km


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _ensure_aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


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
    valid_until = end_at + timedelta(minutes=30)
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

    if event_doc.get("status") in ("cancelled", "completed"):
        return event_doc, claims, "outside_window", f"Event is {event_doc.get('status')}."

    now = _utcnow()
    valid_from = _ensure_aware(event_doc["start_at"]) - timedelta(minutes=30)
    valid_until = _ensure_aware(event_doc["end_at"]) + timedelta(minutes=30)
    if not (valid_from <= now <= valid_until):
        return event_doc, claims, "outside_window", "Self check-in is only valid during the event window (+/- 30 minutes)."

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
