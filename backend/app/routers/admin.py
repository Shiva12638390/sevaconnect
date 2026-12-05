from fastapi import APIRouter, Depends, Query
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.dependencies import get_db, require_roles
from app.models.schemas import oid_str

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/audit-logs")
async def list_audit_logs(
    action: str | None = Query(default=None),
    resource_type: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    query: dict = {}
    if action:
        query["action"] = action.strip()
    if resource_type:
        query["resource_type"] = resource_type.strip()

    docs = await db.audit_logs.find(query).sort("created_at", -1).to_list(length=limit)
    items = [
        {
            "id": oid_str(d["_id"]),
            "actor_id": d.get("actor_id"),
            "actor_role": d.get("actor_role"),
            "action": d.get("action"),
            "resource_type": d.get("resource_type"),
            "resource_id": d.get("resource_id"),
            "details": d.get("details", {}),
            "ip_address": d.get("ip_address"),
            "created_at": d.get("created_at"),
        }
        for d in docs
    ]
    return {"items": items, "total": len(items)}
