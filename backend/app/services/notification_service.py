import json
from datetime import datetime, timezone
from email.message import EmailMessage
from bson import ObjectId
import httpx
from motor.motor_asyncio import AsyncIOMotorDatabase
import aiosmtplib
from pywebpush import WebPushException, webpush

from app.config import get_settings
from app.models.schemas import oid_str
from app.services.geo_service import extract_lat_lng, haversine_km


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


async def create_notification(
    db: AsyncIOMotorDatabase,
    user_id: ObjectId,
    *,
    notif_type: str,
    title: str,
    body: str,
    link: str | None = None,
    channels: list[str] | None = None,
) -> dict:
    doc = {
        "user_id": user_id,
        "type": notif_type,
        "title": title,
        "body": body,
        "link": link,
        "read": False,
        "channels": channels or ["in_app"],
        "created_at": _utcnow(),
    }
    res = await db.notifications.insert_one(doc)
    doc["_id"] = res.inserted_id
    return doc


async def dispatch_email(
    db: AsyncIOMotorDatabase,
    *,
    recipient: str,
    subject: str,
    body: str,
) -> bool:
    settings = get_settings()
    if settings.SMTP_HOST:
        msg = EmailMessage()
        msg["From"] = settings.SMTP_FROM
        msg["To"] = recipient
        msg["Subject"] = subject
        msg.set_content(body)
        try:
            await aiosmtplib.send(
                msg,
                hostname=settings.SMTP_HOST,
                port=settings.SMTP_PORT,
                username=settings.SMTP_USER or None,
                password=settings.SMTP_PASSWORD or None,
                start_tls=True,
                timeout=10,
            )
            await db.message_outbox.insert_one(
                {
                    "channel": "email",
                    "recipient": recipient,
                    "subject": subject,
                    "body": body,
                    "delivery_status": "sent",
                    "error": None,
                    "created_at": _utcnow(),
                }
            )
            return True
        except Exception as exc:
            await db.message_outbox.insert_one(
                {
                    "channel": "email",
                    "recipient": recipient,
                    "subject": subject,
                    "body": body,
                    "delivery_status": "failed",
                    "error": str(exc)[:300],
                    "created_at": _utcnow(),
                }
            )
            return False

    # Dev outbox simulation when SMTP is unconfigured
    await db.message_outbox.insert_one(
        {
            "channel": "email",
            "recipient": recipient,
            "subject": subject,
            "body": body,
            "delivery_status": "simulated",
            "error": None,
            "created_at": _utcnow(),
        }
    )
    return True


async def dispatch_sms(
    db: AsyncIOMotorDatabase,
    *,
    recipient_phone: str,
    body: str,
) -> bool:
    settings = get_settings()
    if not recipient_phone:
        return False
    if settings.SMS_WEBHOOK_URL:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(
                    settings.SMS_WEBHOOK_URL,
                    json={"to": recipient_phone, "body": body},
                )
                resp.raise_for_status()
            await db.message_outbox.insert_one(
                {
                    "channel": "sms",
                    "recipient": recipient_phone,
                    "subject": "SMS Dispatch",
                    "body": body,
                    "delivery_status": "sent",
                    "error": None,
                    "created_at": _utcnow(),
                }
            )
            return True
        except Exception as exc:
            await db.message_outbox.insert_one(
                {
                    "channel": "sms",
                    "recipient": recipient_phone,
                    "subject": "SMS Dispatch",
                    "body": body,
                    "delivery_status": "failed",
                    "error": str(exc)[:300],
                    "created_at": _utcnow(),
                }
            )
            return False

    await db.message_outbox.insert_one(
        {
            "channel": "sms",
            "recipient": recipient_phone,
            "subject": "SMS Dispatch",
            "body": body,
            "delivery_status": "simulated",
            "error": None,
            "created_at": _utcnow(),
        }
    )
    return True


async def dispatch_web_push(
    db: AsyncIOMotorDatabase,
    *,
    user_id: ObjectId,
    title: str,
    body: str,
    url: str = "/",
) -> int:
    settings = get_settings()
    subs = await db.push_subscriptions.find({"user_id": user_id}).to_list(length=20)
    if not subs:
        return 0

    payload = json.dumps({"title": title, "body": body, "url": url})
    delivered = 0

    for sub in subs:
        endpoint = sub["endpoint"]
        if settings.VAPID_PRIVATE_KEY and settings.VAPID_PUBLIC_KEY:
            try:
                webpush(
                    subscription_info={"endpoint": endpoint, "keys": sub.get("keys", {})},
                    data=payload,
                    vapid_private_key=settings.VAPID_PRIVATE_KEY,
                    vapid_claims={"sub": settings.VAPID_SUBJECT},
                )
                delivered += 1
                await db.message_outbox.insert_one(
                    {
                        "channel": "push",
                        "recipient": endpoint[:120],
                        "subject": title,
                        "body": body,
                        "delivery_status": "sent",
                        "error": None,
                        "created_at": _utcnow(),
                    }
                )
            except WebPushException as exc:
                status_code = getattr(getattr(exc, "response", None), "status_code", None)
                if status_code in (404, 410):
                    await db.push_subscriptions.delete_one({"_id": sub["_id"]})
                await db.message_outbox.insert_one(
                    {
                        "channel": "push",
                        "recipient": endpoint[:120],
                        "subject": title,
                        "body": body,
                        "delivery_status": "failed",
                        "error": str(exc)[:300],
                        "created_at": _utcnow(),
                    }
                )
        else:
            delivered += 1
            await db.message_outbox.insert_one(
                {
                    "channel": "push",
                    "recipient": f"user:{oid_str(user_id)}",
                    "subject": title,
                    "body": body,
                    "delivery_status": "simulated",
                    "error": None,
                    "created_at": _utcnow(),
                }
            )
    return delivered


async def notify_nearby_volunteers_for_event(db: AsyncIOMotorDatabase, event_doc: dict) -> int:
    """Alert approved volunteers whose preferred radius covers a newly created open event."""
    ev_coords = extract_lat_lng(event_doc.get("location"))
    if not ev_coords:
        return 0

    volunteers = await db.users.find(
        {"role": "volunteer", "status": "approved", "location": {"$exists": True}}
    ).to_list(length=1000)

    notified = 0
    event_id_str = oid_str(event_doc["_id"])
    ev_title = event_doc.get("title", "New Volunteer Event")
    ev_city = event_doc.get("city", "")

    for vol in volunteers:
        prefs = vol.get("notification_prefs") or {}
        if prefs.get("nearby_alerts", True) is False:
            continue

        vol_coords = extract_lat_lng(vol.get("location"))
        if not vol_coords:
            continue

        dist_km = haversine_km(ev_coords[0], ev_coords[1], vol_coords[0], vol_coords[1])
        pref_radius = float(vol.get("alert_radius_km", 25))
        if dist_km > pref_radius:
            continue

        channels = ["in_app"]
        title = f"Nearby Event ({dist_km} km): {ev_title}"
        body = f"A new {event_doc.get('cause', 'volunteer')} event in {ev_city} needs {event_doc.get('volunteers_needed', 1)} volunteers."
        link = f"/events/{event_id_str}"

        if prefs.get("push", True):
            pushed = await dispatch_web_push(db, user_id=vol["_id"], title=title, body=body, url=link)
            if pushed > 0:
                channels.append("push")

        if prefs.get("email", True) and vol.get("email"):
            await dispatch_email(
                db,
                recipient=vol["email"],
                subject=title,
                body=f"{body}\n\nOpen SevaConnect to view shifts and apply: {link}",
            )
            channels.append("email")

        await create_notification(
            db,
            vol["_id"],
            notif_type="nearby_event",
            title=title,
            body=body,
            link=link,
            channels=channels,
        )
        notified += 1

    return notified
