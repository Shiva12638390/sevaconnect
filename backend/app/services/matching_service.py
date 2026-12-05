from datetime import datetime, timezone
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.models.schemas import oid_str
from app.services.geo_service import extract_lat_lng, haversine_km

DAY_MAP = {0: "mon", 1: "tue", 2: "wed", 3: "thu", 4: "fri", 5: "sat", 6: "sun"}


def _time_slot_for_dt(dt: datetime | None) -> str:
    if dt is None:
        return "morning"
    hour = dt.hour
    if hour < 12:
        return "morning"
    if hour < 17:
        return "afternoon"
    return "evening"


def _ensure_aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


async def suggest_volunteers_for_event(
    db: AsyncIOMotorDatabase,
    event_doc: dict,
    *,
    limit: int = 15,
) -> list[dict]:
    req_skills = {s.strip().lower() for s in event_doc.get("required_skills", []) if s.strip()}
    ev_coords = extract_lat_lng(event_doc.get("location"))
    ev_start = _ensure_aware(event_doc.get("start_at"))
    ev_day = DAY_MAP[ev_start.weekday()] if ev_start else None
    ev_slot = _time_slot_for_dt(ev_start)

    volunteers = await db.users.find({"role": "volunteer", "status": "approved"}).to_list(length=500)
    apps = await db.applications.find({"event_id": event_doc["_id"]}).to_list(length=500)
    app_by_vol = {app["volunteer_id"]: app["status"] for app in apps}

    suggestions: list[dict] = []
    for vol in volunteers:
        vol_skills = {s.strip().lower() for s in vol.get("skills", []) if s.strip()}
        matched = sorted(req_skills & vol_skills)
        missing = sorted(req_skills - vol_skills)

        # 1. Skills score (0-45)
        if not req_skills:
            skill_score = 45.0
        else:
            skill_score = 45.0 * (len(matched) / len(req_skills))

        # 2. Availability score (0-20)
        avail = vol.get("availability") or {}
        days = {d.strip().lower() for d in avail.get("days", [])}
        slots = {s.strip().lower() for s in avail.get("slots", [])}
        day_match = bool(ev_day and ev_day in days)
        slot_match = bool(ev_slot in slots)
        avail_score = (12.0 if day_match else 0.0) + (8.0 if slot_match else 0.0)
        if not days and not slots:
            avail_score = 8.0

        # 3. Distance score (0-20)
        vol_coords = extract_lat_lng(vol.get("location"))
        distance_km: float | None = None
        if ev_coords and vol_coords:
            distance_km = haversine_km(ev_coords[0], ev_coords[1], vol_coords[0], vol_coords[1])
            if distance_km <= 10:
                dist_score = 20.0
            elif distance_km <= 25:
                dist_score = 15.0
            elif distance_km <= 50:
                dist_score = 10.0
            elif distance_km <= 100:
                dist_score = 5.0
            else:
                dist_score = 0.0
        else:
            dist_score = 5.0

        # 4. Reliability / verification score (0-15)
        reliability = 0.0
        if vol.get("background_check_status") == "cleared":
            reliability += 8.0
        hours = float(vol.get("total_verified_hours", 0.0))
        reliability += min(7.0, hours / 10.0 * 7.0)

        total_score = round(skill_score + avail_score + dist_score + reliability, 1)
        suggestions.append(
            {
                "volunteer_id": oid_str(vol["_id"]),
                "full_name": vol.get("full_name", ""),
                "city": vol.get("city", ""),
                "skills": vol.get("skills", []),
                "matched_skills": matched,
                "missing_skills": missing,
                "distance_km": distance_km,
                "availability_match": day_match and slot_match,
                "background_check_status": vol.get("background_check_status", "not_required"),
                "total_verified_hours": hours,
                "match_score": total_score,
                "application_status": app_by_vol.get(vol["_id"]),
            }
        )

    suggestions.sort(key=lambda x: (-x["match_score"], x["distance_km"] if x["distance_km"] is not None else 99999.0))
    return suggestions[:limit]
