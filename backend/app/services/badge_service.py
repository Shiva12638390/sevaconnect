from datetime import datetime, timezone
from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.services.notification_service import create_notification

BADGE_CATALOG = [
    {
        "key": "first_shift",
        "title": "First Step Hero",
        "title_hi": "प्रथम सेवा नायक",
        "description": "Completed your first verified volunteer event.",
        "threshold_type": "events",
        "threshold": 1,
    },
    {
        "key": "hours_10",
        "title": "10-Hour Contributor",
        "title_hi": "10 घंटे सेवा सम्मान",
        "description": "Logged 10+ verified volunteer service hours.",
        "threshold_type": "hours",
        "threshold": 10,
    },
    {
        "key": "hours_50",
        "title": "50-Hour Champion",
        "title_hi": "50 घंटे सेवा चैंपियन",
        "description": "Logged 50+ verified volunteer service hours.",
        "threshold_type": "hours",
        "threshold": 50,
    },
    {
        "key": "hours_100",
        "title": "Century Impact Legend",
        "title_hi": "100 घंटे शतक सम्मान",
        "description": "Logged 100+ verified volunteer service hours.",
        "threshold_type": "hours",
        "threshold": 100,
    },
    {
        "key": "events_5",
        "title": "Community Pillar",
        "title_hi": "समुदाय स्तंभ",
        "description": "Completed 5+ verified volunteer events.",
        "threshold_type": "events",
        "threshold": 5,
    },
    {
        "key": "multi_skill",
        "title": "Multi-Skill Responder",
        "title_hi": "बहु-कौशल सहयोगी",
        "description": "Verified volunteer with 3+ active field skills.",
        "threshold_type": "skills",
        "threshold": 3,
    },
]


async def evaluate_volunteer_badges(db: AsyncIOMotorDatabase, volunteer_oid: ObjectId) -> list[dict]:
    user = await db.users.find_one({"_id": volunteer_oid})
    if not user:
        return []

    hours = float(user.get("total_verified_hours", 0.0))
    events_done = int(user.get("events_completed", 0))
    skills_count = len(user.get("skills", []))
    existing_keys = {b.get("key") for b in user.get("badges", [])}

    newly_awarded: list[dict] = []
    now = datetime.now(timezone.utc)
    for spec in BADGE_CATALOG:
        if spec["key"] in existing_keys:
            continue
        earned = False
        if spec["threshold_type"] == "hours" and hours >= spec["threshold"]:
            earned = True
        elif spec["threshold_type"] == "events" and events_done >= spec["threshold"]:
            earned = True
        elif spec["threshold_type"] == "skills" and skills_count >= spec["threshold"] and events_done >= 1:
            earned = True

        if earned:
            badge_doc = {
                "key": spec["key"],
                "title": spec["title"],
                "title_hi": spec["title_hi"],
                "description": spec["description"],
                "awarded_at": now,
            }
            newly_awarded.append(badge_doc)

    if newly_awarded:
        await db.users.update_one(
            {"_id": volunteer_oid},
            {"$push": {"badges": {"$each": newly_awarded}}, "$set": {"updated_at": now}},
        )
        for b in newly_awarded:
            await create_notification(
                db,
                volunteer_oid,
                notif_type="badge_awarded",
                title=f"New Badge Unlocked: {b['title']}",
                body=b["description"],
                link="/badges",
            )
    return newly_awarded
