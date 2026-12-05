from fastapi import APIRouter, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.dependencies import get_db, require_roles
from app.models.schemas import oid_str, serialize_qr_scan

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("/overview")
async def get_admin_analytics(
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    vols = await db.users.find({"role": "volunteer"}).to_list(length=2000)
    events = await db.events.find({}).to_list(length=1000)
    atts = await db.attendance.find({}).to_list(length=5000)
    feedbacks = await db.feedback.find({}).to_list(length=2000)
    recent_scans = await db.qr_scans.find({}).sort("scanned_at", -1).to_list(length=15)

    approved_vols = [v for v in vols if v.get("status") == "approved"]
    total_hours = round(sum(float(v.get("total_verified_hours", 0.0)) for v in approved_vols), 1)
    returning_vols = sum(1 for v in approved_vols if int(v.get("events_completed", 0)) >= 2)
    retention_pct = round((returning_vols / len(approved_vols)) * 100.0, 1) if approved_vols else 0.0
    avg_rating = round(sum(f["rating"] for f in feedbacks) / len(feedbacks), 2) if feedbacks else 0.0

    # Hours & event counts by cause
    cause_map: dict[str, dict] = {}
    ev_by_id = {e["_id"]: e for e in events}
    for ev in events:
        c = ev.get("cause", "General")
        cause_map.setdefault(c, {"cause": c, "events": 0, "approved_slots": 0, "hours": 0.0})
        cause_map[c]["events"] += 1
        cause_map[c]["approved_slots"] += int(ev.get("approved_count", 0))

    for a in atts:
        if a.get("approval_status") in ("approved", "adjusted"):
            ev = ev_by_id.get(a["event_id"])
            if ev:
                c = ev.get("cause", "General")
                cause_map.setdefault(c, {"cause": c, "events": 0, "approved_slots": 0, "hours": 0.0})
                cause_map[c]["hours"] = round(cause_map[c]["hours"] + float(a.get("duration_hours", 0.0)), 1)

    # Volunteers by status & city
    status_counts: dict[str, int] = {}
    city_counts: dict[str, int] = {}
    for v in vols:
        st = v.get("status", "pending")
        status_counts[st] = status_counts.get(st, 0) + 1
        ct = v.get("city") or "Unknown"
        city_counts[ct] = city_counts.get(ct, 0) + 1

    top_vols = sorted(approved_vols, key=lambda x: -float(x.get("total_verified_hours", 0.0)))[:6]

    return {
        "kpis": {
            "total_volunteers": len(vols),
            "approved_volunteers": len(approved_vols),
            "pending_volunteers": status_counts.get("pending", 0),
            "total_events": len(events),
            "completed_events": sum(1 for e in events if e.get("status") == "completed"),
            "total_verified_hours": total_hours,
            "retention_rate_pct": retention_pct,
            "average_event_rating": avg_rating,
        },
        "hours_by_cause": sorted(cause_map.values(), key=lambda x: -x["events"]),
        "volunteers_by_status": [{"status": k, "count": v} for k, v in status_counts.items()],
        "volunteers_by_city": sorted(
            [{"city": k, "count": v} for k, v in city_counts.items()],
            key=lambda x: -x["count"],
        )[:8],
        "top_volunteers": [
            {
                "id": oid_str(v["_id"]),
                "full_name": v.get("full_name", ""),
                "city": v.get("city", ""),
                "hours": float(v.get("total_verified_hours", 0.0)),
                "events_completed": int(v.get("events_completed", 0)),
            }
            for v in top_vols
        ],
        "recent_scans": [serialize_qr_scan(s) for s in recent_scans],
    }
