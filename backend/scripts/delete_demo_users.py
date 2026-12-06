"""Standalone cleanup script to remove seeded demo users and their associated records.

Safe by default: runs in dry-run mode unless --apply is explicitly passed.

Usage (from backend/ with target MONGODB_URI configured):
  # Dry run (reads only; prints what would be removed):
  python -m scripts.delete_demo_users

  # Delete seeded demo user accounts + their private files/tokens/apps/notifications:
  python -m scripts.delete_demo_users --apply

  # Also delete the 8 sample events, shifts, announcements, and attendance:
  python -m scripts.delete_demo_users --apply --include-demo-events
"""
import argparse
import asyncio
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.database import close_mongo_connection, connect_to_mongo
from app.seed import SEEDED_DEMO_EMAILS, SEEDED_DEMO_EVENT_TITLES
from app.services.file_service import delete_private_upload


async def delete_demo_users(
    db: AsyncIOMotorDatabase,
    *,
    apply: bool = False,
    include_demo_events: bool = False,
) -> dict:
    """Identify and optionally remove seeded demo accounts and dependent documents."""
    demo_users = await db.users.find({"email": {"$in": list(SEEDED_DEMO_EMAILS)}}).to_list(length=500)
    demo_user_ids = [u["_id"] for u in demo_users]

    demo_events = []
    demo_event_ids = []
    if include_demo_events:
        demo_events = await db.events.find({"title": {"$in": list(SEEDED_DEMO_EVENT_TITLES)}}).to_list(length=100)
        demo_event_ids = [e["_id"] for e in demo_events]

    summary = {
        "mode": "apply" if apply else "dry-run",
        "matched_users": len(demo_users),
        "matched_emails": [u.get("email") for u in demo_users],
        "matched_events": len(demo_events),
        "deleted_users": 0,
        "deleted_events": 0,
    }

    if not apply or (not demo_user_ids and not demo_event_ids):
        return summary

    for u in demo_users:
        for field in ("photo_file", "id_document"):
            meta = u.get(field)
            if meta:
                await delete_private_upload(db, meta)

    if demo_user_ids:
        await db.refresh_tokens.delete_many({"user_id": {"$in": demo_user_ids}})
        await db.password_reset_tokens.delete_many({"user_id": {"$in": demo_user_ids}})
        await db.notifications.delete_many({"user_id": {"$in": demo_user_ids}})
        await db.push_subscriptions.delete_many({"user_id": {"$in": demo_user_ids}})
        await db.ws_tickets.delete_many({"user_id": {"$in": demo_user_ids}})
        await db.applications.delete_many({"volunteer_id": {"$in": demo_user_ids}})
        await db.attendance.delete_many({"volunteer_id": {"$in": demo_user_ids}})
        await db.feedback.delete_many({"volunteer_id": {"$in": demo_user_ids}})
        await db.event_messages.delete_many({"sender_id": {"$in": demo_user_ids}})
        await db.qr_scans.delete_many(
            {"$or": [{"target_user_id": {"$in": demo_user_ids}}, {"actor_user_id": {"$in": demo_user_ids}}]}
        )
        await db.reminder_deliveries.delete_many({"volunteer_id": {"$in": demo_user_ids}})
        await db.shifts.update_many({}, {"$pull": {"assigned_volunteer_ids": {"$in": demo_user_ids}}})
        await db.events.update_many({}, {"$pull": {"coordinator_ids": {"$in": demo_user_ids}}})
        await db.emergency_callouts.update_many(
            {},
            {
                "$pull": {
                    "notified_volunteer_ids": {"$in": demo_user_ids},
                    "responded_volunteer_ids": {"$in": demo_user_ids},
                }
            },
        )
        res_u = await db.users.delete_many({"_id": {"$in": demo_user_ids}})
        summary["deleted_users"] = int(res_u.deleted_count)

    if include_demo_events and demo_event_ids:
        await db.shifts.delete_many({"event_id": {"$in": demo_event_ids}})
        await db.applications.delete_many({"event_id": {"$in": demo_event_ids}})
        await db.attendance.delete_many({"event_id": {"$in": demo_event_ids}})
        await db.feedback.delete_many({"event_id": {"$in": demo_event_ids}})
        await db.announcements.delete_many({"event_id": {"$in": demo_event_ids}})
        await db.event_messages.delete_many({"event_id": {"$in": demo_event_ids}})
        res_e = await db.events.delete_many({"_id": {"$in": demo_event_ids}})
        summary["deleted_events"] = int(res_e.deleted_count)

    return summary


async def _run_cli(apply: bool, include_demo_events: bool) -> None:
    db = await connect_to_mongo()
    try:
        summary = await delete_demo_users(db, apply=apply, include_demo_events=include_demo_events)
        print(
            f"[{summary['mode'].upper()}] matched_users={summary['matched_users']} "
            f"deleted_users={summary['deleted_users']} matched_events={summary['matched_events']} "
            f"deleted_events={summary['deleted_events']}"
        )
        for email in summary["matched_emails"]:
            print(f"  - {email}")
    finally:
        await close_mongo_connection()


def main() -> None:
    parser = argparse.ArgumentParser(description="Remove seeded demo accounts from MongoDB.")
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Apply deletions in MongoDB (omit for read-only dry-run).",
    )
    parser.add_argument(
        "--include-demo-events",
        action="store_true",
        help="Also delete the 8 sample seeded events, shifts, and related records.",
    )
    args = parser.parse_args()
    asyncio.run(_run_cli(apply=args.apply, include_demo_events=args.include_demo_events))


if __name__ == "__main__":
    main()
