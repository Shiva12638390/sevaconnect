from datetime import datetime, timedelta, timezone
from fastapi import HTTPException, Request, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _ensure_aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


async def check_lockouts(db: AsyncIOMotorDatabase, bucket_keys: list[str]) -> None:
    now = _utcnow()
    docs = await db.auth_rate_limits.find({"bucket_key": {"$in": bucket_keys}}).to_list(length=len(bucket_keys))
    for doc in docs:
        blocked_until = _ensure_aware(doc.get("blocked_until"))
        if blocked_until and blocked_until > now:
            retry_after = max(1, int((blocked_until - now).total_seconds()))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Too many failed attempts. Try again in {retry_after} seconds.",
                headers={"Retry-After": str(retry_after)},
            )


async def record_failed_attempt(
    db: AsyncIOMotorDatabase,
    bucket_keys: list[str],
    max_attempts: int = 5,
    window_minutes: int = 15,
    lockout_minutes: int = 15,
) -> bool:
    """Increment failure counter for each bucket (account + IP) and lock if threshold reached."""
    now = _utcnow()
    expires_at = now + timedelta(minutes=max(window_minutes, lockout_minutes))
    locked_any = False

    for key in bucket_keys:
        existing = await db.auth_rate_limits.find_one({"bucket_key": key})
        window_start = _ensure_aware(existing.get("window_start")) if existing else None
        if existing and window_start and (now - window_start) <= timedelta(minutes=window_minutes):
            doc = await db.auth_rate_limits.find_one_and_update(
                {"bucket_key": key},
                {"$inc": {"attempts": 1}, "$set": {"expires_at": expires_at}},
                return_document=ReturnDocument.AFTER,
            )
            attempts = int(doc.get("attempts", 1)) if doc else 1
        else:
            await db.auth_rate_limits.update_one(
                {"bucket_key": key},
                {
                    "$set": {
                        "bucket_key": key,
                        "attempts": 1,
                        "window_start": now,
                        "blocked_until": None,
                        "expires_at": expires_at,
                    }
                },
                upsert=True,
            )
            attempts = 1

        if attempts >= max_attempts:
            locked_any = True
            blocked_until = now + timedelta(minutes=lockout_minutes)
            await db.auth_rate_limits.update_one(
                {"bucket_key": key},
                {"$set": {"blocked_until": blocked_until, "expires_at": blocked_until}},
            )
    return locked_any


async def clear_buckets(db: AsyncIOMotorDatabase, bucket_keys: list[str]) -> None:
    if bucket_keys:
        await db.auth_rate_limits.delete_many({"bucket_key": {"$in": bucket_keys}})


async def enforce_request_rate(
    db: AsyncIOMotorDatabase,
    bucket_key: str,
    max_requests: int = 5,
    window_minutes: int = 15,
) -> None:
    """Generic sliding/fixed request throttle for forgot-password and registration endpoints."""
    now = _utcnow()
    expires_at = now + timedelta(minutes=window_minutes)
    existing = await db.auth_rate_limits.find_one({"bucket_key": bucket_key})
    window_start = _ensure_aware(existing.get("window_start")) if existing else None

    if existing and window_start and (now - window_start) <= timedelta(minutes=window_minutes):
        if int(existing.get("attempts", 0)) >= max_requests:
            retry_after = max(1, int((window_start + timedelta(minutes=window_minutes) - now).total_seconds()))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please wait before retrying.",
                headers={"Retry-After": str(retry_after)},
            )
        await db.auth_rate_limits.update_one(
            {"bucket_key": bucket_key},
            {"$inc": {"attempts": 1}, "$set": {"expires_at": expires_at}},
        )
    else:
        await db.auth_rate_limits.update_one(
            {"bucket_key": bucket_key},
            {
                "$set": {
                    "bucket_key": bucket_key,
                    "attempts": 1,
                    "window_start": now,
                    "blocked_until": None,
                    "expires_at": expires_at,
                }
            },
            upsert=True,
        )
