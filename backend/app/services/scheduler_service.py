from datetime import datetime, timedelta, timezone
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.services.audit_service import log_audit
from app.services.notification_service import create_notification

_scheduler: AsyncIOScheduler | None = None


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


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

    # Mark ended open/full events completed so their self check-in QR window closes
    ev_res = await db.events.update_many(
        {"status": {"$in": ["open", "full"]}, "end_at": {"$lt": now - timedelta(minutes=30)}},
        {"$set": {"status": "completed", "updated_at": now}},
    )
    return {"rotated_qrs": rotated_count, "completed_events": ev_res.modified_count}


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
    scheduler.start()
    _scheduler = scheduler
    return scheduler


def stop_scheduler() -> None:
    global _scheduler
    if _scheduler is not None:
        _scheduler.shutdown(wait=False)
    _scheduler = None
