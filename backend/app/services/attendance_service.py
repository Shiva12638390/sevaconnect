from datetime import datetime
from typing import Any, Literal
from bson import ObjectId
from fastapi import HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.services.time_service import ensure_utc, utcnow

AttendanceMethodCategory = Literal["qr", "geofence", "manual"]

_METHOD_ALIASES: dict[str, str] = {
    "qr": "self_qr",
    "self_qr": "self_qr",
    "event_qr": "self_qr",
    "event_self_checkin": "self_qr",
    "admin_qr": "admin_qr",
    "volunteer_qr": "admin_qr",
    "volunteer_checkin": "admin_qr",
    "attendance_pass": "attendance_pass_qr",
    "attendance_pass_qr": "attendance_pass_qr",
    "geofence": "geofence",
    "geo": "geofence",
    "geo_ping": "geofence",
    "geofence_ping": "geofence",
    "auto_geofence": "geofence",
    "manual": "manual",
    "staff_roll_call": "staff_roll_call",
    "roll_call": "staff_roll_call",
    "auto_checkout": "auto_checkout",
}

_QR_METHODS = frozenset({"self_qr", "admin_qr", "attendance_pass_qr", "qr"})
_GEOFENCE_METHODS = frozenset({"geofence", "geo", "geo_ping", "geofence_ping", "auto_geofence"})


def calculate_capped_hours(
    check_in_at: datetime | None,
    check_out_at: datetime | None,
    event_start_at: datetime | None,
    event_end_at: datetime | None,
) -> float:
    """Clamp attendance session to [event_start_at, event_end_at] and return rounded hours >= 0.0."""
    if check_in_at is None or check_out_at is None:
        return 0.0
    c_in = ensure_utc(check_in_at)
    c_out = ensure_utc(check_out_at)
    eff_start = max(c_in, ensure_utc(event_start_at)) if event_start_at is not None else c_in
    eff_end = min(c_out, ensure_utc(event_end_at)) if event_end_at is not None else c_out
    secs = (eff_end - eff_start).total_seconds()
    return round(max(0.0, secs / 3600.0), 2)


async def assert_no_overlapping_attendance(
    db: AsyncIOMotorDatabase,
    volunteer_oid: ObjectId,
    start_at: datetime,
    end_at: datetime | None = None,
    exclude_att_oid: ObjectId | None = None,
) -> None:
    """Raise HTTP 409 if any non-rejected attendance session for volunteer_oid overlaps [start_at, end_at)."""
    start_utc = ensure_utc(start_at)
    end_utc = ensure_utc(end_at) if end_at is not None else None

    query: dict[str, Any] = {
        "volunteer_id": volunteer_oid,
        "approval_status": {"$ne": "rejected"},
    }
    if exclude_att_oid is not None:
        query["_id"] = {"$ne": exclude_att_oid}

    if end_utc is not None:
        query["check_in_at"] = {"$lt": end_utc}
        query["$or"] = [
            {"check_out_at": {"$gt": start_utc}},
            {"check_out_at": None},
        ]
    else:
        query["$or"] = [
            {"check_out_at": None},
            {"check_in_at": {"$lte": start_utc}, "check_out_at": {"$gt": start_utc}},
        ]

    overlap = await db.attendance.find_one(query)
    if overlap:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Attendance session overlaps with an existing active or logged attendance record.",
        )


async def recompute_volunteer_verified_totals(
    db: AsyncIOMotorDatabase,
    volunteer_oid: ObjectId,
) -> tuple[float, int]:
    """Single source of truth summing approved/adjusted attendance hours and distinct event count."""
    approved_docs = await db.attendance.find(
        {"volunteer_id": volunteer_oid, "approval_status": {"$in": ["approved", "adjusted"]}}
    ).to_list(length=5000)
    total_hours = round(sum(float(d.get("duration_hours", 0.0)) for d in approved_docs), 2)
    distinct_events = len({d["event_id"] for d in approved_docs if d.get("event_id")})
    await db.users.update_one(
        {"_id": volunteer_oid},
        {
            "$set": {
                "total_verified_hours": total_hours,
                "events_completed": distinct_events,
                "updated_at": utcnow(),
            }
        },
    )
    return total_hours, distinct_events


def normalize_attendance_method(raw_method: str) -> str:
    """Normalize raw attendance method strings into canonical stored method names."""
    cleaned = (raw_method or "").strip().lower().replace("-", "_").replace(" ", "_")
    if not cleaned:
        return "manual"
    if cleaned in _METHOD_ALIASES:
        return _METHOD_ALIASES[cleaned]
    if "qr" in cleaned:
        return "self_qr" if "self" in cleaned else "admin_qr"
    if "geo" in cleaned:
        return "geofence"
    return cleaned


def attendance_method_category(raw_method: str) -> AttendanceMethodCategory:
    """Map an attendance method to its canonical category: 'qr', 'geofence', or 'manual'."""
    canonical = normalize_attendance_method(raw_method)
    if canonical in _QR_METHODS or "qr" in canonical:
        return "qr"
    if canonical in _GEOFENCE_METHODS or "geo" in canonical:
        return "geofence"
    return "manual"


get_attendance_method_category = attendance_method_category
