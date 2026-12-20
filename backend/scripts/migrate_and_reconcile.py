"""Idempotent migration and reconciliation script for SevaConnect MongoDB data.

Usage (from backend/ with .env configured):
  # Dry run (default - reads only, prints proposed changes, writes nothing):
  python -m scripts.migrate_and_reconcile

  # Apply changes:
  python -m scripts.migrate_and_reconcile --apply
"""
import argparse
import asyncio
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.database import close_mongo_connection, connect_to_mongo, init_indexes
from app.services.attendance_service import calculate_capped_hours, recompute_volunteer_verified_totals
from app.services.time_service import ensure_utc, utcnow


async def migrate_and_reconcile(
    db: AsyncIOMotorDatabase,
    *,
    apply: bool = False,
) -> dict:
    """Reconcile indexes, overdue events/shifts, unclosed/over-cap attendance, and cached counts."""
    now = utcnow()
    indexes_ensured = False
    if apply:
        await init_indexes(db)
        indexes_ensured = True

    # 1. Close overdue events (status in ("open", "full") & end_at <= now -> "completed")
    all_events = await db.events.find({}).to_list(length=None)
    ev_by_id = {e["_id"]: e for e in all_events}

    overdue_event_ids = []
    for ev in all_events:
        ev_end = ensure_utc(ev.get("end_at"))
        if ev.get("status") in ("open", "full") and ev_end is not None and ev_end <= now:
            overdue_event_ids.append(ev["_id"])
            ev["status"] = "completed"  # reflect simulated state for shift check below

    overdue_events_updated = 0
    if apply and overdue_event_ids:
        res = await db.events.update_many(
            {"_id": {"$in": overdue_event_ids}, "status": {"$in": ["open", "full"]}},
            {"$set": {"status": "completed", "updated_at": now}},
        )
        overdue_events_updated = int(res.modified_count)

    # 2. Close open shifts belonging to completed/cancelled/overdue events or with end_at <= now
    closed_ev_ids = {e["_id"] for e in all_events if e.get("status") in ("completed", "cancelled")}
    all_shifts = await db.shifts.find({}).to_list(length=None)
    shifts_to_close_ids = []
    for sh in all_shifts:
        if sh.get("status") == "closed":
            continue
        sh_end = ensure_utc(sh.get("end_at"))
        if sh.get("event_id") in closed_ev_ids or (sh_end is not None and sh_end <= now):
            shifts_to_close_ids.append(sh["_id"])

    closed_shifts_updated = 0
    if apply and shifts_to_close_ids:
        res = await db.shifts.update_many(
            {"_id": {"$in": shifts_to_close_ids}, "status": {"$ne": "closed"}},
            {"$set": {"status": "closed", "updated_at": now}},
        )
        closed_shifts_updated = int(res.modified_count)

    # 3. Fix unclosed past attendance & re-clamp over-cap attendance rows
    all_atts = await db.attendance.find({}).to_list(length=None)
    unclosed_matched = 0
    unclosed_updated = 0
    reclamped_matched = 0
    reclamped_updated = 0
    suffix = "(Auto checked out by reconciliation; awaiting NGO review)"

    for att in all_atts:
        ev = ev_by_id.get(att.get("event_id"))
        if not ev:
            continue
        ev_start = ensure_utc(ev.get("start_at"))
        ev_end = ensure_utc(ev.get("end_at"))
        if ev_end is None:
            continue

        if att.get("check_out_at") is None:
            if ev_end <= now or ev.get("status") in ("completed", "cancelled"):
                unclosed_matched += 1
                capped = calculate_capped_hours(att.get("check_in_at"), ev_end, ev_start, ev_end)
                att["check_out_at"] = ev_end
                att["duration_hours"] = capped
                att["approval_status"] = "incomplete"
                if apply:
                    existing_notes = (att.get("notes") or "").strip()
                    new_notes = f"{existing_notes} {suffix}".strip() if suffix not in existing_notes else existing_notes
                    res = await db.attendance.update_one(
                        {"_id": att["_id"], "check_out_at": None},
                        {
                            "$set": {
                                "check_out_at": ev_end,
                                "checkout_method": "auto_checkout",
                                "approval_status": "incomplete",
                                "duration_hours": capped,
                                "notes": new_notes,
                                "updated_at": now,
                            }
                        },
                    )
                    unclosed_updated += int(res.modified_count)
        else:
            capped = calculate_capped_hours(att.get("check_in_at"), att.get("check_out_at"), ev_start, ev_end)
            current_hours = float(att.get("duration_hours", 0.0))
            if current_hours > capped:
                reclamped_matched += 1
                att["duration_hours"] = capped
                if apply:
                    res = await db.attendance.update_one(
                        {"_id": att["_id"]},
                        {"$set": {"duration_hours": capped, "updated_at": now}},
                    )
                    reclamped_updated += int(res.modified_count)

    # 4. Recompute event.approved_count from db.applications (status="approved")
    approved_apps = await db.applications.find({"status": "approved"}).to_list(length=None)
    app_counts_by_event: dict = {}
    for app in approved_apps:
        eid = app.get("event_id")
        if eid is not None:
            app_counts_by_event[eid] = app_counts_by_event.get(eid, 0) + 1

    events_count_matched = 0
    events_count_updated = 0
    for ev in all_events:
        actual_approved = app_counts_by_event.get(ev["_id"], 0)
        if int(ev.get("approved_count", 0)) != actual_approved:
            events_count_matched += 1
            if apply:
                res = await db.events.update_one(
                    {"_id": ev["_id"]},
                    {"$set": {"approved_count": actual_approved, "updated_at": now}},
                )
                events_count_updated += int(res.modified_count)

    # 5. Recompute user.total_verified_hours + user.events_completed from db.attendance (approved/adjusted)
    all_users = await db.users.find({}).to_list(length=None)
    att_hours_by_user: dict = {}
    att_events_by_user: dict = {}
    for att in all_atts:
        if att.get("approval_status") in ("approved", "adjusted") and att.get("volunteer_id") is not None:
            vid = att["volunteer_id"]
            att_hours_by_user[vid] = round(att_hours_by_user.get(vid, 0.0) + float(att.get("duration_hours", 0.0)), 2)
            if att.get("event_id") is not None:
                att_events_by_user.setdefault(vid, set()).add(att["event_id"])

    users_matched = 0
    users_updated = 0
    for u in all_users:
        uid = u["_id"]
        expected_hours = round(att_hours_by_user.get(uid, 0.0), 2)
        expected_events = len(att_events_by_user.get(uid, set()))
        stored_hours = round(float(u.get("total_verified_hours", 0.0)), 2)
        stored_events = int(u.get("events_completed", 0))
        if stored_hours != expected_hours or stored_events != expected_events:
            users_matched += 1
            if apply:
                await recompute_volunteer_verified_totals(db, uid)
                users_updated += 1

    return {
        "mode": "apply" if apply else "dry-run",
        "indexes_ensured": indexes_ensured,
        "overdue_events_matched": len(overdue_event_ids),
        "overdue_events_closed": overdue_events_updated,
        "open_shifts_matched": len(shifts_to_close_ids),
        "open_shifts_closed": closed_shifts_updated,
        "unclosed_attendance_matched": unclosed_matched,
        "unclosed_attendance_fixed": unclosed_updated,
        "over_cap_attendance_matched": reclamped_matched,
        "over_cap_attendance_reclamped": reclamped_updated,
        "event_approved_counts_matched": events_count_matched,
        "event_approved_counts_updated": events_count_updated,
        "user_totals_matched": users_matched,
        "user_totals_reconciled": users_updated,
    }


async def _run_cli(apply: bool) -> None:
    db = await connect_to_mongo()
    try:
        summary = await migrate_and_reconcile(db, apply=apply)
        print(f"[{summary['mode'].upper()}] Reconciliation summary:")
        for k, v in summary.items():
            if k != "mode":
                print(f"  - {k}: {v}")
    finally:
        await close_mongo_connection()


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Migrate indexes and reconcile overdue events, shifts, attendance, and totals."
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Apply updates to MongoDB (omit for read-only dry-run).",
    )
    args = parser.parse_args()
    asyncio.run(_run_cli(apply=args.apply))


if __name__ == "__main__":
    main()
