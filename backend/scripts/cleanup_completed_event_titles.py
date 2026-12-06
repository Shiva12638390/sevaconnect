"""Standalone script to clean legacy '(Completed)' suffixes from event titles in MongoDB.

Usage (from backend/ with .env configured):
  # Dry run (default - reads only, prints proposed changes, writes nothing):
  python -m scripts.cleanup_completed_event_titles

  # Apply changes:
  python -m scripts.cleanup_completed_event_titles --apply
"""
import argparse
import asyncio
import re
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.database import close_mongo_connection, connect_to_mongo
from app.services.security import utcnow

COMPLETED_SUFFIX_RE = re.compile(r"\s*\(completed\)\s*$", re.IGNORECASE)


def strip_completed_suffix(title: str) -> str:
    """Remove trailing '(Completed)' suffix (case-insensitive) and normalize outer whitespace."""
    return COMPLETED_SUFFIX_RE.sub("", (title or "").strip()).strip()


async def cleanup_completed_event_titles(
    db: AsyncIOMotorDatabase,
    *,
    apply: bool = False,
) -> dict:
    """Find events whose title ends with '(Completed)' and optionally update them."""
    cursor = db.events.find({"title": {"$regex": r"\(completed\)\s*$", "$options": "i"}})
    docs = await cursor.to_list(length=5000)

    changes: list[dict] = []
    updated = 0

    for doc in docs:
        old_title = doc.get("title", "")
        new_title = strip_completed_suffix(old_title)
        if not new_title or new_title == old_title:
            continue

        changes.append(
            {
                "id": str(doc["_id"]),
                "old_title": old_title,
                "new_title": new_title,
                "status": doc.get("status"),
            }
        )
        if apply:
            res = await db.events.update_one(
                {"_id": doc["_id"]},
                {"$set": {"title": new_title, "updated_at": utcnow()}},
            )
            updated += int(res.modified_count)

    return {
        "mode": "apply" if apply else "dry-run",
        "matched": len(changes),
        "updated": updated,
        "changes": changes,
    }


async def _run_cli(apply: bool) -> None:
    db = await connect_to_mongo()
    try:
        summary = await cleanup_completed_event_titles(db, apply=apply)
        print(
            f"[{summary['mode'].upper()}] matched={summary['matched']} updated={summary['updated']}"
        )
        for item in summary["changes"]:
            print(f"  - {item['id']}: {item['old_title']!r} -> {item['new_title']!r} (status={item['status']})")
    finally:
        await close_mongo_connection()


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Clean trailing '(Completed)' suffixes from event titles in MongoDB."
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Write title updates to MongoDB (omit for a read-only dry-run).",
    )
    args = parser.parse_args()
    asyncio.run(_run_cli(apply=args.apply))


if __name__ == "__main__":
    main()
