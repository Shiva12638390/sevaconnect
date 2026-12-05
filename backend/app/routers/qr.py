from datetime import timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument

from app.dependencies import (
    assert_event_staff,
    get_coordinator_event_ids,
    get_db,
    require_approved_volunteer,
    require_roles,
)
from app.models.schemas import (
    EventSelfCheckInRequest,
    VolunteerQrScanRequest,
    oid_str,
    parse_oid,
    serialize_attendance,
    serialize_qr_scan,
    serialize_user,
)
from app.services.audit_service import log_audit
from app.services.qr_service import (
    issue_event_qr_token,
    issue_volunteer_qr_token,
    record_qr_scan,
    render_qr_data_uri,
    verify_event_qr_token,
    verify_volunteer_qr_token,
)
from app.services.rate_limit_service import get_client_ip
from app.services.security import utcnow

router = APIRouter(prefix="/api/qr", tags=["qr"])


def _ensure_aware(dt):
    return dt.replace(tzinfo=timezone.utc) if dt and dt.tzinfo is None else dt


@router.get("/my-id-token")
async def get_my_id_qr(
    volunteer: dict = Depends(require_approved_volunteer),
):
    token, exp = issue_volunteer_qr_token(volunteer)
    return {
        "token": token,
        "qr_data_uri": render_qr_data_uri(token),
        "qr_version": int(volunteer.get("qr_version", 1)),
        "grace_until": volunteer.get("qr_grace_until"),
        "expires_at": exp,
        "volunteer": serialize_user(volunteer, include_private_doc_meta=False),
    }


@router.post("/my-id-token/rotate")
async def rotate_my_id_qr(
    request: Request,
    volunteer: dict = Depends(require_approved_volunteer),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    now = utcnow()
    # Manual rotation immediately invalidates old versions (clears grace window)
    updated = await db.users.find_one_and_update(
        {"_id": volunteer["_id"]},
        {
            "$inc": {"qr_version": 1},
            "$set": {"qr_grace_version": None, "qr_grace_until": None, "qr_rotated_at": now, "updated_at": now},
        },
        return_document=ReturnDocument.AFTER,
    )
    token, exp = issue_volunteer_qr_token(updated)
    await log_audit(
        db,
        actor_id=oid_str(volunteer["_id"]),
        actor_role="volunteer",
        action="volunteer_qr_rotated",
        resource_type="user",
        resource_id=oid_str(volunteer["_id"]),
        details={"new_version": updated["qr_version"]},
        ip_address=get_client_ip(request),
    )
    return {
        "token": token,
        "qr_data_uri": render_qr_data_uri(token),
        "qr_version": updated["qr_version"],
        "grace_until": None,
        "expires_at": exp,
        "volunteer": serialize_user(updated, include_private_doc_meta=False),
    }


@router.post("/users/{user_id}/revoke")
async def revoke_user_qr(
    user_id: str,
    request: Request,
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    target_oid = parse_oid(user_id)
    if not target_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    now = utcnow()
    updated = await db.users.find_one_and_update(
        {"_id": target_oid},
        {
            "$inc": {"qr_version": 1},
            "$set": {"qr_grace_version": None, "qr_grace_until": None, "qr_rotated_at": now, "updated_at": now},
        },
        return_document=ReturnDocument.AFTER,
    )
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    await log_audit(
        db,
        actor_id=oid_str(admin_user["_id"]),
        actor_role="admin",
        action="admin_revoked_qr",
        resource_type="user",
        resource_id=user_id,
        details={"new_version": updated["qr_version"]},
        ip_address=get_client_ip(request),
    )
    return {"message": "Volunteer QR immediately revoked.", "qr_version": updated["qr_version"]}


@router.get("/events/{event_id}/token")
async def get_event_qr(
    event_id: str,
    staff: dict = Depends(require_roles("admin", "coordinator")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    assert_event_staff(staff, event_doc)

    token, exp, valid_from, valid_until = issue_event_qr_token(event_doc)
    return {
        "event_id": event_id,
        "event_title": event_doc["title"],
        "token": token,
        "qr_data_uri": render_qr_data_uri(token),
        "qr_version": int(event_doc.get("qr_version", 1)),
        "valid_from": valid_from,
        "valid_until": valid_until,
        "expires_at": exp,
    }


@router.post("/events/{event_id}/rotate")
async def rotate_event_qr(
    event_id: str,
    request: Request,
    staff: dict = Depends(require_roles("admin", "coordinator")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    assert_event_staff(staff, event_doc)

    updated = await db.events.find_one_and_update(
        {"_id": ev_oid},
        {"$inc": {"qr_version": 1}, "$set": {"updated_at": utcnow()}},
        return_document=ReturnDocument.AFTER,
    )
    token, exp, valid_from, valid_until = issue_event_qr_token(updated)
    await log_audit(
        db,
        actor_id=oid_str(staff["_id"]),
        actor_role=staff["role"],
        action="event_qr_rotated",
        resource_type="event",
        resource_id=event_id,
        details={"new_version": updated["qr_version"]},
        ip_address=get_client_ip(request),
    )
    return {
        "event_id": event_id,
        "token": token,
        "qr_data_uri": render_qr_data_uri(token),
        "qr_version": updated["qr_version"],
        "valid_from": valid_from,
        "valid_until": valid_until,
        "expires_at": exp,
    }


@router.post("/scan-volunteer")
async def scan_volunteer_qr(
    payload: VolunteerQrScanRequest,
    request: Request,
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

    shift_oid = parse_oid(payload.shift_id) if payload.shift_id else None
    if payload.shift_id and not shift_oid:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid shift_id.")

    ip = get_client_ip(request)
    geo = {"lat": payload.lat, "lng": payload.lng} if payload.lat is not None and payload.lng is not None else None
    vol, claims, outcome, reason = await verify_volunteer_qr_token(db, payload.qr_token)
    if outcome != "success" or not vol:
        await record_qr_scan(
            db,
            scan_type="volunteer_checkin",
            jti=claims.get("jti") if claims else None,
            token_version=claims.get("ver") if claims else None,
            actor_user_id=staff["_id"],
            target_user_id=vol["_id"] if vol else None,
            event_id=ev_oid,
            outcome=outcome,
            reason=reason,
            geo=geo,
            ip_address=ip,
        )
        code = status.HTTP_403_FORBIDDEN if outcome == "revoked" else status.HTTP_400_BAD_REQUEST
        raise HTTPException(status_code=code, detail=reason)

    scan_time = _ensure_aware(payload.scanned_at_offline) if payload.scanned_at_offline else utcnow()

    # Check open attendance session for check-out vs check-in
    open_att = await db.attendance.find_one(
        {"event_id": ev_oid, "volunteer_id": vol["_id"], "check_out_at": None},
        sort=[("check_in_at", -1)],
    )

    if open_att and payload.action in ("auto", "checkout"):
        check_in_at = _ensure_aware(open_att["check_in_at"])
        # Prevent accidental rapid double-scan within 60 seconds unless offline timestamp is explicitly later
        if (scan_time - check_in_at).total_seconds() < 60:
            await record_qr_scan(
                db,
                scan_type="volunteer_checkout",
                jti=claims.get("jti"),
                token_version=claims.get("ver"),
                actor_user_id=staff["_id"],
                target_user_id=vol["_id"],
                event_id=ev_oid,
                outcome="duplicate",
                reason="Duplicate scan within 60-second cooldown.",
                geo=geo,
                ip_address=ip,
            )
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Volunteer was just scanned in (<60s ago). Wait before checking out.",
            )

        hours = max(0.05, round((scan_time - check_in_at).total_seconds() / 3600.0, 2))
        updated_att = await db.attendance.find_one_and_update(
            {"_id": open_att["_id"], "check_out_at": None},
            {"$set": {"check_out_at": scan_time, "duration_hours": hours, "checked_out_by": staff["_id"]}},
            return_document=ReturnDocument.AFTER,
        )
        await record_qr_scan(
            db,
            scan_type="volunteer_checkout",
            jti=claims.get("jti"),
            token_version=claims.get("ver"),
            actor_user_id=staff["_id"],
            target_user_id=vol["_id"],
            event_id=ev_oid,
            outcome="success",
            reason=f"Checked out ({hours} hrs).",
            geo=geo,
            ip_address=ip,
        )
        return {
            "action": "checkout",
            "volunteer": serialize_user(vol, include_private_doc_meta=False),
            "attendance": serialize_attendance(updated_att),
            "message": f"Checked out {vol['full_name']} ({hours} hrs logged for approval).",
        }

    if not open_att and payload.action == "checkout":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No active check-in found for this volunteer.")

    if open_att and payload.action == "checkin":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Volunteer is already checked in for this event.")

    att_doc = {
        "event_id": ev_oid,
        "shift_id": shift_oid,
        "volunteer_id": vol["_id"],
        "check_in_at": scan_time,
        "check_out_at": None,
        "duration_hours": 0.0,
        "method": "admin_qr",
        "checked_in_by": staff["_id"],
        "approval_status": "pending",
        "approved_by": None,
        "notes": "QR scan check-in",
        "created_at": utcnow(),
    }
    res = await db.attendance.insert_one(att_doc)
    att_doc["_id"] = res.inserted_id
    await record_qr_scan(
        db,
        scan_type="volunteer_checkin",
        jti=claims.get("jti"),
        token_version=claims.get("ver"),
        actor_user_id=staff["_id"],
        target_user_id=vol["_id"],
        event_id=ev_oid,
        outcome="success",
        reason="Checked in via Volunteer QR.",
        geo=geo,
        ip_address=ip,
    )
    return {
        "action": "checkin",
        "volunteer": serialize_user(vol, include_private_doc_meta=False),
        "attendance": serialize_attendance(att_doc),
        "message": f"Checked in {vol['full_name']}.",
    }


@router.post("/self-checkin")
async def volunteer_self_checkin(
    payload: EventSelfCheckInRequest,
    request: Request,
    volunteer: dict = Depends(require_approved_volunteer),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ip = get_client_ip(request)
    geo = {"lat": payload.lat, "lng": payload.lng} if payload.lat is not None and payload.lng is not None else None
    event_doc, claims, outcome, reason = await verify_event_qr_token(
        db,
        payload.qr_token,
        volunteer,
        lat=payload.lat,
        lng=payload.lng,
    )
    if outcome != "success" or not event_doc:
        await record_qr_scan(
            db,
            scan_type="event_self_checkin",
            jti=claims.get("jti") if claims else None,
            token_version=claims.get("ver") if claims else None,
            actor_user_id=volunteer["_id"],
            target_user_id=volunteer["_id"],
            event_id=event_doc["_id"] if event_doc else None,
            outcome=outcome,
            reason=reason,
            geo=geo,
            ip_address=ip,
        )
        code = status.HTTP_403_FORBIDDEN if outcome in ("revoked", "outside_geofence", "outside_window", "invalid") else status.HTTP_400_BAD_REQUEST
        raise HTTPException(status_code=code, detail=reason)

    now = utcnow()
    open_att = await db.attendance.find_one(
        {"event_id": event_doc["_id"], "volunteer_id": volunteer["_id"], "check_out_at": None},
        sort=[("check_in_at", -1)],
    )
    if open_att:
        check_in_at = _ensure_aware(open_att["check_in_at"])
        if (now - check_in_at).total_seconds() < 60:
            await record_qr_scan(
                db,
                scan_type="event_self_checkin",
                jti=claims.get("jti"),
                token_version=claims.get("ver"),
                actor_user_id=volunteer["_id"],
                target_user_id=volunteer["_id"],
                event_id=event_doc["_id"],
                outcome="duplicate",
                reason="Duplicate self-scan within 60s.",
                geo=geo,
                ip_address=ip,
            )
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Already checked in just now.")

        hours = max(0.05, round((now - check_in_at).total_seconds() / 3600.0, 2))
        updated_att = await db.attendance.find_one_and_update(
            {"_id": open_att["_id"], "check_out_at": None},
            {"$set": {"check_out_at": now, "duration_hours": hours}},
            return_document=ReturnDocument.AFTER,
        )
        await record_qr_scan(
            db,
            scan_type="event_self_checkin",
            jti=claims.get("jti"),
            token_version=claims.get("ver"),
            actor_user_id=volunteer["_id"],
            target_user_id=volunteer["_id"],
            event_id=event_doc["_id"],
            outcome="success",
            reason=f"Self check-out ({hours} hrs).",
            geo=geo,
            ip_address=ip,
        )
        return {
            "action": "checkout",
            "event_title": event_doc["title"],
            "attendance": serialize_attendance(updated_att),
            "message": f"Self check-out recorded ({hours} hrs pending approval).",
        }

    shift_oid = parse_oid(payload.shift_id) if payload.shift_id else None
    att_doc = {
        "event_id": event_doc["_id"],
        "shift_id": shift_oid,
        "volunteer_id": volunteer["_id"],
        "check_in_at": now,
        "check_out_at": None,
        "duration_hours": 0.0,
        "method": "self_qr",
        "checked_in_by": volunteer["_id"],
        "approval_status": "pending",
        "approved_by": None,
        "notes": "Self check-in via Event QR",
        "created_at": now,
    }
    res = await db.attendance.insert_one(att_doc)
    att_doc["_id"] = res.inserted_id
    await record_qr_scan(
        db,
        scan_type="event_self_checkin",
        jti=claims.get("jti"),
        token_version=claims.get("ver"),
        actor_user_id=volunteer["_id"],
        target_user_id=volunteer["_id"],
        event_id=event_doc["_id"],
        outcome="success",
        reason="Self check-in recorded.",
        geo=geo,
        ip_address=ip,
    )
    return {
        "action": "checkin",
        "event_title": event_doc["title"],
        "attendance": serialize_attendance(att_doc),
        "message": f"Self check-in recorded for {event_doc['title']}.",
    }


@router.get("/scans")
async def list_qr_scans(
    event_id: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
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

    docs = await db.qr_scans.find(query).sort("scanned_at", -1).to_list(length=limit)
    return {"items": [serialize_qr_scan(d) for d in docs], "total": len(docs)}
