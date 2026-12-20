from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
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
from app.models.schemas import (
    AttendanceApprovalRequest,
    GeofencePingRequest,
    ManualAttendanceRequest,
    StaffAttendanceActionRequest,
    oid_str,
    parse_oid,
    serialize_attendance,
)
from app.services.attendance_service import (
    assert_no_overlapping_attendance,
    calculate_capped_hours,
    normalize_attendance_method,
    recompute_volunteer_verified_totals,
)
from app.services.audit_service import log_audit
from app.services.badge_service import evaluate_volunteer_badges
from app.services.geo_service import extract_lat_lng, haversine_km
from app.services.notification_service import create_notification
from app.services.rate_limit_service import get_client_ip
from app.services.time_service import ensure_utc, ist_day_bounds_utc, utcnow

router = APIRouter(prefix="/api/attendance", tags=["attendance"])


async def _enrich_attendance_items(db: AsyncIOMotorDatabase, docs: list[dict]) -> list[dict]:
    ev_ids = list({d["event_id"] for d in docs if d.get("event_id")})
    vol_ids = list({d["volunteer_id"] for d in docs if d.get("volunteer_id")})
    events = await db.events.find({"_id": {"$in": ev_ids}}).to_list(length=500)
    vols = await db.users.find({"_id": {"$in": vol_ids}}).to_list(length=500)
    ev_map = {
        e["_id"]: {
            "id": oid_str(e["_id"]),
            "title": e.get("title", ""),
            "city": e.get("city", ""),
            "status": e.get("status", "open"),
            "start_at": e.get("start_at"),
            "end_at": e.get("end_at"),
        }
        for e in events
    }
    vol_map = {
        v["_id"]: {
            "id": oid_str(v["_id"]),
            "full_name": v.get("full_name", ""),
            "email": v.get("email", ""),
        }
        for v in vols
    }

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
    volunteer_oid,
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
    event_id: str | None = Query(default=None),
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    query: dict = {"volunteer_id": current_user["_id"]}
    if event_id:
        ev_oid = parse_oid(event_id)
        if not ev_oid:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
        query["event_id"] = ev_oid
    docs = await db.attendance.find(query).sort("check_in_at", -1).to_list(length=300)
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

    if event_doc.get("status") in ("cancelled", "draft"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot log manual attendance for a cancelled or draft event.",
        )

    check_in = ensure_utc(payload.check_in_at)
    check_out = ensure_utc(payload.check_out_at)
    if check_out <= check_in:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="check_out_at must be after check_in_at.")

    ev_start = ensure_utc(event_doc.get("start_at"))
    ev_end = ensure_utc(event_doc.get("end_at"))
    if ev_start is not None and ev_end is not None:
        if check_out <= ev_start or check_in >= ev_end:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Attendance interval does not overlap the scheduled event window.",
            )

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

    eff_in = max(check_in, ev_start) if ev_start is not None else check_in
    eff_out = min(check_out, ev_end) if ev_end is not None else check_out
    await assert_no_overlapping_attendance(db, target_vol_oid, eff_in, eff_out)

    hours = calculate_capped_hours(check_in, check_out, ev_start, ev_end)
    shift_oid = parse_oid(payload.shift_id) if payload.shift_id else None
    is_staff_auto_approved = current_user["role"] in ("admin", "coordinator") and bool(payload.auto_approve)
    now = utcnow()
    approval_status = "approved" if is_staff_auto_approved else "pending"
    doc = {
        "event_id": ev_oid,
        "shift_id": shift_oid,
        "volunteer_id": target_vol_oid,
        "check_in_at": eff_in,
        "check_out_at": eff_out,
        "duration_hours": hours,
        "method": normalize_attendance_method("manual"),
        "checked_in_by": current_user["_id"],
        "approval_status": approval_status,
        "approved_by": current_user["_id"] if is_staff_auto_approved else None,
        "approved_at": now if is_staff_auto_approved else None,
        "notes": payload.notes.strip() or "Manual hours submission",
        "created_at": now,
        "updated_at": now,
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
        after_value={
            "event_id": payload.event_id,
            "volunteer_id": oid_str(target_vol_oid),
            "check_in_at": eff_in.isoformat(),
            "check_out_at": eff_out.isoformat(),
            "duration_hours": hours,
            "approval_status": approval_status,
            "method": doc["method"],
        },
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

    now = utcnow()
    ev_start = ensure_utc(event_doc["start_at"])
    ev_end = ensure_utc(event_doc["end_at"])

    if event_doc.get("status") in ("completed", "cancelled", "draft"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Event has ended; live attendance is closed.",
        )

    if payload.action == "checkout":
        if now > ev_end + timedelta(minutes=15) or now < ev_start - timedelta(minutes=30):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Event has ended; live attendance is closed.",
            )
    else:
        if now > ev_end:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Event has ended; live attendance is closed.",
            )
        if now < ev_start - timedelta(minutes=30):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Live attendance opens 30 minutes before the event starts.",
            )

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
        await assert_no_overlapping_attendance(db, vol_oid, now, None)
        doc = {
            "event_id": ev_oid,
            "shift_id": shift_oid,
            "volunteer_id": vol_oid,
            "check_in_at": now,
            "check_out_at": None,
            "duration_hours": 0.0,
            "method": normalize_attendance_method("staff_roll_call"),
            "checked_in_by": staff["_id"],
            "approval_status": "pending",
            "approved_by": None,
            "notes": payload.notes.strip() or "Checked in by coordinator",
            "created_at": now,
            "updated_at": now,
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
            after_value={
                "check_in_at": now.isoformat(),
                "method": doc["method"],
                "approval_status": "pending",
            },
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
        check_in_at = ensure_utc(open_att["check_in_at"])
        hours = calculate_capped_hours(check_in_at, now, ev_start, ev_end)
        eff_in = max(check_in_at, ev_start)
        eff_out = min(now, ev_end)
        if eff_out > eff_in and hours == 0.0:
            hours = 0.05
        approval_status = "approved" if payload.auto_approve else open_att.get("approval_status", "pending")
        updates = {
            "check_out_at": now,
            "duration_hours": hours,
            "checked_out_by": staff["_id"],
            "checkout_method": normalize_attendance_method("staff_roll_call"),
            "approval_status": approval_status,
            "updated_at": now,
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
            before_value={
                "check_out_at": None,
                "duration_hours": float(open_att.get("duration_hours", 0.0)),
                "approval_status": open_att.get("approval_status", "pending"),
            },
            after_value={
                "check_out_at": now.isoformat(),
                "duration_hours": hours,
                "approval_status": approval_status,
            },
            ip_address=ip,
        )
        response.status_code = status.HTTP_200_OK
        return {
            "action": "checkout",
            "attendance": serialize_attendance(updated_att),
            "message": f"Checked out {vol_doc.get('full_name') or vol_doc['email']} ({hours} hrs).",
        }

    # action == "present": log completed roll-call attendance anchored inside [event.start_at, min(now, event.end_at)]
    if open_att:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Volunteer has an active check-in. Check them out instead.",
        )
    anchor_end = min(now, ev_end)
    if anchor_end <= ev_start:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot mark completed attendance before the event starts.",
        )

    if payload.hours is not None:
        anchor_start = max(ev_start, anchor_end - timedelta(hours=float(payload.hours)))
    else:
        anchor_start = ev_start

    await assert_no_overlapping_attendance(db, vol_oid, anchor_start, anchor_end)
    hours = calculate_capped_hours(anchor_start, anchor_end, ev_start, ev_end)

    approval_status = "approved" if payload.auto_approve else "pending"
    doc = {
        "event_id": ev_oid,
        "shift_id": shift_oid,
        "volunteer_id": vol_oid,
        "check_in_at": anchor_start,
        "check_out_at": anchor_end,
        "duration_hours": hours,
        "method": normalize_attendance_method("staff_roll_call"),
        "checked_in_by": staff["_id"],
        "checked_out_by": staff["_id"],
        "approval_status": approval_status,
        "approved_by": staff["_id"] if payload.auto_approve else None,
        "approved_at": now if payload.auto_approve else None,
        "notes": payload.notes.strip() or "Marked present by coordinator",
        "created_at": now,
        "updated_at": now,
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
        after_value={
            "check_in_at": anchor_start.isoformat(),
            "check_out_at": anchor_end.isoformat(),
            "duration_hours": hours,
            "approval_status": approval_status,
            "method": doc["method"],
        },
        ip_address=ip,
    )
    response.status_code = status.HTTP_201_CREATED
    return {
        "action": "present",
        "attendance": serialize_attendance(doc),
        "message": f"Marked {vol_doc.get('full_name') or vol_doc['email']} present ({hours} hrs).",
    }


@router.post("/geofence-ping")
async def geofence_ping(
    payload: GeofencePingRequest,
    request: Request,
    volunteer: dict = Depends(require_approved_volunteer),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(payload.event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")

    approved_app = await db.applications.find_one(
        {"event_id": ev_oid, "volunteer_id": volunteer["_id"], "status": "approved"}
    )
    if not approved_app:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="An approved application for this event is required for geofence attendance.",
        )

    now = utcnow()
    ev_start = ensure_utc(event_doc["start_at"])
    ev_end = ensure_utc(event_doc["end_at"])
    if event_doc.get("status") not in ("open", "full") or not (ev_start - timedelta(minutes=15) <= now <= ev_end):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Geofence check-in is only active from 15 minutes before start until event end.",
        )

    if payload.accuracy_m > 150:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"GPS accuracy is too low ({int(payload.accuracy_m)}m > 150m). Move outdoors or scan QR.",
        )

    ev_coords = extract_lat_lng(event_doc.get("location"))
    if not ev_coords:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Event venue coordinates are not configured.",
        )

    dist_m = haversine_km(payload.lat, payload.lng, ev_coords[0], ev_coords[1]) * 1000.0
    radius_m = int(event_doc.get("geofence_radius_m", 100))
    ip = get_client_ip(request)

    open_att = await db.attendance.find_one(
        {"event_id": ev_oid, "volunteer_id": volunteer["_id"], "check_out_at": None},
        sort=[("check_in_at", -1)],
    )

    if not open_att:
        if dist_m <= radius_m:
            await assert_no_overlapping_attendance(db, volunteer["_id"], now, None)
            att_doc = {
                "event_id": ev_oid,
                "shift_id": None,
                "volunteer_id": volunteer["_id"],
                "check_in_at": now,
                "check_out_at": None,
                "duration_hours": 0.0,
                "method": normalize_attendance_method("geofence"),
                "checked_in_by": volunteer["_id"],
                "approval_status": "pending",
                "approved_by": None,
                "notes": f"Geofence auto check-in ({int(dist_m)}m, ±{int(payload.accuracy_m)}m)",
                "created_at": now,
                "updated_at": now,
            }
            res = await db.attendance.insert_one(att_doc)
            att_doc["_id"] = res.inserted_id
            await log_audit(
                db,
                actor_id=oid_str(volunteer["_id"]),
                actor_role="volunteer",
                action="geofence_checkin",
                resource_type="attendance",
                resource_id=oid_str(att_doc["_id"]),
                details={"event_id": payload.event_id, "distance_m": int(dist_m), "radius_m": radius_m},
                after_value={"check_in_at": now.isoformat(), "method": "geofence", "approval_status": "pending"},
                ip_address=ip,
            )
            return {
                "action": "checkin",
                "distance_m": int(dist_m),
                "radius_m": radius_m,
                "geofence_radius_m": radius_m,
                "attendance": serialize_attendance(att_doc),
                "message": f"Checked in automatically inside venue geofence ({int(dist_m)}m).",
            }
        return {
            "action": "outside",
            "distance_m": int(dist_m),
            "radius_m": radius_m,
            "geofence_radius_m": radius_m,
            "message": f"Outside venue geofence ({int(dist_m)}m away; allowed {radius_m}m).",
        }

    check_in_at = ensure_utc(open_att["check_in_at"])
    elapsed_sec = (now - check_in_at).total_seconds()
    if dist_m > radius_m and elapsed_sec >= 60:
        hours = calculate_capped_hours(check_in_at, now, ev_start, ev_end)
        updated_att = await db.attendance.find_one_and_update(
            {"_id": open_att["_id"], "check_out_at": None},
            {
                "$set": {
                    "check_out_at": now,
                    "duration_hours": hours,
                    "checkout_method": normalize_attendance_method("geofence"),
                    "checked_out_by": volunteer["_id"],
                    "updated_at": now,
                }
            },
            return_document=ReturnDocument.AFTER,
        )
        if updated_att:
            await log_audit(
                db,
                actor_id=oid_str(volunteer["_id"]),
                actor_role="volunteer",
                action="geofence_checkout",
                resource_type="attendance",
                resource_id=oid_str(updated_att["_id"]),
                details={"event_id": payload.event_id, "distance_m": int(dist_m), "hours": hours},
                before_value={"check_out_at": None, "duration_hours": 0.0},
                after_value={"check_out_at": now.isoformat(), "duration_hours": hours, "checkout_method": "geofence"},
                ip_address=ip,
            )
            return {
                "action": "checkout",
                "distance_m": int(dist_m),
                "radius_m": radius_m,
                "geofence_radius_m": radius_m,
                "attendance": serialize_attendance(updated_att),
                "message": f"Checked out after leaving venue geofence ({hours} hrs logged for approval).",
            }

    return {
        "action": "inside",
        "distance_m": int(dist_m),
        "radius_m": radius_m,
        "geofence_radius_m": radius_m,
        "attendance": serialize_attendance(open_att),
        "message": f"Active session inside geofence ({int(dist_m)}m).",
    }


@router.get("")
async def list_attendance(
    event_id: str | None = Query(default=None),
    approval_status: str | None = Query(default=None),
    today_only: bool = False,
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

    if today_only:
        ist_start, ist_end = ist_day_bounds_utc()
        today_evs = await db.events.find(
            {"start_at": {"$lt": ist_end}, "end_at": {"$gte": ist_start}},
            {"_id": 1},
        ).to_list(length=500)
        today_ev_ids = [e["_id"] for e in today_evs]
        or_clause: list[dict] = [{"check_in_at": {"$gte": ist_start, "$lt": ist_end}}]
        if today_ev_ids:
            or_clause.append({"event_id": {"$in": today_ev_ids}})
        query["$or"] = or_clause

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

    clean_notes = (payload.notes or "").strip()
    if att_doc.get("approval_status") == "incomplete" and payload.approval_status in ("approved", "adjusted") and len(clean_notes) < 3:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An audit note of at least 3 characters is required when reviewing an incomplete attendance record.",
        )

    if payload.approval_status == "adjusted" and payload.adjusted_hours is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="adjusted_hours is required when adjusting.")

    new_hours = float(payload.adjusted_hours) if payload.adjusted_hours is not None else float(att_doc.get("duration_hours", 0.0))
    ev_start = ensure_utc(event_doc.get("start_at"))
    ev_end = ensure_utc(event_doc.get("end_at"))
    ev_max_hours = round((ev_end - ev_start).total_seconds() / 3600.0, 2) if (ev_start and ev_end and ev_end > ev_start) else None
    exceeds_event_duration = bool(ev_max_hours is not None and new_hours > ev_max_hours)

    now = utcnow()
    before_snapshot = {
        "approval_status": att_doc.get("approval_status", "pending"),
        "duration_hours": float(att_doc.get("duration_hours", 0.0)),
        "notes": att_doc.get("notes", ""),
    }
    updates = {
        "approval_status": payload.approval_status,
        "duration_hours": new_hours,
        "approved_by": staff["_id"],
        "approved_at": now,
        "updated_at": now,
    }
    if clean_notes:
        updates["notes"] = clean_notes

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
        details={
            "hours": new_hours,
            "volunteer_id": oid_str(att_doc["volunteer_id"]),
            "exceeds_event_duration": exceeds_event_duration,
        },
        before_value=before_snapshot,
        after_value={
            "approval_status": payload.approval_status,
            "duration_hours": new_hours,
            "notes": updated.get("notes", ""),
        },
        ip_address=get_client_ip(request),
    )
    out = serialize_attendance(updated)
    out["new_badges"] = new_badges
    if exceeds_event_duration:
        out["warning"] = f"Adjusted hours ({new_hours}h) exceed scheduled event duration ({ev_max_hours}h) via NGO staff override."
    return out
