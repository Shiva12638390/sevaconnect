from datetime import datetime
from fastapi import APIRouter, Depends, Query
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.dependencies import get_db, require_roles
from app.models.schemas import oid_str, serialize_qr_scan
from app.services.time_service import ensure_utc, utcnow

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


def _build_date_range(date_from: datetime | None, date_to: datetime | None) -> dict | None:
    if not date_from and not date_to:
        return None
    q: dict = {}
    if date_from:
        q["$gte"] = ensure_utc(date_from)
    if date_to:
        q["$lte"] = ensure_utc(date_to)
    return q


@router.get("/overview")
async def get_admin_analytics(
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    now = utcnow()
    from_utc = ensure_utc(date_from) if date_from else None
    to_utc = ensure_utc(date_to) if date_to else None

    event_query: dict = {}
    if from_utc and to_utc:
        event_query = {"start_at": {"$lte": to_utc}, "end_at": {"$gte": from_utc}}
    elif from_utc:
        event_query = {"end_at": {"$gte": from_utc}}
    elif to_utc:
        event_query = {"start_at": {"$lte": to_utc}}

    att_range = _build_date_range(from_utc, to_utc)
    app_range = _build_date_range(from_utc, to_utc)
    fb_range = _build_date_range(from_utc, to_utc)
    scan_range = _build_date_range(from_utc, to_utc)

    vols = await db.users.find({"role": "volunteer"}).to_list(length=None)
    events = await db.events.find(event_query).to_list(length=None)
    apps = await db.applications.find({"created_at": app_range} if app_range else {}).to_list(length=None)
    atts = await db.attendance.find({"check_in_at": att_range} if att_range else {}).to_list(length=None)
    feedbacks = await db.feedback.find({"created_at": fb_range} if fb_range else {}).to_list(length=None)
    recent_scans = (
        await db.qr_scans.find({"scanned_at": scan_range} if scan_range else {})
        .sort("scanned_at", -1)
        .to_list(length=15)
    )

    approved_vols = [v for v in vols if v.get("status") == "approved"]
    has_date_filter = bool(from_utc or to_utc)

    # Event lifecycle breakdown
    completed_events = 0
    upcoming_events = 0
    ongoing_events = 0
    for ev in events:
        st = ev.get("status", "open")
        ev_start = ensure_utc(ev["start_at"])
        ev_end = ensure_utc(ev["end_at"])
        if st == "completed" or (st in ("open", "full") and ev_end <= now):
            completed_events += 1
        elif st in ("open", "full") and ev_start <= now < ev_end:
            ongoing_events += 1
        elif st in ("open", "full") and ev_start > now:
            upcoming_events += 1

    # Registration, confirmation, attendance, no-show rate
    registered_vol_ids = {a["volunteer_id"] for a in apps if a.get("volunteer_id") and a.get("status") != "withdrawn"}
    confirmed_vol_ids = {a["volunteer_id"] for a in apps if a.get("volunteer_id") and a.get("status") == "approved"}
    attended_vol_ids = {
        a["volunteer_id"]
        for a in atts
        if a.get("volunteer_id") and a.get("approval_status") != "rejected"
    }
    attended_confirmed = len(confirmed_vol_ids & attended_vol_ids)
    confirmed_count = len(confirmed_vol_ids)
    no_show_rate_pct = (
        round(((confirmed_count - attended_confirmed) / confirmed_count) * 100.0, 1)
        if confirmed_count > 0
        else 0.0
    )

    # Single source of truth for verified hours from attendance collection
    approved_atts = [a for a in atts if a.get("approval_status") in ("approved", "adjusted")]
    total_hours = round(sum(float(a.get("duration_hours", 0.0)) for a in approved_atts), 2)

    # Retention rate
    events_attended_by_vol: dict = {}
    hours_by_vol_from_atts: dict = {}
    for a in approved_atts:
        vid = a.get("volunteer_id")
        if not vid:
            continue
        events_attended_by_vol.setdefault(vid, set()).add(a.get("event_id"))
        hours_by_vol_from_atts[vid] = round(hours_by_vol_from_atts.get(vid, 0.0) + float(a.get("duration_hours", 0.0)), 2)

    if has_date_filter:
        returning_vols = sum(1 for v in approved_vols if len(events_attended_by_vol.get(v["_id"], set())) >= 2)
    else:
        returning_vols = sum(
            1
            for v in approved_vols
            if len(events_attended_by_vol.get(v["_id"], set())) >= 2 or int(v.get("events_completed", 0)) >= 2
        )
    retention_pct = round((returning_vols / len(approved_vols)) * 100.0, 1) if approved_vols else 0.0
    avg_rating = round(sum(f["rating"] for f in feedbacks) / len(feedbacks), 2) if feedbacks else 0.0

    # Hours & event counts by cause (fetch any referenced events outside filtered window if needed)
    ev_by_id = {e["_id"]: e for e in events}
    missing_ev_ids = list({a["event_id"] for a in approved_atts if a.get("event_id") and a["event_id"] not in ev_by_id})
    if missing_ev_ids:
        extra_evs = await db.events.find({"_id": {"$in": missing_ev_ids}}).to_list(length=None)
        for e in extra_evs:
            ev_by_id[e["_id"]] = e

    cause_map: dict[str, dict] = {}
    for ev in events:
        c = ev.get("cause", "General")
        cause_map.setdefault(c, {"cause": c, "events": 0, "approved_slots": 0, "hours": 0.0})
        cause_map[c]["events"] += 1
        cause_map[c]["approved_slots"] += int(ev.get("approved_count", 0))

    for a in approved_atts:
        ev = ev_by_id.get(a.get("event_id"))
        if ev:
            c = ev.get("cause", "General")
            cause_map.setdefault(c, {"cause": c, "events": 0, "approved_slots": 0, "hours": 0.0})
            cause_map[c]["hours"] = round(cause_map[c]["hours"] + float(a.get("duration_hours", 0.0)), 2)

    # Volunteers by status & city
    status_counts: dict[str, int] = {}
    city_counts: dict[str, int] = {}
    for v in vols:
        st = v.get("status", "pending")
        status_counts[st] = status_counts.get(st, 0) + 1
        ct = v.get("city") or "Unknown"
        city_counts[ct] = city_counts.get(ct, 0) + 1

    if has_date_filter:
        top_vols = sorted(
            approved_vols,
            key=lambda x: (-hours_by_vol_from_atts.get(x["_id"], 0.0), -len(events_attended_by_vol.get(x["_id"], set()))),
        )[:6]
        top_volunteer_rows = [
            {
                "id": oid_str(v["_id"]),
                "full_name": v.get("full_name", ""),
                "city": v.get("city", ""),
                "hours": hours_by_vol_from_atts.get(v["_id"], 0.0),
                "events_completed": len(events_attended_by_vol.get(v["_id"], set())),
            }
            for v in top_vols
        ]
    else:
        top_vols = sorted(approved_vols, key=lambda x: -float(x.get("total_verified_hours", 0.0)))[:6]
        top_volunteer_rows = [
            {
                "id": oid_str(v["_id"]),
                "full_name": v.get("full_name", ""),
                "city": v.get("city", ""),
                "hours": float(v.get("total_verified_hours", 0.0)),
                "events_completed": int(v.get("events_completed", 0)),
            }
            for v in top_vols
        ]

    return {
        "kpis": {
            "total_volunteers": len(vols),
            "approved_volunteers": len(approved_vols),
            "pending_volunteers": status_counts.get("pending", 0),
            "total_events": len(events),
            "completed_events": completed_events,
            "upcoming_events": upcoming_events,
            "ongoing_events": ongoing_events,
            "volunteers_registered": len(registered_vol_ids),
            "volunteers_confirmed": confirmed_count,
            "volunteers_attended": len(attended_vol_ids),
            "no_show_rate_pct": no_show_rate_pct,
            "total_verified_hours": total_hours,
            "retention_rate_pct": retention_pct,
            "average_event_rating": avg_rating,
        },
        "hours_by_cause": sorted(cause_map.values(), key=lambda x: (-x["hours"], -x["events"])),
        "volunteers_by_status": [{"status": k, "count": v} for k, v in status_counts.items()],
        "volunteers_by_city": sorted(
            [{"city": k, "count": v} for k, v in city_counts.items()],
            key=lambda x: -x["count"],
        )[:8],
        "top_volunteers": top_volunteer_rows,
        "recent_scans": [serialize_qr_scan(s) for s in recent_scans],
    }
