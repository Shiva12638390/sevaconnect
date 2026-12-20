from typing import Optional
import certifi
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo import ASCENDING, DESCENDING, GEOSPHERE

from app.config import get_settings

_client: Optional[AsyncIOMotorClient] = None
_db: Optional[AsyncIOMotorDatabase] = None


def create_mongo_client(uri: str) -> AsyncIOMotorClient:
    kwargs: dict = {"serverSelectionTimeoutMS": 10000, "tz_aware": True}
    if uri.startswith("mongodb+srv://") or "tls=true" in uri.lower() or "ssl=true" in uri.lower():
        kwargs["tlsCAFile"] = certifi.where()
    return AsyncIOMotorClient(uri, **kwargs)


async def connect_to_mongo() -> AsyncIOMotorDatabase:
    global _client, _db
    settings = get_settings()
    if not settings.MONGODB_URI:
        raise RuntimeError(
            "MONGODB_URI is not configured in backend/.env. "
            "Please add your MongoDB Atlas URI to backend/.env before starting the server."
        )
    _client = create_mongo_client(settings.MONGODB_URI)
    _db = _client[settings.MONGODB_DB_NAME]
    await init_indexes(_db)
    return _db


async def close_mongo_connection() -> None:
    global _client, _db
    if _client is not None:
        _client.close()
    _client = None
    _db = None


def get_database() -> AsyncIOMotorDatabase:
    if _db is None:
        raise RuntimeError("Database connection is not initialized.")
    return _db


async def init_indexes(db: AsyncIOMotorDatabase) -> None:
    # users
    await db.users.create_index([("email", ASCENDING)], unique=True)
    await db.users.create_index([("google_sub", ASCENDING)], unique=True, sparse=True)
    await db.users.create_index([("location", GEOSPHERE)])
    await db.users.create_index([("role", ASCENDING), ("status", ASCENDING)])
    await db.users.create_index([("skills", ASCENDING)])
    await db.users.create_index([("bookmarked_event_ids", ASCENDING)])

    # refresh_tokens
    await db.refresh_tokens.create_index([("jti", ASCENDING)], unique=True)
    await db.refresh_tokens.create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)
    await db.refresh_tokens.create_index([("user_id", ASCENDING)])

    # password_reset_tokens
    await db.password_reset_tokens.create_index([("token_hash", ASCENDING)], unique=True)
    await db.password_reset_tokens.create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)

    # auth_rate_limits
    await db.auth_rate_limits.create_index([("bucket_key", ASCENDING)], unique=True)
    await db.auth_rate_limits.create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)

    # events
    await db.events.create_index([("location", GEOSPHERE)])
    await db.events.create_index([("status", ASCENDING), ("start_at", ASCENDING)])
    await db.events.create_index([("status", ASCENDING), ("end_at", ASCENDING)])
    await db.events.create_index([("start_at", ASCENDING), ("end_at", ASCENDING)])
    await db.events.create_index([("cause", ASCENDING)])
    await db.events.create_index([("coordinator_ids", ASCENDING)])

    # shifts
    await db.shifts.create_index([("event_id", ASCENDING), ("start_at", ASCENDING)])
    await db.shifts.create_index([("event_id", ASCENDING), ("status", ASCENDING)])
    await db.shifts.create_index([("assigned_volunteer_ids", ASCENDING)])

    # applications
    await db.applications.create_index([("event_id", ASCENDING), ("volunteer_id", ASCENDING)], unique=True)
    await db.applications.create_index([("volunteer_id", ASCENDING), ("status", ASCENDING)])

    # attendance & qr_scans & used_qr_jtis
    await db.attendance.create_index([("event_id", ASCENDING), ("volunteer_id", ASCENDING)])
    await db.attendance.create_index([("volunteer_id", ASCENDING), ("approval_status", ASCENDING)])
    await db.attendance.create_index([("event_id", ASCENDING), ("check_in_at", DESCENDING)])
    await db.attendance.create_index([("volunteer_id", ASCENDING), ("event_id", ASCENDING), ("check_in_at", ASCENDING)])
    await db.attendance.create_index([("volunteer_id", ASCENDING), ("check_in_at", ASCENDING), ("check_out_at", ASCENDING)])
    await db.qr_scans.create_index([("scanned_at", DESCENDING)])
    await db.qr_scans.create_index([("target_user_id", ASCENDING), ("scanned_at", DESCENDING)])
    await db.qr_scans.create_index([("event_id", ASCENDING), ("scanned_at", DESCENDING)])
    await db.used_qr_jtis.create_index([("jti_key", ASCENDING)], unique=True)
    await db.used_qr_jtis.create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)

    # notifications & push
    await db.notifications.create_index([("user_id", ASCENDING), ("read", ASCENDING), ("created_at", DESCENDING)])
    await db.push_subscriptions.create_index([("endpoint", ASCENDING)], unique=True)
    await db.push_subscriptions.create_index([("user_id", ASCENDING)])

    # audit_logs & outbox
    await db.audit_logs.create_index([("created_at", DESCENDING)])
    await db.audit_logs.create_index([("action", ASCENDING), ("created_at", DESCENDING)])
    await db.audit_logs.create_index([("resource_type", ASCENDING), ("resource_id", ASCENDING)])
    await db.message_outbox.create_index([("created_at", DESCENDING)])
    await db.message_outbox.create_index([("channel", ASCENDING), ("delivery_status", ASCENDING)])

    # Phase 4: reminder_deliveries, announcements, ws_tickets, event_messages, emergency_callouts, feedback
    await db.reminder_deliveries.create_index(
        [("shift_id", ASCENDING), ("volunteer_id", ASCENDING), ("reminder_type", ASCENDING), ("channel", ASCENDING)],
        unique=True,
    )
    await db.reminder_deliveries.create_index([("status", ASCENDING), ("next_retry_at", ASCENDING)])
    await db.announcements.create_index([("scope", ASCENDING), ("event_id", ASCENDING), ("created_at", DESCENDING)])
    await db.ws_tickets.create_index([("ticket_hash", ASCENDING)], unique=True)
    await db.ws_tickets.create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)
    await db.event_messages.create_index([("event_id", ASCENDING), ("created_at", DESCENDING)])
    await db.emergency_callouts.create_index([("location", GEOSPHERE)])
    await db.emergency_callouts.create_index([("created_at", DESCENDING)])
    await db.feedback.create_index([("event_id", ASCENDING), ("volunteer_id", ASCENDING)], unique=True)
