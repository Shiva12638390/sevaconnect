from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.dependencies import get_current_user, get_db, require_roles
from app.models.schemas import PushSubscriptionCreate, PushSubscriptionDelete, oid_str, parse_oid
from app.services.security import utcnow

router = APIRouter(tags=["notifications"])


@router.post("/api/notifications/push-subscribe", status_code=status.HTTP_201_CREATED)
async def subscribe_push(
    payload: PushSubscriptionCreate,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    await db.push_subscriptions.update_one(
        {"endpoint": payload.endpoint},
        {
            "$set": {
                "user_id": current_user["_id"],
                "endpoint": payload.endpoint,
                "keys": payload.keys.model_dump(),
                "updated_at": utcnow(),
            },
            "$setOnInsert": {"created_at": utcnow()},
        },
        upsert=True,
    )
    return {"message": "Push subscription saved."}


@router.delete("/api/notifications/push-subscribe")
async def unsubscribe_push(
    payload: PushSubscriptionDelete,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    await db.push_subscriptions.delete_one(
        {"endpoint": payload.endpoint, "user_id": current_user["_id"]}
    )
    return {"message": "Push subscription removed."}


@router.get("/api/notifications")
async def list_notifications(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    docs = (
        await db.notifications.find({"user_id": current_user["_id"]})
        .sort("created_at", -1)
        .to_list(length=100)
    )
    unread = sum(1 for d in docs if not d.get("read"))
    items = [
        {
            "id": oid_str(d["_id"]),
            "type": d.get("type", "info"),
            "title": d.get("title", ""),
            "body": d.get("body", ""),
            "link": d.get("link"),
            "read": bool(d.get("read")),
            "channels": d.get("channels", []),
            "created_at": d.get("created_at"),
        }
        for d in docs
    ]
    return {"items": items, "unread_count": unread}


@router.patch("/api/notifications/{notif_id}/read")
async def mark_notification_read(
    notif_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    n_oid = parse_oid(notif_id)
    if not n_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    res = await db.notifications.update_one(
        {"_id": n_oid, "user_id": current_user["_id"]},
        {"$set": {"read": True}},
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    return {"message": "Notification marked as read."}


@router.post("/api/notifications/read-all")
async def mark_all_read(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    await db.notifications.update_many({"user_id": current_user["_id"], "read": False}, {"$set": {"read": True}})
    return {"message": "All notifications marked as read."}


@router.get("/api/admin/outbox")
async def list_outbox(
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    docs = await db.message_outbox.find({}).sort("created_at", -1).to_list(length=100)
    items = [
        {
            "id": oid_str(d["_id"]),
            "channel": d.get("channel"),
            "recipient": d.get("recipient"),
            "subject": d.get("subject"),
            "body": d.get("body"),
            "delivery_status": d.get("delivery_status"),
            "error": d.get("error"),
            "created_at": d.get("created_at"),
        }
        for d in docs
    ]
    return {"items": items, "total": len(items)}
