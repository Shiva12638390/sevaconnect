from datetime import timedelta, timezone
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument

from app.dependencies import (
    assert_event_staff,
    get_coordinator_event_ids,
    get_current_user,
    get_db,
    require_roles,
)
from app.models.schemas import (
    AttendanceApprovalRequest,
    ManualAttendanceRequest,
    StaffAttendanceActionRequest,
    oid_str,
    parse_oid,
    serialize_attendance,
)
from app.services.audit_service import log_audit
from app.services.badge_service import evaluate_volunteer_badges
from app.services.notification_service import create_notification
from app.services.rate_limit_service import get_client_ip
from app.services.security import utcnow

router = APIRouter(prefix="/api/attendance", tags=["attendance"])


def _ensure_aware(dt):
    return dt.replace(tzinfo=timezone.utc) if dt and dt.tzinfo is None else dt


async def recompute_volunteer_verified_totals(db: AsyncIOMotorDatabase, volunteer_oid: ObjectId) -> tuple[float, int]:
    approved_docs = await db.attendance.find(
        {"volunteer_id": volunteer_oid, "approval_status": {"$in": ["approved", "adjusted"]}}
    ).to_list(length=2000)
    total_hours = round(sum(float(d.get("duration_hours", 0.0)) for d in approved_docs), 2)
    distinct_events = len({d["event_id"] for d in approved_docs if d.get("event_id")})
    await db.users.update_one(
        {"_id": volunteer_oid},
        {"$set": {"total_verified_hours": total_hours, "events_completed": distinct_events, "updated_at": utcnow()}},
    )
    return total_hours, distinct_events


async def _enrich_attendance_items(db: AsyncIOMotorDatabase, docs: list[dict]) -> list[dict]:
    ev_ids = list({d["event_id"] for d in docs if d.get("event_id")})
    vol_ids = list({d["volunteer_id"] for d in docs if d.get("volunteer_id")})
    events = await db.events.find({"_id": {"$in": ev_ids}}).to_list(length=500)
    vols = await db.users.find({"_id": {"$in": vol_ids}}).to_list(length=500)
    ev_map = {e["_id"]: {"id": oid_str(e["_id"]), "title": e.get("title", ""), "city": e.get("city", "")} for e in events}
    vol_map = {v["_id"]: {"id": oid_str(v["_id"]), "full_name": v.get("full_name", ""), "email": v.get("email", "")} for v in vols}

    items = []
    for d in docs:
        item = serialize_attendance(d)
        item["event"] = ev_map.get(d.get("event_id"))
        item["volunteer"] = vol_map.get(d.get("volunteer_id"))
        items.append(item)
    return items


async def _finalize_approved_attendance(
    db: AsyncIOMotorDatabase,
    *,
    volunteer_oid: ObjectId,
    event_title: str,
    hours: float,
    approval_status: str,
) -> list:
    total_hours, _ = await recompute_volunteer_verified_totals(db, volunteer_oid)
    new_badges = []
    if approval_status in ("approved", "adjusted"):
        new_badges = await evaluate_volunteer_badges(db, volunteer_oid)
    await create_notification(
        db,
        volunteer_oid,
        notif_type="attendance_status",
        title=f"Attendance {approval_status.title()}: {event_title}",
        body=f"{hours} hour(s) marked as {approval_status}. Verified total: {total_hours} hrs.",
        link="/my-qr",
    )
    return new_badges


@router.get("/me")
async def get_my_attendance(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    docs = await db.attendance.find({"volunteer_id": current_user["_id"]}).sort("check_in_at", -1).to_list(length=300)
    items = await _enrich_attendance_items(db, docs)
    return {
        "items": items,
        "total": len(items),
        "total_verified_hours": float(current_user.get("total_verified_hours", 0.0)),
    }


@router.post("/manual", status_code=status.HTTP_201_CREATED)
async def create_manual_attendance(
    payload: ManualAttendanceRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(payload.event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")

    check_in = _ensure_aware(payload.check_in_at)
    check_out = _ensure_aware(payload.check_out_at)
    if check_out <= check_in:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="check_out_at must be after check_in_at.")

    if current_user["role"] == "volunteer":
        if current_user.get("status") != "approved":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Approved volunteer account required.")
        target_vol_oid = current_user["_id"]
        app_doc = await db.applications.find_one(
            {"event_id": ev_oid, "volunteer_id": target_vol_oid, "status": "approved"}
        )
        if not app_doc:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You need an approved application for this event before submitting attendance.",
            )
    else:
        assert_event_staff(current_user, event_doc)
        if not payload.volunteer_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="volunteer_id is required.")
        target_vol_oid = parse_oid(payload.volunteer_id)
        if not target_vol_oid:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Volunteer not found.")
        vol_doc = await db.users.find_one({"_id": target_vol_oid})
        if not vol_doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Volunteer not found.")
        if vol_doc.get("status") == "suspended":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Volunteer account is suspended.")

    hours = round((check_out - check_in).total_seconds() / 3600.0, 2)
    shift_oid = parse_oid(payload.shift_id) if payload.shift_id else None
    is_staff_auto_approved = current_user["role"] in ("admin", "coordinator") and bool(payload.auto_approve)
    now = utcnow()
    doc = {
        "event_id": ev_oid,
        "shift_id": shift_oid,
        "volunteer_id": target_vol_oid,
        "check_in_at": check_in,
        "check_out_at": check_out,
        "duration_hours": hours,
        "method": "manual",
        "checked_in_by": current_user["_id"],
        "approval_status": "approved" if is_staff_auto_approved else "pending",
        "approved_by": current_user["_id"] if is_staff_auto_approved else None,
        "approved_at": now if is_staff_auto_approved else None,
        "notes": payload.notes.strip() or "Manual hours submission",
        "created_at": now,
    }
    res = await db.attendance.insert_one(doc)
    doc["_id"] = res.inserted_id
    if is_staff_auto_approved:
        await _finalize_approved_attendance(
            db,
            volunteer_oid=target_vol_oid,
            event_title=event_doc["title"],
            hours=hours,
            approval_status="approved",
        )
    await log_audit(
        db,
        actor_id=oid_str(current_user["_id"]),
        actor_role=current_user["role"],
        action="manual_attendance_submitted",
        resource_type="attendance",
        resource_id=oid_str(doc["_id"]),
        details={"event_id": payload.event_id, "hours": hours, "auto_approved": is_staff_auto_approved},
        ip_address=get_client_ip(request),
    )
    return serialize_attendance(doc)


@router.post("/staff-mark")
async def staff_mark_attendance(
    payload: StaffAttendanceActionRequest,
    request: Request,
    response: Response,
    staff: dict = Depends(require_roles("admin", "coordinator")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(payload.event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    assert_event_staff(staff, event_doc)

    vol_oid = parse_oid(payload.volunteer_id)
    if not vol_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Volunteer not found.")
    vol_doc = await db.users.find_one({"_id": vol_oid})
    if not vol_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Volunteer not found.")
    if vol_doc.get("status") == "suspended":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Volunteer account is suspended.")

    shift_oid = parse_oid(payload.shift_id) if payload.shift_id else None
    if payload.shift_id and not shift_oid:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid shift_id.")

    now = utcnow()
    ip = get_client_ip(request)
    open_att = await db.attendance.find_one(
        {"event_id": ev_oid, "volunteer_id": vol_oid, "check_out_at": None},
        sort=[("check_in_at", -1)],
    )

    if payload.action == "checkin":
        if open_att:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Volunteer already has an active check-in for this event.",
            )
        doc = {
            "event_id": ev_oid,
            "shift_id": shift_oid,
            "volunteer_id": vol_oid,
            "check_in_at": now,
            "check_out_at": None,
            "duration_hours": 0.0,
            "method": "staff_roll_call",
            "checked_in_by": staff["_id"],
            "approval_status": "pending",
            "approved_by": None,
            "notes": payload.notes.strip() or "Checked in by coordinator",
            "created_at": now,
        }
        res = await db.attendance.insert_one(doc)
        doc["_id"] = res.inserted_id
        await log_audit(
            db,
            actor_id=oid_str(staff["_id"]),
            actor_role=staff["role"],
            action="staff_attendance_checkin",
            resource_type="attendance",
            resource_id=oid_str(doc["_id"]),
            details={"event_id": payload.event_id, "volunteer_id": payload.volunteer_id},
            ip_address=ip,
        )
        response.status_code = status.HTTP_201_CREATED
        return {
            "action": "checkin",
            "attendance": serialize_attendance(doc),
            "message": f"Checked in {vol_doc.get('full_name') or vol_doc['email']}.",
        }

    if payload.action == "checkout":
        if not open_att:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No active check-in found for this volunteer.",
            )
        check_in_at = _ensure_aware(open_att["check_in_at"])
        elapsed_hours = round((now - check_in_at).total_seconds() / 3600.0, 2)
        hours = min(48.0, max(0.05, elapsed_hours))
        approval_status = "approved" if payload.auto_approve else open_att.get("approval_status", "pending")
        updates = {
            "check_out_at": now,
            "duration_hours": hours,
            "checked_out_by": staff["_id"],
            "approval_status": approval_status,
        }
        if payload.auto_approve:
            updates["approved_by"] = staff["_id"]
            updates["approved_at"] = now
        if payload.notes:
            updates["notes"] = payload.notes.strip()

        updated_att = await db.attendance.find_one_and_update(
            {"_id": open_att["_id"], "check_out_at": None},
            {"$set": updates},
            return_document=ReturnDocument.AFTER,
        )
        if not updated_att:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Volunteer was already checked out.")

        if payload.auto_approve:
            await _finalize_approved_attendance(
                db,
                volunteer_oid=vol_oid,
                event_title=event_doc["title"],
                hours=hours,
                approval_status="approved",
            )
        await log_audit(
            db,
            actor_id=oid_str(staff["_id"]),
            actor_role=staff["role"],
            action="staff_attendance_checkout",
            resource_type="attendance",
            resource_id=oid_str(updated_att["_id"]),
            details={"event_id": payload.event_id, "volunteer_id": payload.volunteer_id, "hours": hours},
            ip_address=ip,
        )
        response.status_code = status.HTTP_200_OK
        return {
            "action": "checkout",
            "attendance": serialize_attendance(updated_att),
            "message": f"Checked out {vol_doc.get('full_name') or vol_doc['email']} ({hours} hrs).",
        }

    # action == "present": log completed roll-call attendance directly
    if open_att:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Volunteer has an active check-in. Check them out instead.",
        )
    if payload.hours is not None:
        hours = round(float(payload.hours), 2)
    else:
        ev_start = _ensure_aware(event_doc.get("start_at"))
        ev_end = _ensure_aware(event_doc.get("end_at"))
        if ev_start and ev_end and ev_end > ev_start:
            raw_h = round((ev_end - ev_start).total_seconds() / 3600.0, 2)
            hours = min(48.0, max(0.5, raw_h))
        else:
            hours = 2.0

    check_in_at = now - timedelta(hours=hours)
    approval_status = "approved" if payload.auto_approve else "pending"
    doc = {
        "event_id": ev_oid,
        "shift_id": shift_oid,
        "volunteer_id": vol_oid,
        "check_in_at": check_in_at,
        "check_out_at": now,
        "duration_hours": hours,
        "method": "staff_roll_call",
        "checked_in_by": staff["_id"],
        "checked_out_by": staff["_id"],
        "approval_status": approval_status,
        "approved_by": staff["_id"] if payload.auto_approve else None,
        "approved_at": now if payload.auto_approve else None,
        "notes": payload.notes.strip() or "Marked present by coordinator",
        "created_at": now,
    }
    res = await db.attendance.insert_one(doc)
    doc["_id"] = res.inserted_id
    if payload.auto_approve:
        await _finalize_approved_attendance(
            db,
            volunteer_oid=vol_oid,
            event_title=event_doc["title"],
            hours=hours,
            approval_status="approved",
        )
    await log_audit(
        db,
        actor_id=oid_str(staff["_id"]),
        actor_role=staff["role"],
        action="staff_attendance_present",
        resource_type="attendance",
        resource_id=oid_str(doc["_id"]),
        details={"event_id": payload.event_id, "volunteer_id": payload.volunteer_id, "hours": hours},
        ip_address=ip,
    )
    response.status_code = status.HTTP_201_CREATED
    return {
        "action": "present",
        "attendance": serialize_attendance(doc),
        "message": f"Marked {vol_doc.get('full_name') or vol_doc['email']} present ({hours} hrs).",
    }


@router.get("")
async def list_attendance(
    event_id: str | None = Query(default=None),
    approval_status: str | None = Query(default=None),
    staff: dict = Depends(require_roles("admin", "coordinator")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    query: dict = {}
    if staff["role"] == "coordinator":
        assigned_ids = await get_coordinator_event_ids(db, staff["_id"])
        if event_id:
            ev_oid = parse_oid(event_id)
            if not ev_oid or ev_oid not in assigned_ids:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Event not assigned to you.")
            query["event_id"] = ev_oid
        else:
            query["event_id"] = {"$in": assigned_ids}
    elif event_id:
        ev_oid = parse_oid(event_id)
        if not ev_oid:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
        query["event_id"] = ev_oid

    if approval_status:
        query["approval_status"] = approval_status

    docs = await db.attendance.find(query).sort("check_in_at", -1).to_list(length=500)
    items = await _enrich_attendance_items(db, docs)
    return {"items": items, "total": len(items)}


@router.patch("/{att_id}/approve")
async def approve_attendance(
    att_id: str,
    payload: AttendanceApprovalRequest,
    request: Request,
    staff: dict = Depends(require_roles("admin", "coordinator")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    att_oid = parse_oid(att_id)
    if not att_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attendance record not found.")

    att_doc = await db.attendance.find_one({"_id": att_oid})
    if not att_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attendance record not found.")

    event_doc = await db.events.find_one({"_id": att_doc["event_id"]})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parent event not found.")
    assert_event_staff(staff, event_doc)

    if payload.approval_status == "adjusted" and payload.adjusted_hours is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="adjusted_hours is required when adjusting.")

    new_hours = float(payload.adjusted_hours) if payload.adjusted_hours is not None else float(att_doc.get("duration_hours", 0.0))
    now = utcnow()
    updates = {
        "approval_status": payload.approval_status,
        "duration_hours": new_hours,
        "approved_by": staff["_id"],
        "approved_at": now,
    }
    if payload.notes:
        updates["notes"] = payload.notes.strip()

    updated = await db.attendance.find_one_and_update(
        {"_id": att_oid},
        {"$set": updates},
        return_document=ReturnDocument.AFTER,
    )

    new_badges = await _finalize_approved_attendance(
        db,
        volunteer_oid=att_doc["volunteer_id"],
        event_title=event_doc["title"],
        hours=new_hours,
        approval_status=payload.approval_status,
    )
    await log_audit(
        db,
        actor_id=oid_str(staff["_id"]),
        actor_role=staff["role"],
        action=f"attendance_{payload.approval_status}",
        resource_type="attendance",
        resource_id=att_id,
        details={"hours": new_hours, "volunteer_id": oid_str(att_doc["volunteer_id"])},
        ip_address=get_client_ip(request),
    )
    out = serialize_attendance(updated)
    out["new_badges"] = new_badges
    return out
