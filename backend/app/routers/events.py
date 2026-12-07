import re
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.dependencies import assert_event_staff, get_db, get_optional_user, require_roles
from app.models.schemas import (
    EventCreate,
    EventStatusUpdate,
    EventUpdate,
    oid_str,
    parse_oid,
    serialize_event,
)
from app.services.audit_service import log_audit
from app.services.geo_service import extract_lat_lng, geocode_fallback, haversine_km, make_geojson_point
from app.services.matching_service import suggest_volunteers_for_event
from app.services.notification_service import notify_nearby_volunteers_for_event
from app.services.rate_limit_service import get_client_ip
from app.services.security import utcnow

router = APIRouter(prefix="/api/events", tags=["events"])


def _ensure_aware(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


async def _resolve_coordinator_oids(db: AsyncIOMotorDatabase, coordinator_ids: list[str]) -> list:
    coord_oids = []
    seen = set()
    for cid_str in coordinator_ids:
        cid = parse_oid(cid_str)
        if not cid:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid coordinator ID: {cid_str}")
        if cid in seen:
            continue
        coord_user = await db.users.find_one({"_id": cid, "role": {"$in": ["coordinator", "admin"]}})
        if not coord_user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Coordinator {cid_str} must exist with coordinator or admin role.",
            )
        seen.add(cid)
        coord_oids.append(cid)
    return coord_oids


@router.get("")
async def list_events(
    status_filter: str | None = Query(default=None, alias="status"),
    cause: str | None = None,
    skill: str | None = None,
    skills: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    open_spots_only: bool = False,
    assigned_only: bool = False,
    q: str | None = None,
    current_user: dict | None = Depends(get_optional_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    query: dict = {}
    if status_filter:
        query["status"] = status_filter
    if cause:
        query["cause"] = {"$regex": f"^{re.escape(cause.strip())}$", "$options": "i"}
    if skill:
        query["required_skills"] = skill.strip().lower()
    if date_from or date_to:
        date_q: dict = {}
        if date_from:
            date_q["$gte"] = _ensure_aware(date_from)
        if date_to:
            date_q["$lte"] = _ensure_aware(date_to)
        query["start_at"] = date_q
    if open_spots_only:
        query["status"] = "open"
        query["$expr"] = {"$lt": ["$approved_count", "$volunteers_needed"]}
    if assigned_only and current_user and current_user["role"] == "coordinator":
        query["$or"] = [{"coordinator_ids": current_user["_id"]}, {"created_by": current_user["_id"]}]
    if q:
        safe_q = re.escape(q.strip())
        search_q = [
            {"title": {"$regex": safe_q, "$options": "i"}},
            {"description": {"$regex": safe_q, "$options": "i"}},
            {"city": {"$regex": safe_q, "$options": "i"}},
            {"cause": {"$regex": safe_q, "$options": "i"}},
        ]
        if "$or" in query:
            query = {"$and": [{"$or": query.pop("$or")}, {"$or": search_q}], **query}
        else:
            query["$or"] = search_q

    docs = await db.events.find(query).sort("start_at", 1).to_list(length=200)
    return {"items": [serialize_event(d) for d in docs], "total": len(docs)}


@router.get("/public")
async def list_public_events(
    status_filter: str | None = Query(default=None, alias="status"),
    cause: str | None = None,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    query: dict = {}
    if status_filter:
        query["status"] = status_filter
    if cause:
        query["cause"] = {"$regex": f"^{re.escape(cause.strip())}$", "$options": "i"}
    docs = await db.events.find(query).sort("start_at", 1).to_list(length=100)
    return {"items": [serialize_event(d) for d in docs], "total": len(docs)}


@router.get("/nearby")
async def nearby_events(
    lat: float | None = Query(default=None, ge=-90, le=90),
    lng: float | None = Query(default=None, ge=-180, le=180),
    city: str | None = None,
    pincode: str | None = None,
    radius_km: float = Query(default=25.0, ge=1.0, le=200.0),
    cause: str | None = None,
    skill: str | None = None,
    skills: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    open_spots_only: bool = False,
    include_completed: bool = False,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    resolved_label = "Current Location"
    if lat is None or lng is None:
        geo = geocode_fallback(city, pincode)
        if not geo:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Provide browser geolocation (lat/lng) or a supported city/pincode.",
            )
        lat, lng, resolved_label = geo

    base_filter: dict = {}
    if not include_completed:
        base_filter["status"] = {"$in": ["open", "full"]}
    if open_spots_only:
        base_filter["status"] = "open"
        base_filter["$expr"] = {"$lt": ["$approved_count", "$volunteers_needed"]}
    if cause:
        base_filter["cause"] = {"$regex": f"^{re.escape(cause.strip())}$", "$options": "i"}
    if skill:
        base_filter["required_skills"] = skill.strip().lower()
    elif skills:
        skill_list = [s.strip().lower() for s in skills.split(",") if s.strip()]
        if skill_list:
            base_filter["required_skills"] = {"$in": skill_list}
    if date_from or date_to:
        dq: dict = {}
        if date_from:
            dq["$gte"] = _ensure_aware(date_from)
        if date_to:
            dq["$lte"] = _ensure_aware(date_to)
        base_filter["start_at"] = dq

    geo_query = {
        **base_filter,
        "location": {
            "$nearSphere": {
                "$geometry": make_geojson_point(lat, lng),
                "$maxDistance": int(radius_km * 1000),
            }
        },
    }

    try:
        docs = await db.events.find(geo_query).to_list(length=200)
        results = []
        for doc in docs:
            coords = extract_lat_lng(doc.get("location"))
            if not coords:
                continue
            dist = haversine_km(lat, lng, coords[0], coords[1])
            results.append(serialize_event(doc, distance_km=dist))
    except NotImplementedError:
        # In-memory test engine fallback while keeping real MongoDB Atlas $nearSphere on 2dsphere index
        docs = await db.events.find(base_filter).to_list(length=500)
        results = []
        for doc in docs:
            coords = extract_lat_lng(doc.get("location"))
            if not coords:
                continue
            dist = haversine_km(lat, lng, coords[0], coords[1])
            if dist <= radius_km:
                results.append(serialize_event(doc, distance_km=dist))
        results.sort(key=lambda item: item["distance_km"])

    return {
        "origin": {"lat": lat, "lng": lng, "label": resolved_label, "radius_km": radius_km},
        "items": results,
        "total": len(results),
    }


@router.get("/{event_id}")
async def get_event_detail(
    event_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    doc = await db.events.find_one({"_id": ev_oid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    return serialize_event(doc)


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_event(
    payload: EventCreate,
    request: Request,
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    start_at = _ensure_aware(payload.start_at)
    end_at = _ensure_aware(payload.end_at)
    if end_at <= start_at:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Event end_at must be after start_at.")

    lat, lng = payload.lat, payload.lng
    if lat is None or lng is None:
        geo = geocode_fallback(payload.city, payload.pincode)
        if not geo:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please pick a map location pin or provide a valid city/pincode.",
            )
        lat, lng = geo[0], geo[1]

    coord_oids = await _resolve_coordinator_oids(db, payload.coordinator_ids)

    now = utcnow()
    doc = {
        "title": payload.title.strip(),
        "description": payload.description.strip(),
        "cause": payload.cause.strip(),
        "start_at": start_at,
        "end_at": end_at,
        "address": payload.address.strip(),
        "city": payload.city.strip(),
        "pincode": payload.pincode.strip(),
        "location": make_geojson_point(lat, lng),
        "geofence_radius_m": payload.geofence_radius_m,
        "require_geofence": payload.require_geofence,
        "required_skills": sorted({s.strip().lower() for s in payload.required_skills if s.strip()}),
        "volunteers_needed": payload.volunteers_needed,
        "approved_count": 0,
        "status": "open",
        "coordinator_ids": coord_oids,
        "qr_version": 1,
        "created_by": admin_user["_id"],
        "created_at": now,
        "updated_at": now,
    }
    res = await db.events.insert_one(doc)
    doc["_id"] = res.inserted_id

    notified_count = await notify_nearby_volunteers_for_event(db, doc)
    await log_audit(
        db,
        actor_id=oid_str(admin_user["_id"]),
        actor_role="admin",
        action="event_created",
        resource_type="event",
        resource_id=oid_str(doc["_id"]),
        details={"title": doc["title"], "nearby_alerts_sent": notified_count},
        ip_address=get_client_ip(request),
    )

    out = serialize_event(doc)
    out["nearby_alerts_sent"] = notified_count
    return out


@router.put("/{event_id}")
async def update_event(
    event_id: str,
    payload: EventUpdate,
    request: Request,
    current_user: dict = Depends(require_roles("admin", "coordinator")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    assert_event_staff(current_user, event_doc)

    data = payload.model_dump(exclude_none=True)
    lat = data.pop("lat", None)
    lng = data.pop("lng", None)

    if "start_at" in data:
        data["start_at"] = _ensure_aware(data["start_at"])
    if "end_at" in data:
        data["end_at"] = _ensure_aware(data["end_at"])

    new_start = data.get("start_at", _ensure_aware(event_doc["start_at"]))
    new_end = data.get("end_at", _ensure_aware(event_doc["end_at"]))
    if new_end <= new_start:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Event end_at must be after start_at.")

    if "volunteers_needed" in data and data["volunteers_needed"] < event_doc.get("approved_count", 0):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="volunteers_needed cannot be reduced below currently approved volunteers.",
        )

    if "required_skills" in data:
        data["required_skills"] = sorted({s.strip().lower() for s in data["required_skills"] if s.strip()})

    if "coordinator_ids" in data:
        if current_user["role"] != "admin":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only Admins can reassign coordinators.")
        data["coordinator_ids"] = await _resolve_coordinator_oids(db, data["coordinator_ids"])

    if lat is not None and lng is not None:
        data["location"] = make_geojson_point(lat, lng)

    data["updated_at"] = utcnow()
    await db.events.update_one({"_id": ev_oid}, {"$set": data})
    updated = await db.events.find_one({"_id": ev_oid})
    await log_audit(
        db,
        actor_id=oid_str(current_user["_id"]),
        actor_role=current_user["role"],
        action="event_updated",
        resource_type="event",
        resource_id=event_id,
        ip_address=get_client_ip(request),
    )
    return serialize_event(updated)


@router.patch("/{event_id}/status")
async def update_event_status(
    event_id: str,
    payload: EventStatusUpdate,
    request: Request,
    current_user: dict = Depends(require_roles("admin", "coordinator")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    assert_event_staff(current_user, event_doc)

    await db.events.update_one(
        {"_id": ev_oid},
        {"$set": {"status": payload.status, "updated_at": utcnow()}},
    )
    updated = await db.events.find_one({"_id": ev_oid})
    await log_audit(
        db,
        actor_id=oid_str(current_user["_id"]),
        actor_role=current_user["role"],
        action="event_status_changed",
        resource_type="event",
        resource_id=event_id,
        details={"status": payload.status},
        ip_address=get_client_ip(request),
    )
    return serialize_event(updated)


@router.get("/{event_id}/suggested-volunteers")
async def get_suggested_volunteers(
    event_id: str,
    limit: int = Query(default=15, ge=1, le=50),
    current_user: dict = Depends(require_roles("admin", "coordinator")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    assert_event_staff(current_user, event_doc)

    suggestions = await suggest_volunteers_for_event(db, event_doc, limit=limit)
    return {"event_id": event_id, "items": suggestions, "total": len(suggestions)}
