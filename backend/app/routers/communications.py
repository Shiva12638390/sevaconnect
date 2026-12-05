import html
import re
import secrets
from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, Query, Request, WebSocket, WebSocketDisconnect, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument

from app.database import get_database
from app.dependencies import (
    assert_event_staff,
    get_coordinator_event_ids,
    get_current_user,
    get_db,
    require_approved_volunteer,
    require_roles,
)
from app.models.schemas import (
    AnnouncementCreate,
    BulkCommunicationRequest,
    EmergencyCalloutCreate,
    EventMessageCreate,
    oid_str,
    parse_oid,
)
from app.services.audit_service import log_audit
from app.services.geo_service import extract_lat_lng, geocode_fallback, haversine_km, make_geojson_point
from app.services.notification_service import (
    create_notification,
    dispatch_email,
    dispatch_sms,
    dispatch_web_push,
)
from app.services.rate_limit_service import get_client_ip
from app.services.security import sha256_hex, utcnow

router = APIRouter(tags=["communications"])


class EventChatManager:
    def __init__(self) -> None:
        self.rooms: dict[str, set[WebSocket]] = {}

    async def connect(self, event_id: str, ws: WebSocket) -> None:
        await ws.accept()
        self.rooms.setdefault(event_id, set()).add(ws)

    def disconnect(self, event_id: str, ws: WebSocket) -> None:
        if event_id in self.rooms:
            self.rooms[event_id].discard(ws)
            if not self.rooms[event_id]:
                del self.rooms[event_id]

    async def broadcast(self, event_id: str, payload: dict) -> None:
        conns = list(self.rooms.get(event_id, set()))
        for ws in conns:
            try:
                await ws.send_json(payload)
            except Exception:
                self.disconnect(event_id, ws)


chat_manager = EventChatManager()


async def _assert_event_chat_member(db: AsyncIOMotorDatabase, user: dict, ev_oid) -> dict:
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    role = user.get("role")
    if role == "admin":
        return event_doc
    if role == "coordinator":
        if user["_id"] in event_doc.get("coordinator_ids", []) or event_doc.get("created_by") == user["_id"]:
            return event_doc
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Coordinator not assigned to this event.")
    if role == "volunteer" and user.get("status") == "approved":
        app = await db.applications.find_one({"event_id": ev_oid, "volunteer_id": user["_id"], "status": "approved"})
        shift = await db.shifts.find_one({"event_id": ev_oid, "assigned_volunteer_ids": user["_id"]})
        if app or shift:
            return event_doc
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only approved event members can access event chat.")


def _serialize_announcement(doc: dict) -> dict:
    return {
        "id": oid_str(doc["_id"]),
        "title": doc.get("title", ""),
        "body": doc.get("body", ""),
        "scope": doc.get("scope", "global"),
        "event_id": oid_str(doc["event_id"]) if doc.get("event_id") else None,
        "target_role": doc.get("target_role", "all"),
        "pinned": bool(doc.get("pinned", False)),
        "author_name": doc.get("author_name", "NGO Staff"),
        "created_at": doc.get("created_at"),
    }


@router.get("/api/announcements")
async def list_announcements(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    role = current_user["role"]
    if role == "admin":
        docs = await db.announcements.find({}).sort([("pinned", -1), ("created_at", -1)]).to_list(length=100)
    elif role == "coordinator":
        assigned_evs = await get_coordinator_event_ids(db, current_user["_id"])
        docs = await db.announcements.find(
            {
                "$or": [
                    {"scope": "global", "target_role": {"$in": ["all", "coordinator"]}},
                    {"scope": "event", "event_id": {"$in": assigned_evs}},
                ]
            }
        ).sort([("pinned", -1), ("created_at", -1)]).to_list(length=100)
    else:
        apps = await db.applications.find(
            {"volunteer_id": current_user["_id"], "status": "approved"},
            {"event_id": 1},
        ).to_list(length=200)
        ev_ids = [a["event_id"] for a in apps]
        docs = await db.announcements.find(
            {
                "$or": [
                    {"scope": "global", "target_role": {"$in": ["all", "volunteer"]}},
                    {"scope": "event", "event_id": {"$in": ev_ids}},
                ]
            }
        ).sort([("pinned", -1), ("created_at", -1)]).to_list(length=100)

    return {"items": [_serialize_announcement(d) for d in docs], "total": len(docs)}


@router.post("/api/announcements", status_code=status.HTTP_201_CREATED)
async def create_announcement(
    payload: AnnouncementCreate,
    request: Request,
    staff: dict = Depends(require_roles("admin", "coordinator")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = None
    if staff["role"] == "coordinator":
        if payload.scope != "event" or not payload.event_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Coordinators can only post event-scoped announcements for their assigned events.",
            )
        ev_oid = parse_oid(payload.event_id)
        if not ev_oid:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid event_id.")
        event_doc = await db.events.find_one({"_id": ev_oid})
        if not event_doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
        assert_event_staff(staff, event_doc)
    elif payload.scope == "event":
        if not payload.event_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="event_id is required for event-scoped announcements.")
        ev_oid = parse_oid(payload.event_id)
        if not ev_oid or not await db.events.find_one({"_id": ev_oid}):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")

    now = utcnow()
    doc = {
        "title": payload.title.strip(),
        "body": payload.body.strip(),
        "scope": payload.scope,
        "event_id": ev_oid,
        "target_role": payload.target_role,
        "pinned": payload.pinned,
        "author_name": staff.get("full_name", "NGO Staff"),
        "created_by": staff["_id"],
        "created_at": now,
    }
    res = await db.announcements.insert_one(doc)
    doc["_id"] = res.inserted_id
    await log_audit(
        db,
        actor_id=oid_str(staff["_id"]),
        actor_role=staff["role"],
        action="announcement_created",
        resource_type="announcement",
        resource_id=oid_str(doc["_id"]),
        details={"scope": payload.scope, "event_id": payload.event_id},
        ip_address=get_client_ip(request),
    )
    return _serialize_announcement(doc)


@router.get("/api/events/{event_id}/messages")
async def list_event_messages(
    event_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    await _assert_event_chat_member(db, current_user, ev_oid)

    docs = await db.event_messages.find({"event_id": ev_oid}).sort("created_at", 1).to_list(length=200)
    items = [
        {
            "id": oid_str(m["_id"]),
            "event_id": event_id,
            "sender_id": oid_str(m["sender_id"]),
            "sender_name": m.get("sender_name", ""),
            "sender_role": m.get("sender_role", ""),
            "content": m.get("content", ""),
            "created_at": m.get("created_at"),
        }
        for m in docs
    ]
    return {"items": items, "total": len(items)}


@router.post("/api/events/{event_id}/messages", status_code=status.HTTP_201_CREATED)
async def post_event_message(
    event_id: str,
    payload: EventMessageCreate,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    await _assert_event_chat_member(db, current_user, ev_oid)

    now = utcnow()
    safe_content = html.escape(payload.content.strip())
    doc = {
        "event_id": ev_oid,
        "sender_id": current_user["_id"],
        "sender_name": current_user.get("full_name", "Member"),
        "sender_role": current_user.get("role", "volunteer"),
        "content": safe_content,
        "created_at": now,
    }
    res = await db.event_messages.insert_one(doc)
    out = {
        "id": oid_str(res.inserted_id),
        "event_id": event_id,
        "sender_id": oid_str(current_user["_id"]),
        "sender_name": doc["sender_name"],
        "sender_role": doc["sender_role"],
        "content": doc["content"],
        "created_at": now.isoformat(),
    }
    await chat_manager.broadcast(event_id, out)
    return out


@router.post("/api/events/{event_id}/chat/ws-ticket")
async def create_ws_ticket(
    event_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    await _assert_event_chat_member(db, current_user, ev_oid)

    raw_ticket = secrets.token_urlsafe(32)
    now = utcnow()
    await db.ws_tickets.insert_one(
        {
            "ticket_hash": sha256_hex(raw_ticket),
            "user_id": current_user["_id"],
            "event_id": ev_oid,
            "used": False,
            "expires_at": now + timedelta(seconds=30),
            "created_at": now,
        }
    )
    return {"ticket": raw_ticket, "expires_in_seconds": 30}


@router.websocket("/ws/events/{event_id}/chat")
async def event_chat_ws(
    websocket: WebSocket,
    event_id: str,
    ticket: str | None = Query(default=None),
    token: str | None = Query(default=None),
):
    db = get_database()
    # Explicitly reject reusable JWT passed in query URL
    if token or not ticket:
        await websocket.close(code=4401)
        return

    ev_oid = parse_oid(event_id)
    if not ev_oid:
        await websocket.close(code=4404)
        return

    now = utcnow()
    ticket_doc = await db.ws_tickets.find_one_and_update(
        {
            "ticket_hash": sha256_hex(ticket),
            "event_id": ev_oid,
            "used": False,
            "expires_at": {"$gt": now},
        },
        {"$set": {"used": True, "used_at": now}},
        return_document=ReturnDocument.AFTER,
    )
    if not ticket_doc:
        await websocket.close(code=4401)
        return

    user = await db.users.find_one({"_id": ticket_doc["user_id"]})
    if not user or user.get("status") == "suspended":
        await websocket.close(code=4401)
        return

    try:
        await _assert_event_chat_member(db, user, ev_oid)
    except HTTPException:
        await websocket.close(code=4403)
        return

    await chat_manager.connect(event_id, websocket)
    try:
        while True:
            data = await websocket.receive_json()
            raw_content = str(data.get("content", "")).strip()
            if not raw_content or len(raw_content) > 2000:
                await websocket.send_json({"error": "Message must be 1 to 2000 characters."})
                continue

            # Re-verify user hasn't been suspended mid-session
            latest_user = await db.users.find_one({"_id": user["_id"]}, {"status": 1})
            if not latest_user or latest_user.get("status") == "suspended":
                await websocket.close(code=4403)
                break

            msg_time = utcnow()
            safe_content = html.escape(raw_content)
            msg_doc = {
                "event_id": ev_oid,
                "sender_id": user["_id"],
                "sender_name": user.get("full_name", "Member"),
                "sender_role": user.get("role", "volunteer"),
                "content": safe_content,
                "created_at": msg_time,
            }
            res = await db.event_messages.insert_one(msg_doc)
            await chat_manager.broadcast(
                event_id,
                {
                    "id": oid_str(res.inserted_id),
                    "event_id": event_id,
                    "sender_id": oid_str(user["_id"]),
                    "sender_name": msg_doc["sender_name"],
                    "sender_role": msg_doc["sender_role"],
                    "content": safe_content,
                    "created_at": msg_time.isoformat(),
                },
            )
    except WebSocketDisconnect:
        chat_manager.disconnect(event_id, websocket)
    except Exception:
        chat_manager.disconnect(event_id, websocket)


@router.post("/api/communications/bulk")
async def send_bulk_communication(
    payload: BulkCommunicationRequest,
    request: Request,
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    query: dict = {}
    if payload.role:
        query["role"] = payload.role
    if payload.status_filter:
        query["status"] = payload.status_filter
    if payload.city:
        query["city"] = {"$regex": re.escape(payload.city.strip()), "$options": "i"}
    if payload.skill:
        query["skills"] = payload.skill.strip().lower()
    if payload.event_id:
        ev_oid = parse_oid(payload.event_id)
        if not ev_oid:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid event_id.")
        apps = await db.applications.find({"event_id": ev_oid, "status": "approved"}).to_list(length=1000)
        query["_id"] = {"$in": [a["volunteer_id"] for a in apps]}

    recipients = await db.users.find(query).to_list(length=1000)
    sent_counts = {"recipients": len(recipients), "email": 0, "sms": 0, "in_app": 0}
    for u in recipients:
        if "email" in payload.channels and u.get("email"):
            if await dispatch_email(db, recipient=u["email"], subject=payload.subject, body=payload.body):
                sent_counts["email"] += 1
        if "sms" in payload.channels and u.get("phone"):
            if await dispatch_sms(db, recipient_phone=u["phone"], body=f"{payload.subject}: {payload.body}"):
                sent_counts["sms"] += 1
        if "in_app" in payload.channels:
            await create_notification(
                db,
                u["_id"],
                notif_type="bulk_message",
                title=payload.subject,
                body=payload.body[:300],
                link="/dashboard",
                channels=payload.channels,
            )
            sent_counts["in_app"] += 1

    await log_audit(
        db,
        actor_id=oid_str(admin_user["_id"]),
        actor_role="admin",
        action="bulk_communication_sent",
        resource_type="communication",
        details=sent_counts,
        ip_address=get_client_ip(request),
    )
    return sent_counts


@router.post("/api/communications/emergency-callout", status_code=status.HTTP_201_CREATED)
async def create_emergency_callout(
    payload: EmergencyCalloutCreate,
    request: Request,
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    lat, lng = payload.lat, payload.lng
    if lat is None or lng is None:
        geo = geocode_fallback(payload.city, payload.pincode)
        if not geo:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Provide coordinates or a valid city/pincode for nearby emergency broadcast.",
            )
        lat, lng = geo[0], geo[1]

    req_skills = {s.strip().lower() for s in payload.required_skills if s.strip()}
    vols = await db.users.find({"role": "volunteer", "status": "approved", "location": {"$exists": True}}).to_list(length=1000)

    notified_ids = []
    for vol in vols:
        coords = extract_lat_lng(vol.get("location"))
        if not coords:
            continue
        dist = haversine_km(lat, lng, coords[0], coords[1])
        if dist > payload.radius_km:
            continue
        if req_skills:
            vol_skills = {s.strip().lower() for s in vol.get("skills", [])}
            if not (req_skills & vol_skills):
                continue

        notified_ids.append(vol["_id"])
        title = f"[{payload.urgency.upper()} CALL-OUT • {dist} km] {payload.title}"
        await create_notification(
            db,
            vol["_id"],
            notif_type="emergency_callout",
            title=title,
            body=payload.message,
            link="/communications",
            channels=["in_app", "email", "sms", "push"],
        )
        if vol.get("email"):
            await dispatch_email(db, recipient=vol["email"], subject=title, body=payload.message)
        if vol.get("phone"):
            await dispatch_sms(db, recipient_phone=vol["phone"], body=f"{title} — {payload.message}")
        await dispatch_web_push(db, user_id=vol["_id"], title=title, body=payload.message, url="/communications")

    now = utcnow()
    callout_doc = {
        "event_id": parse_oid(payload.event_id) if payload.event_id else None,
        "title": payload.title.strip(),
        "message": payload.message.strip(),
        "urgency": payload.urgency,
        "location": make_geojson_point(lat, lng),
        "radius_km": payload.radius_km,
        "required_skills": sorted(req_skills),
        "notified_volunteer_ids": notified_ids,
        "responded_volunteer_ids": [],
        "created_by": admin_user["_id"],
        "created_at": now,
    }
    res = await db.emergency_callouts.insert_one(callout_doc)
    await log_audit(
        db,
        actor_id=oid_str(admin_user["_id"]),
        actor_role="admin",
        action="emergency_callout_broadcast",
        resource_type="emergency_callout",
        resource_id=oid_str(res.inserted_id),
        details={"notified_count": len(notified_ids), "radius_km": payload.radius_km},
        ip_address=get_client_ip(request),
    )
    return {
        "id": oid_str(res.inserted_id),
        "title": callout_doc["title"],
        "urgency": callout_doc["urgency"],
        "radius_km": callout_doc["radius_km"],
        "notified_count": len(notified_ids),
        "responded_count": 0,
        "created_at": now,
    }


@router.get("/api/communications/emergency-callouts")
async def list_emergency_callouts(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    docs = await db.emergency_callouts.find({}).sort("created_at", -1).to_list(length=50)
    items = []
    for d in docs:
        responded = d.get("responded_volunteer_ids", [])
        items.append(
            {
                "id": oid_str(d["_id"]),
                "title": d.get("title", ""),
                "message": d.get("message", ""),
                "urgency": d.get("urgency", "high"),
                "radius_km": d.get("radius_km", 25),
                "required_skills": d.get("required_skills", []),
                "notified_count": len(d.get("notified_volunteer_ids", [])),
                "responded_count": len(responded),
                "user_responded": current_user["_id"] in responded,
                "created_at": d.get("created_at"),
            }
        )
    return {"items": items, "total": len(items)}


@router.post("/api/communications/emergency-callouts/{callout_id}/respond")
async def respond_emergency_callout(
    callout_id: str,
    volunteer: dict = Depends(require_approved_volunteer),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    c_oid = parse_oid(callout_id)
    if not c_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency call-out not found.")
    updated = await db.emergency_callouts.find_one_and_update(
        {"_id": c_oid},
        {"$addToSet": {"responded_volunteer_ids": volunteer["_id"]}},
        return_document=ReturnDocument.AFTER,
    )
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency call-out not found.")

    if updated.get("created_by"):
        await create_notification(
            db,
            updated["created_by"],
            notif_type="emergency_response",
            title=f"Volunteer Responded: {volunteer.get('full_name')}",
            body=f"{volunteer.get('full_name')} confirmed availability for '{updated['title']}'.",
            link="/communications",
        )
    return {"message": "Response recorded! Coordinator/Admin has been notified.", "responded_count": len(updated.get("responded_volunteer_ids", []))}
