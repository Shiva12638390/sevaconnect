from typing import Any
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.services.time_service import utcnow


async def log_audit(
    db: AsyncIOMotorDatabase,
    *,
    actor_id: str | None,
    actor_role: str | None,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    details: dict[str, Any] | None = None,
    before_value: dict[str, Any] | None = None,
    after_value: dict[str, Any] | None = None,
    ip_address: str | None = None,
) -> None:
    await db.audit_logs.insert_one(
        {
            "actor_id": actor_id,
            "actor_role": actor_role,
            "action": action,
            "resource_type": resource_type,
            "resource_id": resource_id,
            "details": details or {},
            "before_value": before_value,
            "after_value": after_value,
            "ip_address": ip_address,
            "created_at": utcnow(),
        }
    )
