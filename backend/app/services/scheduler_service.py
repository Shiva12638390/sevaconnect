from datetime import datetime, timedelta, timezone
from typing import Callable, Awaitable
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument

from app.config import get_settings
from app.services.audit_service import log_audit
from app.services.notification_service import (
    create_notification,
    dispatch_email,
    dispatch_sms,
    dispatch_web_push,
)

_scheduler: AsyncIOScheduler | None = None
RETRY_BACKOFF_MINUTES = [5, 15, 45]
MAX_REMINDER_ATTEMPTS = 3


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _ensure_aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


async def run_qr_maintenance_job(db: AsyncIOMotorDatabase) -> dict:
    """Scheduled QR rotation (with grace window) and expired event auto-completion."""
    settings = get_settings()
    now = _utcnow()
    rotate_cutoff = now - timedelta(days=settings.QR_AUTO_ROTATE_DAYS)
    grace_until = now + timedelta(days=settings.QR_ROTATION_GRACE_DAYS)

    candidates = await db.users.find(
        {
            "role": "volunteer",
            "status": "approved",
            "qr_rotated_at": {"$lte": rotate_cutoff},
        }
    ).to_list(length=500)

    rotated_count = 0
    for user in candidates:
        old_ver = int(user.get("qr_version", 1))
        res = await db.users.update_one(
            {"_id": user["_id"], "qr_version": old_ver},
            {
                "$set": {
                    "qr_grace_version": old_ver,
                    "qr_grace_until": grace_until,
                    "qr_version": old_ver + 1,
                    "qr_rotated_at": now,
                    "updated_at": now,
                }
            },
        )
        if res.modified_count:
            rotated_count += 1
            await create_notification(
                db,
                user["_id"],
                notif_type="qr_rotation",
                title="Digital ID QR Rotated",
                body=(
                    f"Your volunteer QR rotated to v{old_ver + 1}. "
                    f"Your previous offline QR remains valid for a {settings.QR_ROTATION_GRACE_DAYS}-day grace period."
                ),
                link="/my-qr",
            )
            await log_audit(
                db,
                actor_id="system",
                actor_role="system",
                action="system_qr_rotation",
                resource_type="user",
                resource_id=str(user["_id"]),
                details={"old_version": old_ver, "new_version": old_ver + 1, "grace_until": grace_until.isoformat()},
            )

    ev_res = await db.events.update_many(
        {"status": {"$in": ["open", "full"]}, "end_at": {"$lt": now - timedelta(minutes=30)}},
        {"$set": {"status": "completed", "updated_at": now}},
    )
    return {"rotated_qrs": rotated_count, "completed_events": ev_res.modified_count}


async def run_shift_reminder_job(
    db: AsyncIOMotorDatabase,
    *,
    email_sender: Callable[..., Awaitable[bool]] = dispatch_email,
    sms_sender: Callable[..., Awaitable[bool]] = dispatch_sms,
) -> dict:
    """Enqueue 24h & 2h shift reminders and process pending deliveries with retry on failure."""
    now = _utcnow()
    windows = [
        ("24h", now, now + timedelta(hours=24)),
        ("2h", now, now + timedelta(hours=2)),
    ]

    enqueued = 0
    for rtype, win_start, win_end in windows:
        shifts = await db.shifts.find({"start_at": {"$gt": win_start, "$lte": win_end}}).to_list(length=500)
        for sh in shifts:
            vol_ids = sh.get("assigned_volunteer_ids", [])
            if not vol_ids:
                continue
            vols = await db.users.find({"_id": {"$in": vol_ids}, "status": "approved"}).to_list(length=500)
            for vol in vols:
                prefs = vol.get("notification_prefs") or {}
                channels = []
                if prefs.get("email", True) and vol.get("email"):
                    channels.append("email")
                if prefs.get("sms", False) and vol.get("phone"):
                    channels.append("sms")
                if prefs.get("push", True):
                    sub_exists = await db.push_subscriptions.find_one({"user_id": vol["_id"]})
                    if sub_exists:
                        channels.append("push")

                for ch in channels:
                    res = await db.reminder_deliveries.update_one(
                        {
                            "shift_id": sh["_id"],
                            "volunteer_id": vol["_id"],
                            "reminder_type": rtype,
                            "channel": ch,
                        },
                        {
                            "$setOnInsert": {
                                "event_id": sh["event_id"],
                                "status": "pending",
                                "attempts": 0,
                                "next_retry_at": now,
                                "locked_until": None,
                                "last_error": None,
                                "sent_at": None,
                                "created_at": now,
                            }
                        },
                        upsert=True,
                    )
                    if res.upserted_id is not None:
                        enqueued += 1

    # Claim and process due deliveries (never mark sent before delivery succeeds)
    sent_count = 0
    retried_count = 0
    failed_perm_count = 0

    for _ in range(200):
        job = await db.reminder_deliveries.find_one_and_update(
            {
                "status": "pending",
                "next_retry_at": {"$lte": now},
                "$or": [{"locked_until": None}, {"locked_until": {"$lt": now}}],
            },
            {"$set": {"locked_until": now + timedelta(minutes=2)}},
            return_document=ReturnDocument.AFTER,
        )
        if not job:
            break

        shift = await db.shifts.find_one({"_id": job["shift_id"]})
        vol = await db.users.find_one({"_id": job["volunteer_id"]})
        event = await db.events.find_one({"_id": job["event_id"]}) if job.get("event_id") else None

        if not shift or not vol or vol.get("status") != "approved":
            await db.reminder_deliveries.update_one(
                {"_id": job["_id"]},
                {"$set": {"status": "failed_permanent", "locked_until": None, "last_error": "Missing shift/volunteer"}},
            )
            failed_perm_count += 1
            continue

        ev_title = event.get("title", "Volunteer Event") if event else "Volunteer Event"
        subject = f"Shift Reminder ({job['reminder_type']}): {shift['title']}"
        body = (
            f"Hi {vol.get('full_name', 'Volunteer')},\n"
            f"Reminder: Your shift '{shift['title']}' for '{ev_title}' starts at "
            f"{_ensure_aware(shift['start_at']).strftime('%Y-%m-%d %H:%M UTC')}."
        )

        ok = False
        err_msg = None
        try:
            if job["channel"] == "email":
                ok = bool(await email_sender(db, recipient=vol["email"], subject=subject, body=body))
            elif job["channel"] == "sms":
                ok = bool(await sms_sender(db, recipient_phone=vol.get("phone", ""), body=body))
            elif job["channel"] == "push":
                ok = (await dispatch_web_push(db, user_id=vol["_id"], title=subject, body=body, url="/shifts")) > 0
        except Exception as exc:
            ok = False
            err_msg = str(exc)[:300]

        if ok:
            await db.reminder_deliveries.update_one(
                {"_id": job["_id"]},
                {"$set": {"status": "sent", "sent_at": _utcnow(), "locked_until": None, "last_error": None}},
            )
            await create_notification(
                db,
                vol["_id"],
                notif_type="shift_reminder",
                title=subject,
                body=body,
                link="/shifts",
                channels=["in_app", job["channel"]],
            )
            sent_count += 1
        else:
            attempts = int(job.get("attempts", 0)) + 1
            if attempts >= MAX_REMINDER_ATTEMPTS:
                await db.reminder_deliveries.update_one(
                    {"_id": job["_id"]},
                    {
                        "$set": {
                            "status": "failed_permanent",
                            "attempts": attempts,
                            "locked_until": None,
                            "last_error": err_msg or "Delivery provider returned failure.",
                        }
                    },
                )
                failed_perm_count += 1
            else:
                backoff_min = RETRY_BACKOFF_MINUTES[min(attempts - 1, len(RETRY_BACKOFF_MINUTES) - 1)]
                await db.reminder_deliveries.update_one(
                    {"_id": job["_id"]},
                    {
                        "$set": {
                            "status": "pending",
                            "attempts": attempts,
                            "next_retry_at": _utcnow() + timedelta(minutes=backoff_min),
                            "locked_until": None,
                            "last_error": err_msg or "Transient delivery failure; scheduled for retry.",
                        }
                    },
                )
                retried_count += 1

    return {
        "enqueued": enqueued,
        "sent": sent_count,
        "retried": retried_count,
        "failed_permanent": failed_perm_count,
    }


def start_scheduler(db: AsyncIOMotorDatabase) -> AsyncIOScheduler:
    global _scheduler
    if _scheduler is not None and _scheduler.running:
        return _scheduler
    scheduler = AsyncIOScheduler(timezone="UTC")
    scheduler.add_job(
        run_qr_maintenance_job,
        "interval",
        hours=1,
        args=[db],
        id="qr_maintenance_job",
        replace_existing=True,
    )
    scheduler.add_job(
        run_shift_reminder_job,
        "interval",
        minutes=5,
        args=[db],
        id="shift_reminder_job",
        replace_existing=True,
    )
    scheduler.start()
    _scheduler = scheduler
    return scheduler


def stop_scheduler() -> None:
    global _scheduler
    if _scheduler is not None:
        _scheduler.shutdown(wait=False)
    _scheduler = None
