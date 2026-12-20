from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Request, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument

from app.dependencies import (
    assert_event_staff,
    get_coordinator_event_ids,
    get_current_user,
    get_db,
    require_approved_volunteer,
    require_roles,
)
from app.models.schemas import ShiftCreate, ShiftUpdate, oid_str, parse_oid, serialize_event, serialize_shift
from app.services.audit_service import log_audit
from app.services.rate_limit_service import get_client_ip
from app.services.time_service import ensure_utc, utcnow

router = APIRouter(tags=["shifts"])


def _assert_event_open_for_shift_mutations(event_doc: dict) -> None:
    if event_doc.get("status") in ("completed", "cancelled", "draft") or ensure_utc(event_doc["end_at"]) <= utcnow():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Event has already ended or is closed.",
        )


def _shift_audit_snapshot(doc: dict) -> dict:
    start_at = ensure_utc(doc.get("start_at"))
    end_at = ensure_utc(doc.get("end_at"))
    return {
        "title": doc.get("title", ""),
        "description": doc.get("description", ""),
        "start_at": start_at.isoformat() if start_at else None,
        "end_at": end_at.isoformat() if end_at else None,
        "capacity": int(doc.get("capacity", 0)),
        "status": doc.get("status", "open"),
        "required_skills": doc.get("required_skills", []),
    }


async def _find_overlapping_shift(
    db: AsyncIOMotorDatabase,
    volunteer_oid,
    start_at: datetime,
    end_at: datetime,
    exclude_shift_oid=None,
) -> dict | None:
    query: dict = {
        "assigned_volunteer_ids": volunteer_oid,
        "start_at": {"$lt": end_at},
        "end_at": {"$gt": start_at},
    }
    if exclude_shift_oid is not None:
        query["_id"] = {"$ne": exclude_shift_oid}
    return await db.shifts.find_one(query)


@router.get("/api/events/{event_id}/shifts")
async def list_event_shifts(
    event_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    docs = await db.shifts.find({"event_id": ev_oid}).sort("start_at", 1).to_list(length=100)
    uid = oid_str(current_user["_id"])
    return {"items": [serialize_shift(d, current_user_id=uid) for d in docs], "total": len(docs)}


@router.post("/api/events/{event_id}/shifts", status_code=status.HTTP_201_CREATED)
async def create_shift(
    event_id: str,
    payload: ShiftCreate,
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
    _assert_event_open_for_shift_mutations(event_doc)

    start_at = ensure_utc(payload.start_at)
    end_at = ensure_utc(payload.end_at)
    if end_at <= start_at:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Shift end_at must be after start_at.")

    now = utcnow()
    doc = {
        "event_id": ev_oid,
        "title": payload.title.strip(),
        "description": payload.description.strip(),
        "start_at": start_at,
        "end_at": end_at,
        "capacity": payload.capacity,
        "status": "open",
        "assigned_volunteer_ids": [],
        "required_skills": sorted({s.strip().lower() for s in payload.required_skills if s.strip()}),
        "created_at": now,
        "updated_at": now,
    }
    res = await db.shifts.insert_one(doc)
    doc["_id"] = res.inserted_id
    await log_audit(
        db,
        actor_id=oid_str(current_user["_id"]),
        actor_role=current_user["role"],
        action="shift_created",
        resource_type="shift",
        resource_id=oid_str(doc["_id"]),
        details={"event_id": event_id, "title": doc["title"]},
        after_value=_shift_audit_snapshot(doc),
        ip_address=get_client_ip(request),
    )
    return serialize_shift(doc)


@router.put("/api/shifts/{shift_id}")
async def update_shift(
    shift_id: str,
    payload: ShiftUpdate,
    request: Request,
    current_user: dict = Depends(require_roles("admin", "coordinator")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    sh_oid = parse_oid(shift_id)
    if not sh_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shift not found.")
    shift_doc = await db.shifts.find_one({"_id": sh_oid})
    if not shift_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shift not found.")
    event_doc = await db.events.find_one({"_id": shift_doc["event_id"]})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parent event not found.")
    assert_event_staff(current_user, event_doc)
    _assert_event_open_for_shift_mutations(event_doc)

    if shift_doc.get("status") == "closed":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Shift is closed and cannot be updated.")

    before_snapshot = _shift_audit_snapshot(shift_doc)
    data = payload.model_dump(exclude_none=True)
    if "title" in data:
        data["title"] = data["title"].strip()
    if "description" in data:
        data["description"] = data["description"].strip()
    if "start_at" in data:
        data["start_at"] = ensure_utc(data["start_at"])
    if "end_at" in data:
        data["end_at"] = ensure_utc(data["end_at"])
    new_start = data.get("start_at", ensure_utc(shift_doc["start_at"]))
    new_end = data.get("end_at", ensure_utc(shift_doc["end_at"]))
    if new_end <= new_start:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Shift end_at must be after start_at.")

    assigned_len = len(shift_doc.get("assigned_volunteer_ids", []))
    if "capacity" in data and data["capacity"] < assigned_len:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Shift capacity cannot be reduced below currently signed-up volunteers.",
        )
    if "required_skills" in data:
        data["required_skills"] = sorted({s.strip().lower() for s in data["required_skills"] if s.strip()})

    data["updated_at"] = utcnow()
    await db.shifts.update_one({"_id": sh_oid}, {"$set": data})
    updated = await db.shifts.find_one({"_id": sh_oid})
    await log_audit(
        db,
        actor_id=oid_str(current_user["_id"]),
        actor_role=current_user["role"],
        action="shift_updated",
        resource_type="shift",
        resource_id=shift_id,
        before_value=before_snapshot,
        after_value=_shift_audit_snapshot(updated),
        ip_address=get_client_ip(request),
    )
    return serialize_shift(updated)


@router.delete("/api/shifts/{shift_id}")
async def delete_shift(
    shift_id: str,
    request: Request,
    current_user: dict = Depends(require_roles("admin", "coordinator")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    sh_oid = parse_oid(shift_id)
    if not sh_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shift not found.")
    shift_doc = await db.shifts.find_one({"_id": sh_oid})
    if not shift_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shift not found.")
    event_doc = await db.events.find_one({"_id": shift_doc["event_id"]})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parent event not found.")
    assert_event_staff(current_user, event_doc)
    _assert_event_open_for_shift_mutations(event_doc)

    before_snapshot = _shift_audit_snapshot(shift_doc)
    await db.shifts.delete_one({"_id": sh_oid})
    await log_audit(
        db,
        actor_id=oid_str(current_user["_id"]),
        actor_role=current_user["role"],
        action="shift_deleted",
        resource_type="shift",
        resource_id=shift_id,
        before_value=before_snapshot,
        ip_address=get_client_ip(request),
    )
    return {"message": "Shift deleted."}


@router.post("/api/shifts/{shift_id}/signup")
async def signup_for_shift(
    shift_id: str,
    request: Request,
    volunteer: dict = Depends(require_approved_volunteer),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    sh_oid = parse_oid(shift_id)
    if not sh_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shift not found.")
    shift_doc = await db.shifts.find_one({"_id": sh_oid})
    if not shift_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shift not found.")

    event_doc = await db.events.find_one({"_id": shift_doc["event_id"]})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parent event not found.")
    _assert_event_open_for_shift_mutations(event_doc)

    if shift_doc.get("status") == "closed" or ensure_utc(shift_doc["end_at"]) <= utcnow():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Shift is closed or has already ended.")

    # 1. Require an approved application for the parent event
    approved_app = await db.applications.find_one(
        {
            "event_id": shift_doc["event_id"],
            "volunteer_id": volunteer["_id"],
            "status": "approved",
        }
    )
    if not approved_app:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="An approved event application is required before signing up for shifts.",
        )

    shift_start = ensure_utc(shift_doc["start_at"])
    shift_end = ensure_utc(shift_doc["end_at"])

    # 2. Pre-check time-overlap conflict
    conflict = await _find_overlapping_shift(db, volunteer["_id"], shift_start, shift_end, exclude_shift_oid=sh_oid)
    if conflict:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Shift conflicts with '{conflict['title']}' ({conflict['start_at'].isoformat()} - {conflict['end_at'].isoformat()}).",
        )

    # 3. Atomic shift capacity reservation
    updated = await db.shifts.find_one_and_update(
        {
            "_id": sh_oid,
            "status": {"$ne": "closed"},
            "assigned_volunteer_ids": {"$ne": volunteer["_id"]},
            "$expr": {"$lt": [{"$size": "$assigned_volunteer_ids"}, "$capacity"]},
        },
        {"$push": {"assigned_volunteer_ids": volunteer["_id"]}},
        return_document=ReturnDocument.AFTER,
    )
    if not updated:
        latest = await db.shifts.find_one({"_id": sh_oid})
        if latest and latest.get("status") == "closed":
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Shift is closed.")
        if latest and volunteer["_id"] in latest.get("assigned_volunteer_ids", []):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="You are already signed up for this shift.")
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This shift is already full.")

    # 4. Post-reservation conflict re-check to prevent concurrent overlap races
    race_conflict = await _find_overlapping_shift(db, volunteer["_id"], shift_start, shift_end, exclude_shift_oid=sh_oid)
    if race_conflict:
        await db.shifts.update_one({"_id": sh_oid}, {"$pull": {"assigned_volunteer_ids": volunteer["_id"]}})
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Concurrent shift conflict detected with '{race_conflict['title']}'.",
        )

    await log_audit(
        db,
        actor_id=oid_str(volunteer["_id"]),
        actor_role="volunteer",
        action="shift_signed_up",
        resource_type="shift",
        resource_id=shift_id,
        details={"event_id": oid_str(shift_doc["event_id"])},
        ip_address=get_client_ip(request),
    )
    return serialize_shift(updated, current_user_id=oid_str(volunteer["_id"]))


@router.delete("/api/shifts/{shift_id}/signup")
async def cancel_shift_signup(
    shift_id: str,
    request: Request,
    volunteer: dict = Depends(require_roles("volunteer")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    sh_oid = parse_oid(shift_id)
    if not sh_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shift not found.")
    shift_doc = await db.shifts.find_one({"_id": sh_oid})
    if not shift_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shift not found.")
    event_doc = await db.events.find_one({"_id": shift_doc["event_id"]})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parent event not found.")
    _assert_event_open_for_shift_mutations(event_doc)

    updated = await db.shifts.find_one_and_update(
        {"_id": sh_oid},
        {"$pull": {"assigned_volunteer_ids": volunteer["_id"]}},
        return_document=ReturnDocument.AFTER,
    )
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Shift not found.")

    await log_audit(
        db,
        actor_id=oid_str(volunteer["_id"]),
        actor_role="volunteer",
        action="shift_signup_cancelled",
        resource_type="shift",
        resource_id=shift_id,
        ip_address=get_client_ip(request),
    )
    return serialize_shift(updated, current_user_id=oid_str(volunteer["_id"]))


@router.get("/api/shifts/calendar")
async def shift_calendar(
    upcoming_only: bool = False,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    role = current_user["role"]
    query: dict = {}
    if role == "volunteer":
        query["assigned_volunteer_ids"] = current_user["_id"]
    elif role == "coordinator":
        ev_ids = await get_coordinator_event_ids(db, current_user["_id"])
        query["event_id"] = {"$in": ev_ids}

    if upcoming_only:
        query["end_at"] = {"$gt": utcnow()}
        query["status"] = {"$ne": "closed"}

    shifts = await db.shifts.find(query).sort("start_at", 1).to_list(length=300)
    ev_ids = list({s["event_id"] for s in shifts})
    events = await db.events.find({"_id": {"$in": ev_ids}}).to_list(length=200)
    ev_map = {e["_id"]: serialize_event(e) for e in events}

    uid = oid_str(current_user["_id"])
    items = []
    for sh in shifts:
        ev_serialized = ev_map.get(sh["event_id"])
        if upcoming_only and ev_serialized and ev_serialized.get("status") in ("completed", "cancelled", "draft"):
            continue
        item = serialize_shift(sh, current_user_id=uid)
        item["event"] = ev_serialized
        items.append(item)
    return {"items": items, "total": len(items)}
