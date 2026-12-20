import secrets
from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, Request, status
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from jwt import PyJWTError
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.config import get_settings
from app.dependencies import get_current_user, get_db
from app.models.schemas import (
    ForgotPasswordRequest,
    GoogleAuthRequest,
    LoginRequest,
    QrLoginRequest,
    RefreshRequest,
    RegisterRequest,
    ResetPasswordRequest,
    oid_str,
    parse_oid,
    serialize_user,
)
from app.services.audit_service import log_audit
from app.services.geo_service import geocode_fallback, make_geojson_point
from app.services.notification_service import dispatch_email
from app.services.qr_service import (
    decode_qr_jwt_unverified_sub,
    record_qr_scan,
    verify_volunteer_qr_token,
)
from app.services.rate_limit_service import (
    check_lockouts,
    clear_buckets,
    enforce_request_rate,
    get_client_ip,
    record_failed_attempt,
)
from app.services.security import (
    create_access_token,
    create_refresh_token,
    decode_jwt,
    hash_secret,
    sha256_hex,
    utcnow,
    validate_password_strength,
    verify_secret,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


async def _issue_session_tokens(db: AsyncIOMotorDatabase, user: dict) -> dict:
    user_id = oid_str(user["_id"])
    access_token = create_access_token(user_id, user["role"])
    refresh_token, jti, exp = create_refresh_token(user_id)
    await db.refresh_tokens.insert_one(
        {
            "user_id": user["_id"],
            "jti": jti,
            "token_hash": sha256_hex(refresh_token),
            "revoked": False,
            "expires_at": exp,
            "created_at": utcnow(),
        }
    )
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": serialize_user(user),
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register_volunteer(
    payload: RegisterRequest,
    request: Request,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ip = get_client_ip(request)
    email_norm = payload.email.lower().strip()
    await enforce_request_rate(db, f"reg:ip:{ip}", max_requests=10, window_minutes=15)
    await enforce_request_rate(db, f"reg:acct:{email_norm}", max_requests=5, window_minutes=15)

    pw_err = validate_password_strength(payload.password)
    if pw_err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=pw_err)

    now = utcnow()
    existing_user = await db.users.find_one({"email": email_norm}, {"_id": 1})
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unable to complete registration with the provided details. Try signing in or resetting your password.",
        )

    location = None
    city = payload.city.strip()
    if payload.lat is not None and payload.lng is not None:
        location = make_geojson_point(payload.lat, payload.lng)
    else:
        geo = geocode_fallback(city, payload.pincode)
        if geo:
            location = make_geojson_point(geo[0], geo[1])
            if not city:
                city = geo[2]

    doc = {
        "email": email_norm,
        "password_hash": hash_secret(payload.password),
        "role": "volunteer",
        "status": "pending",
        "background_check_status": "pending",
        "background_check_notes": "",
        "full_name": payload.full_name.strip(),
        "phone": payload.phone.strip(),
        "bio": "",
        "skills": sorted({s.strip().lower() for s in payload.skills if s.strip()}),
        "languages": sorted({lang.strip().lower() for lang in payload.languages if lang.strip()}) or ["en"],
        "availability": payload.availability.model_dump(),
        "emergency_contact": payload.emergency_contact.model_dump(),
        "address": payload.address.strip(),
        "house_building": payload.house_building.strip(),
        "street": payload.street.strip(),
        "area": payload.area.strip(),
        "landmark": payload.landmark.strip(),
        "state": payload.state.strip(),
        "city": city,
        "pincode": payload.pincode.strip(),
        "alert_radius_km": payload.alert_radius_km,
        "notification_prefs": {"email": True, "sms": False, "push": True, "nearby_alerts": True},
        "preferred_language": payload.preferred_language,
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
    if location is not None:
        doc["location"] = location

    try:
        res = await db.users.insert_one(doc)
        doc["_id"] = res.inserted_id
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unable to complete registration with the provided details. Try signing in or resetting your password.",
        ) from exc

    await log_audit(
        db,
        actor_id=oid_str(doc["_id"]),
        actor_role="volunteer",
        action="volunteer_registered",
        resource_type="user",
        resource_id=oid_str(doc["_id"]),
        details={"email": email_norm},
        ip_address=ip,
    )
    return await _issue_session_tokens(db, doc)


@router.post("/login")
async def login(
    payload: LoginRequest,
    request: Request,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ip = get_client_ip(request)
    email_norm = payload.email.lower().strip()
    buckets = [f"login:ip:{ip}", f"login:acct:{email_norm}"]
    await check_lockouts(db, buckets)

    user = await db.users.find_one({"email": email_norm})
    if not user or not verify_secret(payload.password, user.get("password_hash", "")):
        locked = await record_failed_attempt(db, buckets, max_attempts=5, window_minutes=15, lockout_minutes=15)
        if locked:
            await log_audit(
                db,
                actor_id=oid_str(user["_id"]) if user else None,
                actor_role=user.get("role") if user else None,
                action="login_lockout_triggered",
                resource_type="auth",
                details={"email": email_norm},
                ip_address=ip,
            )
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")

    if user.get("status") == "suspended":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is suspended. Please contact NGO administration.",
        )

    await clear_buckets(db, buckets)
    await log_audit(
        db,
        actor_id=oid_str(user["_id"]),
        actor_role=user["role"],
        action="user_logged_in",
        resource_type="auth",
        ip_address=ip,
    )
    return await _issue_session_tokens(db, user)


@router.post("/qr-login")
async def qr_pin_login(
    payload: QrLoginRequest,
    request: Request,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ip = get_client_ip(request)
    peek_sub = decode_qr_jwt_unverified_sub(payload.qr_token)
    buckets = [f"qr_login:ip:{ip}"]
    if peek_sub:
        buckets.append(f"qr_login:acct:{peek_sub}")
    await check_lockouts(db, buckets)

    user, claims, outcome, reason = await verify_volunteer_qr_token(db, payload.qr_token)
    target_oid = user["_id"] if user else parse_oid(peek_sub or "")
    if outcome != "success" or not user:
        await record_qr_scan(
            db,
            scan_type="login",
            jti=claims.get("jti") if claims else None,
            token_version=claims.get("ver") if claims else None,
            actor_user_id=target_oid,
            target_user_id=target_oid,
            outcome=outcome,
            reason=reason,
            ip_address=ip,
        )
        await record_failed_attempt(db, buckets, max_attempts=5, window_minutes=15, lockout_minutes=15)
        code = status.HTTP_403_FORBIDDEN if outcome == "revoked" else status.HTTP_401_UNAUTHORIZED
        raise HTTPException(status_code=code, detail="Invalid or unauthorized QR credentials.")

    acct_bucket = f"qr_login:acct:{oid_str(user['_id'])}"
    if acct_bucket not in buckets:
        buckets.append(acct_bucket)
        await check_lockouts(db, [acct_bucket])

    if not user.get("qr_pin_hash"):
        await record_failed_attempt(db, buckets, max_attempts=5, window_minutes=15, lockout_minutes=15)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="QR login is not enabled for this account yet.",
        )

    if not verify_secret(payload.pin, user["qr_pin_hash"]):
        await record_qr_scan(
            db,
            scan_type="login",
            jti=claims.get("jti") if claims else None,
            token_version=claims.get("ver") if claims else None,
            actor_user_id=user["_id"],
            target_user_id=user["_id"],
            outcome="invalid",
            reason="Incorrect QR login PIN.",
            ip_address=ip,
        )
        locked = await record_failed_attempt(db, buckets, max_attempts=5, window_minutes=15, lockout_minutes=15)
        if locked:
            await log_audit(
                db,
                actor_id=oid_str(user["_id"]),
                actor_role=user["role"],
                action="qr_login_lockout_triggered",
                resource_type="auth",
                ip_address=ip,
            )
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid QR or PIN credentials.")

    await clear_buckets(db, buckets)
    await record_qr_scan(
        db,
        scan_type="login",
        jti=claims.get("jti") if claims else None,
        token_version=claims.get("ver") if claims else None,
        actor_user_id=user["_id"],
        target_user_id=user["_id"],
        outcome="success",
        reason="QR + PIN login verified.",
        ip_address=ip,
    )
    await log_audit(
        db,
        actor_id=oid_str(user["_id"]),
        actor_role=user["role"],
        action="user_qr_logged_in",
        resource_type="auth",
        ip_address=ip,
    )
    return await _issue_session_tokens(db, user)


@router.post("/google")
async def google_login(
    payload: GoogleAuthRequest,
    request: Request,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    settings = get_settings()
    ip = get_client_ip(request)
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth is not configured on the server (missing GOOGLE_CLIENT_ID).",
        )

    try:
        id_info = google_id_token.verify_oauth2_token(
            payload.id_token,
            google_requests.Request(),
            settings.GOOGLE_CLIENT_ID,
        )
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid Google ID token.") from exc

    if not id_info.get("email_verified"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Google email is not verified.")

    google_sub = str(id_info["sub"])
    email_norm = str(id_info["email"]).lower().strip()
    full_name = str(id_info.get("name") or email_norm.split("@")[0])

    user = await db.users.find_one({"$or": [{"google_sub": google_sub}, {"email": email_norm}]})
    now = utcnow()
    if user:
        if user.get("status") == "suspended":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is suspended.")
        if not user.get("google_sub"):
            await db.users.update_one({"_id": user["_id"]}, {"$set": {"google_sub": google_sub, "updated_at": now}})
            user["google_sub"] = google_sub
    else:
        doc = {
            "email": email_norm,
            "password_hash": None,
            "google_sub": google_sub,
            "role": "volunteer",
            "status": "pending",
            "background_check_status": "pending",
            "background_check_notes": "",
            "full_name": full_name,
            "phone": "",
            "bio": "",
            "skills": [],
            "languages": ["en"],
            "availability": {"days": [], "slots": []},
            "emergency_contact": {"name": "", "relation": "", "phone": ""},
            "address": "",
            "city": "",
            "pincode": "",
            "alert_radius_km": 25,
            "notification_prefs": {"email": True, "sms": False, "push": True, "nearby_alerts": True},
            "preferred_language": "en",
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
        user = doc

    await log_audit(
        db,
        actor_id=oid_str(user["_id"]),
        actor_role=user["role"],
        action="user_google_logged_in",
        resource_type="auth",
        ip_address=ip,
    )
    return await _issue_session_tokens(db, user)


@router.post("/forgot-password")
async def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ip = get_client_ip(request)
    email_norm = payload.email.lower().strip()
    await enforce_request_rate(db, f"forgot:ip:{ip}", max_requests=3, window_minutes=15)
    await enforce_request_rate(db, f"forgot:acct:{email_norm}", max_requests=3, window_minutes=15)

    user = await db.users.find_one({"email": email_norm})
    if user and user.get("status") != "suspended":
        raw_token = secrets.token_urlsafe(32)
        now = utcnow()
        await db.password_reset_tokens.insert_one(
            {
                "user_id": user["_id"],
                "token_hash": sha256_hex(raw_token),
                "used": False,
                "expires_at": now + timedelta(minutes=30),
                "created_at": now,
            }
        )
        settings = get_settings()
        reset_url = f"{settings.FRONTEND_URL.rstrip('/')}/reset-password?token={raw_token}"
        await dispatch_email(
            db,
            recipient=email_norm,
            subject="SevaConnect Password Reset",
            body=(
                f"Hello {user.get('full_name', 'Volunteer')},\n\n"
                f"Use this one-time link (valid for 30 minutes) to reset your password:\n{reset_url}\n\n"
                "If you did not request this, you can safely ignore this message."
            ),
            redact_outbox_body=True,
        )
        await log_audit(
            db,
            actor_id=oid_str(user["_id"]),
            actor_role=user.get("role"),
            action="password_reset_requested",
            resource_type="auth",
            ip_address=ip,
        )

    return {"message": "If an account with that email exists, a password reset link has been sent."}


@router.post("/reset-password")
async def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ip = get_client_ip(request)
    await enforce_request_rate(db, f"reset:ip:{ip}", max_requests=10, window_minutes=15)

    pw_err = validate_password_strength(payload.new_password)
    if pw_err:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=pw_err)

    now = utcnow()
    token_doc = await db.password_reset_tokens.find_one_and_update(
        {
            "token_hash": sha256_hex(payload.token),
            "used": False,
            "expires_at": {"$gt": now},
        },
        {"$set": {"used": True, "used_at": now}},
        return_document=ReturnDocument.AFTER,
    )
    if not token_doc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reset token is invalid or has expired.",
        )

    user_oid = token_doc["user_id"]
    user = await db.users.find_one({"_id": user_oid})
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")

    await db.users.update_one(
        {"_id": user_oid},
        {"$set": {"password_hash": hash_secret(payload.new_password), "updated_at": now}},
    )
    await db.refresh_tokens.update_many({"user_id": user_oid}, {"$set": {"revoked": True}})
    await clear_buckets(db, [f"login:acct:{user['email']}"])

    await log_audit(
        db,
        actor_id=oid_str(user_oid),
        actor_role=user.get("role"),
        action="password_reset_completed",
        resource_type="auth",
        ip_address=get_client_ip(request),
    )
    return {"message": "Password has been reset successfully. Please sign in with your new password."}


@router.post("/refresh")
async def refresh_session(
    payload: RefreshRequest,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    try:
        claims = decode_jwt(payload.refresh_token)
    except PyJWTError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired refresh token.") from exc

    if claims.get("typ") != "refresh":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token type.")

    jti = claims.get("jti")
    user_oid = parse_oid(str(claims.get("sub", "")))
    if not jti or not user_oid:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Malformed refresh token.")

    token_doc = await db.refresh_tokens.find_one_and_update(
        {
            "jti": jti,
            "user_id": user_oid,
            "token_hash": sha256_hex(payload.refresh_token),
            "revoked": False,
        },
        {"$set": {"revoked": True}},
        return_document=ReturnDocument.BEFORE,
    )
    if not token_doc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token was revoked or already used.")

    user = await db.users.find_one({"_id": user_oid})
    if not user or user.get("status") == "suspended":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account unavailable or suspended.")

    return await _issue_session_tokens(db, user)


@router.post("/logout")
async def logout(
    payload: RefreshRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    await db.refresh_tokens.update_one(
        {"user_id": current_user["_id"], "token_hash": sha256_hex(payload.refresh_token)},
        {"$set": {"revoked": True}},
    )
    return {"message": "Logged out successfully."}


@router.get("/me")
async def get_me(current_user: dict = Depends(get_current_user)):
    return serialize_user(current_user)
