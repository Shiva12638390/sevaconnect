from fastapi import APIRouter, Depends, HTTPException, Request, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.dependencies import assert_event_staff, get_db, require_approved_volunteer, require_roles
from app.models.schemas import (
    ApplicationCreate,
    ApplicationReview,
    oid_str,
    parse_oid,
    serialize_application,
    serialize_event,
)
from app.services.audit_service import log_audit
from app.services.notification_service import create_notification, dispatch_email
from app.services.rate_limit_service import get_client_ip
from app.services.time_service import ensure_utc, utcnow

router = APIRouter(tags=["applications"])


def _assert_event_open_for_mutations(event_doc: dict) -> None:
    if event_doc.get("status") in ("completed", "cancelled", "draft") or ensure_utc(event_doc["end_at"]) <= utcnow():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Event has already ended or is closed.",
        )


@router.post("/api/events/{event_id}/apply", status_code=status.HTTP_201_CREATED)
async def apply_to_event(
    event_id: str,
    payload: ApplicationCreate,
    request: Request,
    volunteer: dict = Depends(require_approved_volunteer),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")

    _assert_event_open_for_mutations(event_doc)

    if event_doc.get("status") != "open" or event_doc.get("approved_count", 0) >= event_doc.get("volunteers_needed", 0):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This event is no longer accepting applications.")

    pref_shift_oid = None
    if payload.preferred_shift_id:
        pref_shift_oid = parse_oid(payload.preferred_shift_id)
        if not pref_shift_oid:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid preferred_shift_id.")
        shift = await db.shifts.find_one({"_id": pref_shift_oid, "event_id": ev_oid})
        if not shift:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Preferred shift does not belong to this event.")
        if shift.get("status") == "closed" or ensure_utc(shift["end_at"]) <= utcnow():
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Preferred shift is closed or has ended.")

    now = utcnow()
    doc = {
        "event_id": ev_oid,
        "volunteer_id": volunteer["_id"],
        "preferred_shift_id": pref_shift_oid,
        "note": payload.note.strip(),
        "status": "pending",
        "review_note": "",
        "reviewed_by": None,
        "reviewed_at": None,
        "created_at": now,
    }
    try:
        res = await db.applications.insert_one(doc)
        doc["_id"] = res.inserted_id
    except DuplicateKeyError as exc:
        existing = await db.applications.find_one({"event_id": ev_oid, "volunteer_id": volunteer["_id"]})
        if not existing or existing.get("status") != "withdrawn":
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="You have already applied to this event.") from exc
        updated = await db.applications.find_one_and_update(
            {"_id": existing["_id"], "status": "withdrawn"},
            {
                "$set": {
                    "preferred_shift_id": pref_shift_oid,
                    "note": payload.note.strip(),
                    "status": "pending",
                    "review_note": "",
                    "reviewed_by": None,
                    "reviewed_at": None,
                    "created_at": now,
                }
            },
            return_document=ReturnDocument.AFTER,
        )
        if not updated:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="You have already applied to this event.") from exc
        doc = updated

    await log_audit(
        db,
        actor_id=oid_str(volunteer["_id"]),
        actor_role="volunteer",
        action="application_submitted",
        resource_type="application",
        resource_id=oid_str(doc["_id"]),
        details={"event_id": event_id},
        after_value={"status": "pending", "event_id": event_id},
        ip_address=get_client_ip(request),
    )
    return serialize_application(doc)


@router.get("/api/applications/me")
async def list_my_applications(
    volunteer: dict = Depends(require_roles("volunteer")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    apps = await db.applications.find({"volunteer_id": volunteer["_id"]}).sort("created_at", -1).to_list(length=200)
    ev_ids = [a["event_id"] for a in apps]
    events = await db.events.find({"_id": {"$in": ev_ids}}).to_list(length=200)
    ev_map = {e["_id"]: serialize_event(e) for e in events}

    items = []
    for app in apps:
        item = serialize_application(app)
        item["event"] = ev_map.get(app["event_id"])
        items.append(item)
    return {"items": items, "total": len(items)}


@router.delete("/api/applications/{app_id}")
async def withdraw_application(
    app_id: str,
    request: Request,
    volunteer: dict = Depends(require_roles("volunteer")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    app_oid = parse_oid(app_id)
    if not app_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    app_doc = await db.applications.find_one({"_id": app_oid, "volunteer_id": volunteer["_id"]})
    if not app_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")
    if app_doc["status"] == "withdrawn":
        return serialize_application(app_doc)

    was_approved = app_doc["status"] == "approved"
    if was_approved:
        event_doc = await db.events.find_one({"_id": app_doc["event_id"]})
        if event_doc and (
            event_doc.get("status") in ("completed", "cancelled", "draft")
            or ensure_utc(event_doc["end_at"]) <= utcnow()
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Event has already ended or is closed.",
            )

    old_status = app_doc["status"]
    updated_app = await db.applications.find_one_and_update(
        {"_id": app_oid, "volunteer_id": volunteer["_id"], "status": {"$in": ["pending", "approved"]}},
        {"$set": {"status": "withdrawn", "reviewed_at": utcnow()}},
        return_document=ReturnDocument.AFTER,
    )
    if not updated_app:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Cannot withdraw application in its current state.")

    if was_approved:
        # Atomically decrement approved_count and remove volunteer from shifts for that event
        ev_doc = await db.events.find_one_and_update(
            {"_id": app_doc["event_id"], "approved_count": {"$gt": 0}},
            {"$inc": {"approved_count": -1}, "$set": {"updated_at": utcnow()}},
            return_document=ReturnDocument.AFTER,
        )
        if ev_doc and ev_doc.get("status") == "full" and ensure_utc(ev_doc.get("end_at")) > utcnow():
            await db.events.update_one(
                {"_id": ev_doc["_id"], "status": "full", "$expr": {"$lt": ["$approved_count", "$volunteers_needed"]}},
                {"$set": {"status": "open", "updated_at": utcnow()}},
            )
        await db.shifts.update_many(
            {"event_id": app_doc["event_id"]},
            {"$pull": {"assigned_volunteer_ids": volunteer["_id"]}},
        )

    await log_audit(
        db,
        actor_id=oid_str(volunteer["_id"]),
        actor_role="volunteer",
        action="application_withdrawn",
        resource_type="application",
        resource_id=app_id,
        details={"was_approved": was_approved},
        before_value={"status": old_status},
        after_value={"status": "withdrawn"},
        ip_address=get_client_ip(request),
    )
    return serialize_application(updated_app)


@router.get("/api/events/{event_id}/applications")
async def list_event_applications(
    event_id: str,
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

    apps = await db.applications.find({"event_id": ev_oid}).sort("created_at", -1).to_list(length=500)
    vol_ids = [a["volunteer_id"] for a in apps]
    vols = await db.users.find({"_id": {"$in": vol_ids}}).to_list(length=500)
    vol_map = {
        v["_id"]: {
            "id": oid_str(v["_id"]),
            "full_name": v.get("full_name", ""),
            "email": v.get("email", ""),
            "city": v.get("city", ""),
            "skills": v.get("skills", []),
            "background_check_status": v.get("background_check_status", "not_required"),
            "total_verified_hours": v.get("total_verified_hours", 0.0),
        }
        for v in vols
    }

    items = []
    for app in apps:
        item = serialize_application(app)
        item["volunteer"] = vol_map.get(app["volunteer_id"])
        items.append(item)
    return {"items": items, "total": len(items)}


@router.patch("/api/applications/{app_id}")
async def review_application(
    app_id: str,
    payload: ApplicationReview,
    request: Request,
    current_user: dict = Depends(require_roles("admin", "coordinator")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    app_oid = parse_oid(app_id)
    if not app_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    app_doc = await db.applications.find_one({"_id": app_oid})
    if not app_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")

    event_doc = await db.events.find_one({"_id": app_doc["event_id"]})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parent event not found.")
    assert_event_staff(current_user, event_doc)
    _assert_event_open_for_mutations(event_doc)

    now = utcnow()
    old_status = app_doc.get("status", "pending")
    old_note = app_doc.get("review_note", "")

    if payload.status == "approved":
        # 1. Atomically transition pending -> approved
        updated_app = await db.applications.find_one_and_update(
            {"_id": app_oid, "status": "pending"},
            {
                "$set": {
                    "status": "approved",
                    "review_note": payload.review_note.strip(),
                    "reviewed_by": current_user["_id"],
                    "reviewed_at": now,
                }
            },
            return_document=ReturnDocument.AFTER,
        )
        if not updated_app:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Application cannot be approved from status '{app_doc['status']}'.",
            )

        # 2. Atomically increment event approved_count only if capacity remains
        updated_event = await db.events.find_one_and_update(
            {
                "_id": event_doc["_id"],
                "status": "open",
                "$expr": {"$lt": ["$approved_count", "$volunteers_needed"]},
            },
            {"$inc": {"approved_count": 1}, "$set": {"updated_at": now}},
            return_document=ReturnDocument.AFTER,
        )
        if not updated_event:
            # Rollback atomic transition on concurrent fill
            await db.applications.update_one(
                {"_id": app_oid, "status": "approved"},
                {"$set": {"status": "pending", "reviewed_by": None, "reviewed_at": None}},
            )
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Event has reached maximum volunteer capacity.",
            )

        if updated_event["approved_count"] >= updated_event["volunteers_needed"]:
            await db.events.update_one(
                {"_id": event_doc["_id"], "status": "open", "$expr": {"$gte": ["$approved_count", "$volunteers_needed"]}},
                {"$set": {"status": "full", "updated_at": now}},
            )

    else:
        # Rejecting application
        was_approved = app_doc["status"] == "approved"
        updated_app = await db.applications.find_one_and_update(
            {"_id": app_oid, "status": {"$in": ["pending", "approved"]}},
            {
                "$set": {
                    "status": "rejected",
                    "review_note": payload.review_note.strip(),
                    "reviewed_by": current_user["_id"],
                    "reviewed_at": now,
                }
            },
            return_document=ReturnDocument.AFTER,
        )
        if not updated_app:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Application already finalized.")

        if was_approved:
            ev_after = await db.events.find_one_and_update(
                {"_id": event_doc["_id"], "approved_count": {"$gt": 0}},
                {"$inc": {"approved_count": -1}, "$set": {"updated_at": now}},
                return_document=ReturnDocument.AFTER,
            )
            if ev_after and ev_after.get("status") == "full" and ensure_utc(ev_after.get("end_at")) > now:
                await db.events.update_one(
                    {"_id": ev_after["_id"], "status": "full", "$expr": {"$lt": ["$approved_count", "$volunteers_needed"]}},
                    {"$set": {"status": "open", "updated_at": now}},
                )
            await db.shifts.update_many(
                {"event_id": event_doc["_id"]},
                {"$pull": {"assigned_volunteer_ids": app_doc["volunteer_id"]}},
            )

    vol = await db.users.find_one({"_id": app_doc["volunteer_id"]})
    if vol:
        title = f"Application {payload.status.title()}: {event_doc['title']}"
        body = payload.review_note or (
            "Your application was approved! You can now sign up for shifts on the event page."
            if payload.status == "approved"
            else "Your application for this event was not approved."
        )
        await create_notification(
            db,
            vol["_id"],
            notif_type="application_status",
            title=title,
            body=body,
            link=f"/events/{oid_str(event_doc['_id'])}",
        )
        if vol.get("email"):
            await dispatch_email(db, recipient=vol["email"], subject=title, body=body)

    await log_audit(
        db,
        actor_id=oid_str(current_user["_id"]),
        actor_role=current_user["role"],
        action=f"application_{payload.status}",
        resource_type="application",
        resource_id=app_id,
        details={"event_id": oid_str(event_doc["_id"]), "volunteer_id": oid_str(app_doc["volunteer_id"])},
        before_value={"status": old_status, "review_note": old_note},
        after_value={"status": updated_app.get("status"), "review_note": updated_app.get("review_note", "")},
        ip_address=get_client_ip(request),
    )
    return serialize_application(updated_app)
