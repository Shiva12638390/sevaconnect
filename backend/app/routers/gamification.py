from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo.errors import DuplicateKeyError

from app.dependencies import get_current_user, get_db, require_approved_volunteer
from app.models.schemas import FeedbackCreate, oid_str, parse_oid
from app.services.badge_service import BADGE_CATALOG, evaluate_volunteer_badges
from app.services.rate_limit_service import get_client_ip
from app.services.security import utcnow

router = APIRouter(tags=["gamification"])


@router.get("/api/gamification/me")
async def get_my_gamification(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    if current_user["role"] == "volunteer" and current_user.get("status") == "approved":
        await evaluate_volunteer_badges(db, current_user["_id"])
        current_user = await db.users.find_one({"_id": current_user["_id"]})

    earned = current_user.get("badges", [])
    earned_keys = {b.get("key") for b in earned}
    hours = float(current_user.get("total_verified_hours", 0.0))
    events_done = int(current_user.get("events_completed", 0))
    skills_len = len(current_user.get("skills", []))

    milestones = []
    for spec in BADGE_CATALOG:
        current_val = hours if spec["threshold_type"] == "hours" else (events_done if spec["threshold_type"] == "events" else skills_len)
        milestones.append(
            {
                **spec,
                "earned": spec["key"] in earned_keys,
                "current_value": current_val,
                "progress_pct": min(100, int((current_val / max(1, spec["threshold"])) * 100)),
            }
        )

    return {
        "total_verified_hours": hours,
        "events_completed": events_done,
        "badges": earned,
        "milestones": milestones,
    }


@router.get("/api/gamification/leaderboard")
async def get_leaderboard(
    city: str | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    query: dict = {"role": "volunteer", "status": "approved"}
    if city:
        query["city"] = city.strip()

    vols = (
        await db.users.find(query)
        .sort([("total_verified_hours", -1), ("events_completed", -1)])
        .to_list(length=limit)
    )
    items = [
        {
            "rank": idx,
            "id": oid_str(v["_id"]),
            "full_name": v.get("full_name", ""),
            "city": v.get("city", ""),
            "total_verified_hours": float(v.get("total_verified_hours", 0.0)),
            "events_completed": int(v.get("events_completed", 0)),
            "badge_count": len(v.get("badges", [])),
        }
        for idx, v in enumerate(vols, start=1)
    ]
    return {"items": items, "total": len(items)}


@router.post("/api/events/{event_id}/feedback", status_code=status.HTTP_201_CREATED)
async def submit_event_feedback(
    event_id: str,
    payload: FeedbackCreate,
    request: Request,
    volunteer: dict = Depends(require_approved_volunteer),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")

    approved_app = await db.applications.find_one(
        {"event_id": ev_oid, "volunteer_id": volunteer["_id"], "status": "approved"}
    )
    att = await db.attendance.find_one({"event_id": ev_oid, "volunteer_id": volunteer["_id"]})
    if not (approved_app or att):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only participating volunteers for this event can submit feedback.",
        )

    existing_fb = await db.feedback.find_one({"event_id": ev_oid, "volunteer_id": volunteer["_id"]})
    if existing_fb:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Feedback already submitted for this event.")

    doc = {
        "event_id": ev_oid,
        "volunteer_id": volunteer["_id"],
        "volunteer_name": volunteer.get("full_name", ""),
        "rating": payload.rating,
        "organization_rating": payload.organization_rating,
        "safety_rating": payload.safety_rating,
        "comment": payload.comment.strip(),
        "anonymous": payload.anonymous,
        "created_at": utcnow(),
    }
    try:
        res = await db.feedback.insert_one(doc)
        doc["_id"] = res.inserted_id
    except DuplicateKeyError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Feedback already submitted for this event.") from exc

    return {"id": oid_str(doc["_id"]), "message": "Thank you for your feedback!"}


@router.get("/api/events/{event_id}/feedback")
async def get_event_feedback(
    event_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")

    rows = await db.feedback.find({"event_id": ev_oid}).sort("created_at", -1).to_list(length=500)
    count = len(rows)
    avg_rating = round(sum(r["rating"] for r in rows) / count, 2) if count else 0.0
    avg_org = round(sum(r["organization_rating"] for r in rows) / count, 2) if count else 0.0
    avg_safety = round(sum(r["safety_rating"] for r in rows) / count, 2) if count else 0.0
    dist = {str(star): sum(1 for r in rows if r["rating"] == star) for star in range(1, 6)}

    # Strict comment restriction: ONLY Admin or assigned Event Coordinator sees raw comments
    is_admin = current_user["role"] == "admin"
    is_assigned_coord = current_user["role"] == "coordinator" and (
        current_user["_id"] in event_doc.get("coordinator_ids", []) or event_doc.get("created_by") == current_user["_id"]
    )

    comments = []
    if is_admin or is_assigned_coord:
        for r in rows:
            if not r.get("comment"):
                continue
            show_author = is_admin and not r.get("anonymous")
            comments.append(
                {
                    "id": oid_str(r["_id"]),
                    "author": r.get("volunteer_name", "Volunteer") if show_author else "Anonymous Volunteer",
                    "rating": r["rating"],
                    "comment": r["comment"],
                    "anonymous": bool(r.get("anonymous", False)),
                    "created_at": r.get("created_at"),
                }
            )

    return {
        "event_id": event_id,
        "rating_count": count,
        "average_rating": avg_rating,
        "avg_organization": avg_org,
        "avg_safety": avg_safety,
        "distribution": dist,
        "comments": comments,
        "comments_restricted": not (is_admin or is_assigned_coord),
    }
