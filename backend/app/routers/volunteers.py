from datetime import timezone
import re
from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, Response, UploadFile, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.dependencies import get_coordinator_scoped_volunteer_ids, get_current_user, get_db, require_roles
from app.models.schemas import (
    BackgroundCheckUpdate,
    CoordinatorProvisionRequest,
    DeleteAccountRequest,
    QrPinUpdateRequest,
    UserRoleUpdate,
    UserStatusUpdate,
    VolunteerProfileUpdate,
    oid_str,
    parse_oid,
    serialize_event,
    serialize_user,
)
from app.services.audit_service import log_audit
from app.services.file_service import (
    delete_private_upload,
    read_private_upload_bytes,
    sanitize_download_filename,
    save_private_upload,
)
from app.services.geo_service import geocode_fallback, make_geojson_point
from app.services.notification_service import create_notification, dispatch_email
from app.services.rate_limit_service import (
    check_lockouts,
    enforce_request_rate,
    get_client_ip,
    record_failed_attempt,
)
from app.services.security import hash_secret, validate_qr_pin, verify_secret
from app.services.time_service import ensure_utc, utcnow

router = APIRouter(prefix="/api/volunteers", tags=["volunteers"])


@router.get("/me")
async def get_my_profile(current_user: dict = Depends(get_current_user)):
    return serialize_user(current_user)


@router.get("/me/bookmarks")
async def get_my_bookmarked_events(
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
    apps = await db.applications.find(
        {"volunteer_id": current_user["_id"], "event_id": {"$in": ev_oids}}
    ).to_list(length=None)
    app_map = {a["event_id"]: a.get("status") for a in apps}

    items = []
    for d in docs:
        item = serialize_event(d)
        item["is_bookmarked"] = True
        item["my_application_status"] = app_map.get(d["_id"])
        items.append(item)
    return {"items": items, "total": len(items)}


@router.put("/me")
async def update_my_profile(
    payload: VolunteerProfileUpdate,
    request: Request,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    updates: dict = {"updated_at": utcnow()}
    data = payload.model_dump(exclude_none=True)

    lat = data.pop("lat", None)
    lng = data.pop("lng", None)

    for str_field in ("full_name", "phone", "bio", "address", "house_building", "street", "area", "landmark", "state", "city", "pincode"):
        if str_field in data and isinstance(data[str_field], str):
            data[str_field] = data[str_field].strip()

    if "skills" in data:
        data["skills"] = sorted({s.strip().lower() for s in data["skills"] if s.strip()})
    if "languages" in data:
        data["languages"] = sorted({lang.strip().lower() for lang in data["languages"] if lang.strip()})

    before_snapshot = {k: current_user.get(k) for k in data.keys()}
    updates.update(data)

    if lat is not None and lng is not None:
        updates["location"] = make_geojson_point(lat, lng)
    elif "city" in data or "pincode" in data:
        city_val = data.get("city", current_user.get("city"))
        pin_val = data.get("pincode", current_user.get("pincode"))
        geo = geocode_fallback(city_val, pin_val)
        if geo:
            updates["location"] = make_geojson_point(geo[0], geo[1])
            if not updates.get("city"):
                updates["city"] = geo[2]

    await db.users.update_one({"_id": current_user["_id"]}, {"$set": updates})
    updated = await db.users.find_one({"_id": current_user["_id"]})
    after_snapshot = {k: updated.get(k) for k in data.keys()}
    await log_audit(
        db,
        actor_id=oid_str(current_user["_id"]),
        actor_role=current_user["role"],
        action="profile_updated",
        resource_type="user",
        resource_id=oid_str(current_user["_id"]),
        before_value=before_snapshot,
        after_value=after_snapshot,
        ip_address=get_client_ip(request),
    )
    return serialize_user(updated)


@router.put("/me/qr-pin")
async def set_or_update_qr_pin(
    payload: QrPinUpdateRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    if not validate_qr_pin(payload.pin):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="QR PIN must be at least 6 numeric digits (6-12 digits).",
        )

    # Require proof of identity if the account already has a PIN or password
    if current_user.get("qr_pin_hash"):
        if not payload.current_pin or not verify_secret(payload.current_pin, current_user["qr_pin_hash"]):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Current QR PIN is required and must match.")
    elif current_user.get("password_hash"):
        if not payload.current_password or not verify_secret(payload.current_password, current_user["password_hash"]):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Current password is required to set QR PIN.")

    await db.users.update_one(
        {"_id": current_user["_id"]},
        {"$set": {"qr_pin_hash": hash_secret(payload.pin), "updated_at": utcnow()}},
    )
    await log_audit(
        db,
        actor_id=oid_str(current_user["_id"]),
        actor_role=current_user["role"],
        action="qr_pin_updated",
        resource_type="user",
        resource_id=oid_str(current_user["_id"]),
        ip_address=get_client_ip(request),
    )
    return {"message": "QR Login PIN updated securely."}


@router.post("/me/avatar")
async def upload_avatar(
    request: Request,
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ip = get_client_ip(request)
    uid = oid_str(current_user["_id"])
    await enforce_request_rate(db, f"upload:ip:{ip}", max_requests=20, window_minutes=15)
    await enforce_request_rate(db, f"upload:acct:{uid}", max_requests=15, window_minutes=15)

    settings = get_settings()
    meta = await save_private_upload(
        db,
        file,
        category="avatars",
        allow_pdf=False,
        max_mb=settings.MAX_AVATAR_MB,
        owner_id=uid,
    )
    meta["uploaded_at"] = utcnow()
    old_meta = current_user.get("photo_file")
    await db.users.update_one({"_id": current_user["_id"]}, {"$set": {"photo_file": meta, "updated_at": utcnow()}})
    if old_meta:
        await delete_private_upload(db, old_meta)
    await log_audit(
        db,
        actor_id=uid,
        actor_role=current_user["role"],
        action="avatar_uploaded",
        resource_type="user",
        resource_id=uid,
        details={"mime_type": meta["mime_type"], "size_bytes": meta["size_bytes"], "storage": meta["storage"]},
        before_value={"photo_file_id": old_meta.get("file_id") if old_meta else None},
        after_value={"photo_file_id": meta["file_id"], "mime_type": meta["mime_type"]},
        ip_address=ip,
    )
    return {
        "message": "Avatar uploaded to persistent GridFS storage.",
        "meta": {
            "original_name": meta["original_name"],
            "mime_type": meta["mime_type"],
            "size_bytes": meta["size_bytes"],
            "storage": meta["storage"],
        },
    }


@router.post("/me/id-document")
async def upload_id_document(
    request: Request,
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ip = get_client_ip(request)
    uid = oid_str(current_user["_id"])
    await enforce_request_rate(db, f"upload:ip:{ip}", max_requests=20, window_minutes=15)
    await enforce_request_rate(db, f"upload:acct:{uid}", max_requests=15, window_minutes=15)

    settings = get_settings()
    meta = await save_private_upload(
        db,
        file,
        category="id_documents",
        allow_pdf=True,
        max_mb=settings.MAX_UPLOAD_MB,
        owner_id=uid,
    )
    meta["uploaded_at"] = utcnow()
    old_meta = current_user.get("id_document")
    await db.users.update_one({"_id": current_user["_id"]}, {"$set": {"id_document": meta, "updated_at": utcnow()}})
    if old_meta:
        await delete_private_upload(db, old_meta)
    await log_audit(
        db,
        actor_id=uid,
        actor_role=current_user["role"],
        action="id_document_uploaded",
        resource_type="user",
        resource_id=uid,
        details={"mime_type": meta["mime_type"], "size_bytes": meta["size_bytes"], "storage": meta["storage"]},
        ip_address=ip,
    )
    return {
        "message": "ID document uploaded to private GridFS storage.",
        "meta": {"original_name": meta["original_name"], "mime_type": meta["mime_type"], "size_bytes": meta["size_bytes"]},
    }


async def _ensure_other_active_admin_exists(
    db: AsyncIOMotorDatabase,
    target_oid,
    detail: str,
) -> None:
    other_admins = await db.users.count_documents(
        {"role": "admin", "status": "approved", "_id": {"$ne": target_oid}}
    )
    if other_admins == 0:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


async def _perform_account_deletion(
    db: AsyncIOMotorDatabase,
    current_user: dict,
    payload: DeleteAccountRequest,
    request: Request,
) -> dict:
    ip = get_client_ip(request)
    uid = oid_str(current_user["_id"])
    buckets = [f"delete_acct:ip:{ip}", f"delete_acct:acct:{uid}"]
    await check_lockouts(db, buckets)
    await enforce_request_rate(db, f"delete_acct:req:{uid}", max_requests=10, window_minutes=15)

    if current_user.get("password_hash"):
        if not payload.current_password or not verify_secret(payload.current_password, current_user["password_hash"]):
            await record_failed_attempt(db, buckets, max_attempts=5, window_minutes=15, lockout_minutes=15)
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Current password is required and must match to delete your account.",
            )

    if current_user.get("role") == "admin":
        await _ensure_other_active_admin_exists(
            db,
            current_user["_id"],
            "Assign at least one other active Admin before deleting the only Admin account.",
        )

    user_oid = current_user["_id"]
    now = utcnow()

    for field in ("photo_file", "id_document"):
        if current_user.get(field):
            await delete_private_upload(db, current_user.get(field))

    # Release spots from approved upcoming applications
    approved_apps = await db.applications.find({"volunteer_id": user_oid, "status": "approved"}).to_list(length=500)
    for app_doc in approved_apps:
        ev_doc = await db.events.find_one_and_update(
            {"_id": app_doc["event_id"], "approved_count": {"$gt": 0}},
            {"$inc": {"approved_count": -1}, "$set": {"updated_at": now}},
        )
        if ev_doc and ev_doc.get("status") == "full":
            end_at = ev_doc.get("end_at")
            if end_at and end_at.tzinfo is None:
                end_at = end_at.replace(tzinfo=timezone.utc)
            if end_at and end_at > now:
                await db.events.update_one(
                    {"_id": ev_doc["_id"], "status": "full", "$expr": {"$lt": ["$approved_count", "$volunteers_needed"]}},
                    {"$set": {"status": "open", "updated_at": now}},
                )

    await db.shifts.update_many({}, {"$pull": {"assigned_volunteer_ids": user_oid}})
    await db.events.update_many({}, {"$pull": {"coordinator_ids": user_oid}})
    await db.emergency_callouts.update_many(
        {},
        {"$pull": {"notified_volunteer_ids": user_oid, "responded_volunteer_ids": user_oid}},
    )

    await db.applications.delete_many({"volunteer_id": user_oid})
    await db.refresh_tokens.delete_many({"user_id": user_oid})
    await db.password_reset_tokens.delete_many({"user_id": user_oid})
    await db.push_subscriptions.delete_many({"user_id": user_oid})
    await db.notifications.delete_many({"user_id": user_oid})
    await db.ws_tickets.delete_many({"user_id": user_oid})
    await db.reminder_deliveries.delete_many({"volunteer_id": user_oid})

    await db.feedback.update_many(
        {"volunteer_id": user_oid},
        {"$set": {"volunteer_name": "Former Volunteer", "anonymous": True}},
    )
    await db.event_messages.update_many(
        {"sender_id": user_oid},
        {"$set": {"sender_name": "Former User"}},
    )
    await db.users.delete_one({"_id": user_oid})

    await log_audit(
        db,
        actor_id="deleted_user",
        actor_role=current_user.get("role", "volunteer"),
        action="user_deleted_own_account",
        resource_type="user",
        resource_id=uid,
        details={"mode": "self_service"},
        ip_address=ip,
    )
    return {"message": "Your account and personal data have been permanently deleted."}


@router.post("/me/delete-account")
async def delete_my_account_post(
    payload: DeleteAccountRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    return await _perform_account_deletion(db, current_user, payload, request)


@router.delete("/me")
async def delete_my_account(
    payload: DeleteAccountRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    return await _perform_account_deletion(db, current_user, payload, request)


@router.get("/{user_id}/avatar")
async def download_avatar(
    user_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    target_oid = parse_oid(user_id)
    if not target_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if current_user["role"] == "volunteer" and current_user["_id"] != target_oid:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot access another volunteer's avatar.")
    if current_user["role"] == "coordinator" and current_user["_id"] != target_oid:
        scoped_ids = await get_coordinator_scoped_volunteer_ids(db, current_user["_id"])
        if target_oid not in scoped_ids:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Volunteer is not in your assigned events.")

    target = await db.users.find_one({"_id": target_oid})
    if not target or not target.get("photo_file"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Avatar not found.")

    data = await read_private_upload_bytes(db, target["photo_file"])
    safe_name = sanitize_download_filename(target["photo_file"].get("original_name", "avatar"), "avatar")
    return Response(
        content=data,
        media_type=target["photo_file"]["mime_type"],
        headers={
            "Content-Disposition": f'inline; filename="{safe_name}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, max-age=300",
        },
    )


@router.get("/{user_id}/id-document")
async def download_id_document(
    user_id: str,
    request: Request,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    target_oid = parse_oid(user_id)
    if not target_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    # Strict: Owner or Admin ONLY. Coordinators are explicitly denied private ID documents.
    is_owner = current_user["_id"] == target_oid
    is_admin = current_user.get("role") == "admin"
    if not (is_owner or is_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the volunteer owner or an NGO Admin can view ID documents.",
        )

    target = await db.users.find_one({"_id": target_oid})
    if not target or not target.get("id_document"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ID document not found.")

    data = await read_private_upload_bytes(db, target["id_document"])
    if is_admin and not is_owner:
        await log_audit(
            db,
            actor_id=oid_str(current_user["_id"]),
            actor_role="admin",
            action="admin_viewed_id_document",
            resource_type="user",
            resource_id=user_id,
            ip_address=get_client_ip(request),
        )

    safe_name = sanitize_download_filename(target["id_document"].get("original_name", "id_document"), "id_document")
    return Response(
        content=data,
        media_type=target["id_document"]["mime_type"],
        headers={
            "Content-Disposition": f'attachment; filename="{safe_name}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


@router.get("")
async def list_volunteers(
    status_filter: str | None = Query(default=None, alias="status"),
    background_check: str | None = None,
    skill: str | None = None,
    city: str | None = None,
    role: str | None = None,
    q: str | None = None,
    current_user: dict = Depends(require_roles("admin", "coordinator")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    query: dict = {}

    if current_user["role"] == "coordinator":
        scoped_ids = await get_coordinator_scoped_volunteer_ids(db, current_user["_id"])
        if not scoped_ids:
            return {"items": [], "total": 0}
        query["_id"] = {"$in": list(scoped_ids)}
        query["role"] = "volunteer"
    elif role:
        role_norm = role.strip().lower()
        if role_norm == "all":
            pass
        elif role_norm in ("volunteer", "coordinator", "admin"):
            query["role"] = role_norm
        else:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid role filter.")
    else:
        query["role"] = "volunteer"

    if status_filter:
        query["status"] = status_filter
    if background_check:
        query["background_check_status"] = background_check
    if skill:
        query["skills"] = skill.strip().lower()
    if city:
        query["city"] = {"$regex": re.escape(city.strip()), "$options": "i"}
    if q:
        safe_q = re.escape(q.strip())
        query["$or"] = [
            {"full_name": {"$regex": safe_q, "$options": "i"}},
            {"email": {"$regex": safe_q, "$options": "i"}},
            {"city": {"$regex": safe_q, "$options": "i"}},
        ]

    docs = await db.users.find(query).sort("created_at", -1).to_list(length=300)
    include_doc_meta = current_user["role"] == "admin"
    items = [serialize_user(d, include_private_doc_meta=include_doc_meta) for d in docs]
    return {"items": items, "total": len(items)}


@router.post("/coordinators")
async def provision_google_coordinator(
    payload: CoordinatorProvisionRequest,
    request: Request,
    response: Response,
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    email_norm = str(payload.email).lower().strip()
    now = utcnow()
    existing = await db.users.find_one({"email": email_norm})
    ip = get_client_ip(request)

    if existing:
        if existing.get("role") == "admin":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This email belongs to an Administrator. Use the Role selector if you intend to change another Admin's role.",
            )
        if existing.get("status") == "suspended":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Account is suspended. Unsuspend or approve it before promoting to Coordinator.",
            )

        updates: dict = {
            "role": "coordinator",
            "status": "approved",
            "background_check_status": (
                "cleared"
                if existing.get("background_check_status") in (None, "not_required", "pending", "in_progress")
                else existing.get("background_check_status")
            ),
            "updated_at": now,
        }
        if payload.full_name:
            updates["full_name"] = payload.full_name
        if payload.city:
            updates["city"] = payload.city

        await db.users.update_one({"_id": existing["_id"]}, {"$set": updates})
        await db.refresh_tokens.update_many({"user_id": existing["_id"]}, {"$set": {"revoked": True}})
        updated = await db.users.find_one({"_id": existing["_id"]})
        await create_notification(
            db,
            existing["_id"],
            notif_type="account_role",
            title="Coordinator access granted",
            body="An Administrator updated your SevaConnect account to Coordinator. Sign in with Google to open your Coordinator workspace.",
            link="/coordinator",
        )
        await dispatch_email(
            db,
            recipient=email_norm,
            subject="SevaConnect Coordinator Access Enabled",
            body="Your SevaConnect account now has Coordinator access. Visit the Sign In page and click Continue with Google.",
        )
        await log_audit(
            db,
            actor_id=oid_str(admin_user["_id"]),
            actor_role="admin",
            action="coordinator_provisioned",
            resource_type="user",
            resource_id=oid_str(existing["_id"]),
            details={"mode": "promoted", "old_role": existing.get("role"), "email": email_norm},
            ip_address=ip,
        )
        response.status_code = status.HTTP_200_OK
        return {"action": "updated", "user": serialize_user(updated)}

    derived_name = (
        payload.full_name
        or email_norm.split("@")[0].replace(".", " ").replace("_", " ").strip().title()
        or "Event Coordinator"
    )
    if len(derived_name) < 2:
        derived_name = "Event Coordinator"

    # Omit google_sub so MongoDB's sparse unique index permits multiple pre-provisioned Google accounts.
    doc = {
        "email": email_norm,
        "password_hash": None,
        "role": "coordinator",
        "status": "approved",
        "background_check_status": "cleared",
        "background_check_notes": "Pre-approved for Google Sign-In by Admin",
        "full_name": derived_name,
        "phone": "",
        "bio": "",
        "skills": [],
        "languages": ["en"],
        "availability": {"days": [], "slots": []},
        "emergency_contact": {"name": "", "relation": "", "phone": ""},
        "address": "",
        "city": payload.city,
        "pincode": "",
        "alert_radius_km": 25,
        "notification_prefs": {"email": True, "sms": False, "push": True, "nearby_alerts": True},
        "preferred_language": "en",
        "accepted_terms": True,
        "terms_accepted_at": now,
        "qr_version": 1,
        "qr_grace_version": None,
        "qr_grace_until": None,
        "qr_rotated_at": now,
        "qr_pin_hash": None,
        "total_verified_hours": 0.0,
        "events_completed": 0,
        "badges": [],
        "created_at": now,
        "updated_at": now,
    }
    res = await db.users.insert_one(doc)
    doc["_id"] = res.inserted_id
    await dispatch_email(
        db,
        recipient=email_norm,
        subject="Invited as SevaConnect Event Coordinator",
        body="You have been pre-approved as a SevaConnect Event Coordinator. Open SevaConnect and click Continue with Google using this email.",
    )
    await log_audit(
        db,
        actor_id=oid_str(admin_user["_id"]),
        actor_role="admin",
        action="coordinator_provisioned",
        resource_type="user",
        resource_id=oid_str(doc["_id"]),
        details={"mode": "created", "email": email_norm},
        ip_address=ip,
    )
    response.status_code = status.HTTP_201_CREATED
    return {"action": "created", "user": serialize_user(doc)}


@router.get("/{user_id}")
async def get_volunteer_detail(
    user_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    target_oid = parse_oid(user_id)
    if not target_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    role = current_user["role"]
    is_owner = current_user["_id"] == target_oid
    if role == "volunteer" and not is_owner:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    if role == "coordinator" and not is_owner:
        scoped_ids = await get_coordinator_scoped_volunteer_ids(db, current_user["_id"])
        if target_oid not in scoped_ids:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Coordinators can only view volunteers enrolled in their assigned events.",
            )

    doc = await db.users.find_one({"_id": target_oid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    return serialize_user(doc, include_private_doc_meta=(role == "admin" or is_owner))


@router.patch("/{user_id}/status")
async def update_volunteer_status(
    user_id: str,
    payload: UserStatusUpdate,
    request: Request,
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    target_oid = parse_oid(user_id)
    if not target_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    target = await db.users.find_one({"_id": target_oid})
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    now = utcnow()
    update_ops: dict = {"$set": {"status": payload.status, "updated_at": now}}

    # Suspension or rejection immediately revokes all QR versions (clearing grace period) and refresh tokens
    if payload.status in ("suspended", "rejected"):
        update_ops["$inc"] = {"qr_version": 1}
        update_ops["$set"]["qr_grace_version"] = None
        update_ops["$set"]["qr_grace_until"] = None
        await db.refresh_tokens.update_many({"user_id": target_oid}, {"$set": {"revoked": True}})

    await db.users.update_one({"_id": target_oid}, update_ops)
    updated = await db.users.find_one({"_id": target_oid})

    await create_notification(
        db,
        target_oid,
        notif_type="account_status",
        title=f"Account status updated: {payload.status.title()}",
        body=payload.reason or f"Your SevaConnect account status is now {payload.status}.",
        link="/dashboard",
    )
    if target.get("email"):
        await dispatch_email(
            db,
            recipient=target["email"],
            subject=f"SevaConnect Account Status: {payload.status.title()}",
            body=payload.reason or f"Your volunteer account status has been updated to {payload.status}.",
        )

    await log_audit(
        db,
        actor_id=oid_str(admin_user["_id"]),
        actor_role="admin",
        action="user_status_changed",
        resource_type="user",
        resource_id=user_id,
        details={"old_status": target.get("status"), "new_status": payload.status, "reason": payload.reason},
        before_value={"status": target.get("status")},
        after_value={"status": payload.status, "reason": payload.reason},
        ip_address=get_client_ip(request),
    )
    return serialize_user(updated)


@router.patch("/{user_id}/background-check")
async def update_background_check(
    user_id: str,
    payload: BackgroundCheckUpdate,
    request: Request,
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    target_oid = parse_oid(user_id)
    if not target_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    target = await db.users.find_one({"_id": target_oid})
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    await db.users.update_one(
        {"_id": target_oid},
        {
            "$set": {
                "background_check_status": payload.background_check_status,
                "background_check_notes": payload.notes.strip(),
                "updated_at": utcnow(),
            }
        },
    )

    updated = await db.users.find_one({"_id": target_oid})
    await log_audit(
        db,
        actor_id=oid_str(admin_user["_id"]),
        actor_role="admin",
        action="background_check_updated",
        resource_type="user",
        resource_id=user_id,
        details={"background_check_status": payload.background_check_status},
        before_value={
            "background_check_status": target.get("background_check_status"),
            "background_check_notes": target.get("background_check_notes", ""),
        },
        after_value={
            "background_check_status": payload.background_check_status,
            "background_check_notes": payload.notes.strip(),
        },
        ip_address=get_client_ip(request),
    )
    return serialize_user(updated)


@router.patch("/{user_id}/role")
async def update_user_role(
    user_id: str,
    payload: UserRoleUpdate,
    request: Request,
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    target_oid = parse_oid(user_id)
    if not target_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    target = await db.users.find_one({"_id": target_oid})
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    old_role = target.get("role")
    if old_role == "admin" and payload.role != "admin":
        if target_oid == admin_user["_id"]:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You cannot remove your own Administrator role.",
            )
        await _ensure_other_active_admin_exists(
            db,
            target_oid,
            "Assign at least one other active Admin before changing the sole Admin's role.",
        )

    if old_role != payload.role:
        await db.users.update_one(
            {"_id": target_oid},
            {"$set": {"role": payload.role, "updated_at": utcnow()}},
        )
        await db.refresh_tokens.update_many({"user_id": target_oid}, {"$set": {"revoked": True}})

    updated = await db.users.find_one({"_id": target_oid})
    await log_audit(
        db,
        actor_id=oid_str(admin_user["_id"]),
        actor_role="admin",
        action="user_role_changed",
        resource_type="user",
        resource_id=user_id,
        details={"old_role": old_role, "role": payload.role},
        before_value={"role": old_role},
        after_value={"role": payload.role},
        ip_address=get_client_ip(request),
    )
    return serialize_user(updated)
