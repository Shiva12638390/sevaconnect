import re
from datetime import datetime
from typing import Literal
from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, Response, UploadFile, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.dependencies import assert_event_staff, get_current_user, get_db, get_optional_user, require_roles
from app.models.schemas import (
    EventCreate,
    EventStatusUpdate,
    EventUpdate,
    oid_str,
    parse_oid,
    serialize_event,
)
from app.services.audit_service import log_audit
from app.services.file_service import (
    delete_private_upload,
    read_private_upload_bytes,
    sanitize_download_filename,
    save_private_upload,
)
from app.services.geo_service import extract_lat_lng, geocode_fallback, haversine_km, make_geojson_point
from app.services.matching_service import suggest_volunteers_for_event
from app.services.notification_service import notify_nearby_volunteers_for_event
from app.services.rate_limit_service import get_client_ip
from app.services.time_service import ensure_utc, ist_day_bounds_utc, utcnow

router = APIRouter(prefix="/api/events", tags=["events"])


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


def _event_audit_snapshot(doc: dict) -> dict:
    start_at = ensure_utc(doc.get("start_at"))
    end_at = ensure_utc(doc.get("end_at"))
    return {
        "title": doc.get("title", ""),
        "cause": doc.get("cause", ""),
        "status": doc.get("status", ""),
        "start_at": start_at.isoformat() if start_at else None,
        "end_at": end_at.isoformat() if end_at else None,
        "address": doc.get("address", ""),
        "house_building": doc.get("house_building", ""),
        "street": doc.get("street", ""),
        "area": doc.get("area", ""),
        "landmark": doc.get("landmark", ""),
        "city": doc.get("city", ""),
        "state": doc.get("state", ""),
        "pincode": doc.get("pincode", ""),
        "volunteers_needed": int(doc.get("volunteers_needed", 0)),
        "coordinator_ids": [oid_str(cid) for cid in doc.get("coordinator_ids", [])],
    }


async def _build_event_stats_map(db: AsyncIOMotorDatabase, ev_oids: list) -> dict:
    if not ev_oids:
        return {}

    stats_map: dict = {
        eid: {
            "registrations_count": 0,
            "confirmed_count": 0,
            "checked_in_count": 0,
            "verified_hours": 0.0,
        }
        for eid in ev_oids
    }

    apps = await db.applications.find({"event_id": {"$in": ev_oids}}).to_list(length=None)
    for app in apps:
        eid = app.get("event_id")
        if eid not in stats_map:
            continue
        st = app.get("status")
        if st != "withdrawn":
            stats_map[eid]["registrations_count"] += 1
        if st == "approved":
            stats_map[eid]["confirmed_count"] += 1

    atts = await db.attendance.find({"event_id": {"$in": ev_oids}}).to_list(length=None)
    checked_vols_by_ev: dict = {eid: set() for eid in ev_oids}
    for att in atts:
        eid = att.get("event_id")
        if eid not in stats_map:
            continue
        approval_st = att.get("approval_status", "pending")
        if approval_st != "rejected" and att.get("volunteer_id") is not None:
            checked_vols_by_ev[eid].add(att["volunteer_id"])
        if approval_st in ("approved", "adjusted"):
            stats_map[eid]["verified_hours"] = round(
                stats_map[eid]["verified_hours"] + float(att.get("duration_hours", 0.0)),
                2,
            )

    for eid, vol_set in checked_vols_by_ev.items():
        stats_map[eid]["checked_in_count"] = len(vol_set)

    return stats_map


async def _enrich_serialized_events(
    db: AsyncIOMotorDatabase,
    docs: list[dict],
    *,
    current_user: dict | None = None,
    include_stats: bool = False,
    distances_by_id: dict | None = None,
) -> list[dict]:
    ev_oids = [d["_id"] for d in docs]
    stats_map = await _build_event_stats_map(db, ev_oids) if include_stats else {}

    bookmarked_ids: set[str] = set()
    app_status_map: dict = {}
    if current_user is not None:
        bookmarked_ids = {oid_str(eid) for eid in current_user.get("bookmarked_event_ids", [])}
        if ev_oids:
            apps = await db.applications.find(
                {"volunteer_id": current_user["_id"], "event_id": {"$in": ev_oids}}
            ).to_list(length=None)
            for app in apps:
                app_status_map[app["event_id"]] = app.get("status")

    items: list[dict] = []
    for d in docs:
        eid = d["_id"]
        dist = distances_by_id.get(eid) if distances_by_id else None
        ev_stats = stats_map.get(eid) if include_stats else None
        item = serialize_event(d, distance_km=dist, stats=ev_stats)
        if current_user is not None:
            item["is_bookmarked"] = oid_str(eid) in bookmarked_ids
            item["my_application_status"] = app_status_map.get(eid)
        items.append(item)
    return items


@router.get("")
async def list_events(
    status_filter: str | None = Query(default=None, alias="status"),
    bucket: Literal["all", "upcoming", "ongoing", "completed", "cancelled", "drafts"] = "all",
    today_only: bool = False,
    cause: str | None = None,
    skill: str | None = None,
    skills: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    open_spots_only: bool = False,
    assigned_only: bool = False,
    q: str | None = None,
    sort_by: Literal["start_at", "created_at", "volunteers_needed", "approved_count", "registrations", "hours"] = "start_at",
    sort_dir: Literal["asc", "desc"] = "asc",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=200, ge=1, le=500),
    include_stats: bool = False,
    current_user: dict | None = Depends(get_optional_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    now = utcnow()
    is_staff = current_user is not None and current_user.get("role") in ("admin", "coordinator")

    if not is_staff and (bucket == "drafts" or status_filter == "draft"):
        total_all = await db.events.count_documents({"status": {"$ne": "draft"}})
        return {
            "items": [],
            "total": 0,
            "page": page,
            "page_size": page_size,
            "total_all": total_all,
        }

    and_clauses: list[dict] = []
    if not is_staff:
        and_clauses.append({"status": {"$ne": "draft"}})

    if status_filter:
        and_clauses.append({"status": status_filter})

    if bucket == "ongoing":
        and_clauses.append({"status": {"$in": ["open", "full"]}, "start_at": {"$lte": now}, "end_at": {"$gt": now}})
    elif bucket == "upcoming":
        and_clauses.append({"status": {"$in": ["open", "full"]}, "start_at": {"$gt": now}})
    elif bucket == "completed":
        and_clauses.append(
            {
                "$or": [
                    {"status": "completed"},
                    {"status": {"$in": ["open", "full"]}, "end_at": {"$lte": now}},
                ]
            }
        )
    elif bucket == "cancelled":
        and_clauses.append({"status": "cancelled"})
    elif bucket == "drafts":
        and_clauses.append({"status": "draft"})

    if today_only:
        ist_start, ist_end = ist_day_bounds_utc(now)
        and_clauses.append({"start_at": {"$lt": ist_end}, "end_at": {"$gte": ist_start}})

    if cause:
        and_clauses.append({"cause": {"$regex": f"^{re.escape(cause.strip())}$", "$options": "i"}})

    if skill:
        and_clauses.append({"required_skills": skill.strip().lower()})
    elif skills:
        skill_list = [s.strip().lower() for s in skills.split(",") if s.strip()]
        if skill_list:
            and_clauses.append({"required_skills": {"$in": skill_list}})

    if date_from or date_to:
        date_q: dict = {}
        if date_from:
            date_q["$gte"] = ensure_utc(date_from)
        if date_to:
            date_q["$lte"] = ensure_utc(date_to)
        and_clauses.append({"start_at": date_q})

    if open_spots_only:
        and_clauses.append({"status": "open"})

    if assigned_only and current_user and current_user["role"] == "coordinator":
        and_clauses.append({"$or": [{"coordinator_ids": current_user["_id"]}, {"created_by": current_user["_id"]}]})

    if q:
        safe_q = re.escape(q.strip())
        and_clauses.append(
            {
                "$or": [
                    {"title": {"$regex": safe_q, "$options": "i"}},
                    {"description": {"$regex": safe_q, "$options": "i"}},
                    {"city": {"$regex": safe_q, "$options": "i"}},
                    {"cause": {"$regex": safe_q, "$options": "i"}},
                ]
            }
        )

    query: dict = {"$and": and_clauses} if and_clauses else {}
    if open_spots_only:
        query["$expr"] = {"$lt": ["$approved_count", "$volunteers_needed"]}

    total_matching = await db.events.count_documents(query)
    total_all = await db.events.count_documents({} if is_staff else {"status": {"$ne": "draft"}})

    sort_order = 1 if sort_dir == "asc" else -1
    skip = (page - 1) * page_size
    if sort_by in ("registrations", "hours"):
        all_docs = await db.events.find(query).sort("start_at", 1).to_list(length=None)
        stats_map = await _build_event_stats_map(db, [d["_id"] for d in all_docs])
        stat_key = "registrations_count" if sort_by == "registrations" else "verified_hours"
        all_docs.sort(
            key=lambda d: (stats_map.get(d["_id"], {}).get(stat_key, 0), ensure_utc(d["start_at"])),
            reverse=(sort_dir == "desc"),
        )
        docs = all_docs[skip : skip + page_size]
    else:
        docs = (
            await db.events.find(query)
            .sort(sort_by, sort_order)
            .skip(skip)
            .limit(page_size)
            .to_list(length=page_size)
        )
    items = await _enrich_serialized_events(db, docs, current_user=current_user, include_stats=include_stats)
    return {
        "items": items,
        "total": total_matching,
        "page": page,
        "page_size": page_size,
        "total_all": total_all,
    }


@router.get("/public")
async def list_public_events(
    status_filter: str | None = Query(default=None, alias="status"),
    cause: str | None = None,
    upcoming_only: bool = False,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    if status_filter == "draft":
        return {"items": [], "total": 0}

    query: dict = {}
    if status_filter:
        query["status"] = status_filter
    else:
        query["status"] = {"$ne": "draft"}

    if upcoming_only:
        now = utcnow()
        if not status_filter:
            query["status"] = {"$in": ["open", "full"]}
        elif status_filter in ("completed", "cancelled"):
            return {"items": [], "total": 0}
        query["end_at"] = {"$gt": now}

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
    sort_by: Literal["distance", "date", "spots_left"] = "distance",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    current_user: dict | None = Depends(get_optional_user),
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

    now = utcnow()
    base_filter: dict = {}
    if not include_completed:
        base_filter["status"] = {"$in": ["open", "full"]}
        base_filter["end_at"] = {"$gt": now}
    else:
        base_filter["status"] = {"$ne": "draft"}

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
            dq["$gte"] = ensure_utc(date_from)
        if date_to:
            dq["$lte"] = ensure_utc(date_to)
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

    matched_docs: list[dict] = []
    distances_by_id: dict = {}
    try:
        docs = await db.events.find(geo_query).to_list(length=500)
        for doc in docs:
            coords = extract_lat_lng(doc.get("location"))
            if not coords:
                continue
            dist = haversine_km(lat, lng, coords[0], coords[1])
            matched_docs.append(doc)
            distances_by_id[doc["_id"]] = dist
    except NotImplementedError:
        docs = await db.events.find(base_filter).to_list(length=500)
        for doc in docs:
            coords = extract_lat_lng(doc.get("location"))
            if not coords:
                continue
            dist = haversine_km(lat, lng, coords[0], coords[1])
            if dist <= radius_km:
                matched_docs.append(doc)
                distances_by_id[doc["_id"]] = dist

    if sort_by == "date":
        matched_docs.sort(key=lambda d: (ensure_utc(d["start_at"]), distances_by_id[d["_id"]]))
    elif sort_by == "spots_left":
        matched_docs.sort(
            key=lambda d: (
                -max(0, int(d.get("volunteers_needed", 0)) - int(d.get("approved_count", 0))),
                distances_by_id[d["_id"]],
            )
        )
    else:
        matched_docs.sort(key=lambda d: (distances_by_id[d["_id"]], ensure_utc(d["start_at"])))

    total = len(matched_docs)
    start = (page - 1) * page_size
    paged_docs = matched_docs[start : start + page_size]
    results = await _enrich_serialized_events(
        db,
        paged_docs,
        current_user=current_user,
        distances_by_id=distances_by_id,
    )

    return {
        "origin": {"lat": lat, "lng": lng, "label": resolved_label, "radius_km": radius_km},
        "items": results,
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/bookmarks/me")
async def list_my_bookmarked_events(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    raw_ids = current_user.get("bookmarked_event_ids", [])
    ev_oids = [eid if not isinstance(eid, str) else parse_oid(eid) for eid in raw_ids]
    ev_oids = [eid for eid in ev_oids if eid is not None]
    if not ev_oids:
        return {"items": [], "total": 0}

    query: dict = {"_id": {"$in": ev_oids}}
    if current_user.get("role") not in ("admin", "coordinator"):
        query["status"] = {"$ne": "draft"}

    docs = await db.events.find(query).sort("start_at", 1).to_list(length=None)
    items = await _enrich_serialized_events(db, docs, current_user=current_user)
    return {"items": items, "total": len(items)}


@router.post("/{event_id}/bookmark")
async def bookmark_event(
    event_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    if event_doc.get("status") == "draft" and current_user.get("role") not in ("admin", "coordinator"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")

    await db.users.update_one(
        {"_id": current_user["_id"]},
        {"$addToSet": {"bookmarked_event_ids": ev_oid}, "$set": {"updated_at": utcnow()}},
    )
    return {"event_id": event_id, "is_bookmarked": True}


@router.delete("/{event_id}/bookmark")
async def unbookmark_event(
    event_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    await db.users.update_one(
        {"_id": current_user["_id"]},
        {"$pull": {"bookmarked_event_ids": ev_oid}, "$set": {"updated_at": utcnow()}},
    )
    return {"event_id": event_id, "is_bookmarked": False}


@router.post("/{event_id}/cover")
async def upload_event_cover(
    event_id: str,
    request: Request,
    file: UploadFile = File(...),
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

    settings = get_settings()
    meta = await save_private_upload(
        db,
        file,
        category="event_covers",
        allow_pdf=False,
        max_mb=settings.MAX_UPLOAD_MB,
        owner_id=oid_str(current_user["_id"]),
    )
    now = utcnow()
    meta["uploaded_at"] = now
    old_meta = event_doc.get("cover_image_file") or event_doc.get("cover_image") or event_doc.get("cover_file")
    cover_url = f"/api/events/{event_id}/cover"

    await db.events.update_one(
        {"_id": ev_oid},
        {
            "$set": {
                "cover_image_file": meta,
                "cover_image_url": cover_url,
                "has_cover_image": True,
                "updated_at": now,
            }
        },
    )
    if old_meta:
        await delete_private_upload(db, old_meta)

    updated = await db.events.find_one({"_id": ev_oid})
    await log_audit(
        db,
        actor_id=oid_str(current_user["_id"]),
        actor_role=current_user["role"],
        action="event_cover_uploaded",
        resource_type="event",
        resource_id=event_id,
        details={"mime_type": meta["mime_type"], "size_bytes": meta["size_bytes"]},
        before_value={"cover_image_url": event_doc.get("cover_image_url")},
        after_value={"cover_image_url": cover_url},
        ip_address=get_client_ip(request),
    )
    return serialize_event(updated)


@router.get("/{event_id}/cover")
async def get_event_cover(
    event_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event cover not found.")
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    file_meta = event_doc.get("cover_image_file") or event_doc.get("cover_image") or event_doc.get("cover_file")
    if not file_meta:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event cover image not found.")

    data = await read_private_upload_bytes(db, file_meta)
    safe_name = sanitize_download_filename(file_meta.get("original_name", "cover"), "cover")
    return Response(
        content=data,
        media_type=file_meta["mime_type"],
        headers={
            "Content-Disposition": f'inline; filename="{safe_name}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "public, max-age=300",
        },
    )


@router.get("/{event_id}")
async def get_event_detail(
    event_id: str,
    current_user: dict | None = Depends(get_optional_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    doc = await db.events.find_one({"_id": ev_oid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    is_staff = current_user is not None and current_user.get("role") in ("admin", "coordinator")
    if doc.get("status") == "draft" and not is_staff:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    enriched = await _enrich_serialized_events(db, [doc], current_user=current_user)
    return enriched[0]


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_event(
    payload: EventCreate,
    request: Request,
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    start_at = ensure_utc(payload.start_at)
    end_at = ensure_utc(payload.end_at)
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
        "house_building": payload.house_building.strip(),
        "street": payload.street.strip(),
        "area": payload.area.strip(),
        "landmark": payload.landmark.strip(),
        "state": payload.state.strip(),
        "city": payload.city.strip(),
        "pincode": payload.pincode.strip(),
        "location": make_geojson_point(lat, lng),
        "geofence_radius_m": payload.geofence_radius_m,
        "require_geofence": payload.require_geofence,
        "required_skills": sorted({s.strip().lower() for s in payload.required_skills if s.strip()}),
        "volunteers_needed": payload.volunteers_needed,
        "approved_count": 0,
        "status": payload.status,
        "coordinator_ids": coord_oids,
        "qr_version": 1,
        "created_by": admin_user["_id"],
        "created_at": now,
        "updated_at": now,
    }
    res = await db.events.insert_one(doc)
    doc["_id"] = res.inserted_id

    notified_count = await notify_nearby_volunteers_for_event(db, doc) if doc["status"] == "open" else 0
    await log_audit(
        db,
        actor_id=oid_str(admin_user["_id"]),
        actor_role="admin",
        action="event_created",
        resource_type="event",
        resource_id=oid_str(doc["_id"]),
        details={"title": doc["title"], "status": doc["status"], "nearby_alerts_sent": notified_count},
        after_value=_event_audit_snapshot(doc),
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

    if event_doc.get("status") in ("completed", "cancelled") or ensure_utc(event_doc["end_at"]) <= utcnow():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Event has already ended or is closed.",
        )

    before_snapshot = _event_audit_snapshot(event_doc)
    data = payload.model_dump(exclude_none=True)
    lat = data.pop("lat", None)
    lng = data.pop("lng", None)

    for str_field in ("title", "description", "cause", "address", "house_building", "street", "area", "landmark", "state", "city", "pincode"):
        if str_field in data and isinstance(data[str_field], str):
            data[str_field] = data[str_field].strip()

    if "start_at" in data:
        data["start_at"] = ensure_utc(data["start_at"])
    if "end_at" in data:
        data["end_at"] = ensure_utc(data["end_at"])

    new_start = data.get("start_at", ensure_utc(event_doc["start_at"]))
    new_end = data.get("end_at", ensure_utc(event_doc["end_at"]))
    if new_end <= new_start:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Event end_at must be after start_at.")

    if "volunteers_needed" in data and data["volunteers_needed"] < event_doc.get("approved_count", 0):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="volunteers_needed cannot be reduced below currently approved volunteers.",
        )

    if (
        "volunteers_needed" in data
        and event_doc.get("status") == "full"
        and data["volunteers_needed"] > event_doc.get("approved_count", 0)
    ):
        data["status"] = "open"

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
        before_value=before_snapshot,
        after_value=_event_audit_snapshot(updated),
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

    now = utcnow()
    old_status = event_doc.get("status", "open")
    new_status = payload.status
    ev_end = ensure_utc(event_doc.get("end_at"))

    allowed_transitions = {
        "draft": {"draft", "open", "cancelled"},
        "open": {"open", "full", "completed", "cancelled", "draft"},
        "full": {"full", "open", "completed", "cancelled"},
        "completed": {"completed", "open"},
        "cancelled": {"cancelled", "open", "draft"},
    }
    if new_status not in allowed_transitions.get(old_status, {new_status}):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Invalid event status transition from '{old_status}' to '{new_status}'.",
        )

    if new_status in ("open", "full") and ev_end is not None and ev_end <= now:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot reopen a past event. Update event dates to the future first.",
        )

    await db.events.update_one(
        {"_id": ev_oid},
        {"$set": {"status": new_status, "updated_at": now}},
    )
    if new_status in ("completed", "cancelled"):
        await db.shifts.update_many(
            {"event_id": ev_oid, "status": {"$ne": "closed"}},
            {"$set": {"status": "closed", "updated_at": now}},
        )

    updated = await db.events.find_one({"_id": ev_oid})
    if old_status == "draft" and new_status == "open":
        await notify_nearby_volunteers_for_event(db, updated)

    await log_audit(
        db,
        actor_id=oid_str(current_user["_id"]),
        actor_role=current_user["role"],
        action="event_status_changed",
        resource_type="event",
        resource_id=event_id,
        details={"old_status": old_status, "status": new_status},
        before_value={"status": old_status},
        after_value={"status": new_status},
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
