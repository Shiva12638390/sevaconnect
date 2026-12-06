"""Dev-only idempotent sample seed script: 1 Admin, 2 Coordinators, 20 Volunteers, 8 Events, and Shifts.

Refuses to run unless ENV=development and requires explicit DEV_SEED_PASSWORD / DEV_SEED_PIN
(never hardcoding demo passwords in application code).
"""
import asyncio
import os
import sys
from datetime import datetime, timedelta, timezone
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.database import close_mongo_connection, connect_to_mongo
from app.services.geo_service import make_geojson_point
from app.services.security import hash_secret, validate_password_strength, validate_qr_pin

SEEDED_DEMO_EMAILS: tuple[str, ...] = (
    "admin@sevaconnect.org",
    "coord.north@sevaconnect.org",
    "coord.west@sevaconnect.org",
    "priya.sharma@example.org",
    "rohan.gupta@example.org",
    "ananya.iyer@example.org",
    "vikram.singh@example.org",
    "neha.kapoor@example.org",
    "siddharth.joshi@example.org",
    "fatima.khan@example.org",
    "aditya.mehta@example.org",
    "pooja.patel@example.org",
    "karan.malhotra@example.org",
    "sneha.kulkarni@example.org",
    "rahul.nair@example.org",
    "divya.menon@example.org",
    "arvind.rao@example.org",
    "ishita.banerjee@example.org",
    "nikhil.chawla@example.org",
    "tanya.verma@example.org",
    "harsh.vardhan@example.org",
    "zoya.ali@example.org",
    "manoj.tiwari@example.org",
)

SEEDED_DEMO_EVENT_TITLES: tuple[str, ...] = (
    "Weekend Literacy & STEM Camp",
    "South Delhi Community Health & Eye Checkup",
    "Yamuna Riverbank Tree Plantation Drive",
    "Zero-Hunger Community Kitchen & Meal Pack",
    "Bandra Beach Coastal Cleanup",
    "Women Digital Skills & Microfinance Clinic",
    "Bengaluru Urban Lake Restoration",
    "Emergency Flood Preparedness Drill",
)


def _assert_dev_seed_allowed() -> None:
    settings = get_settings()
    env_name = (os.getenv("ENV") or settings.ENV or "").strip().lower()
    if env_name != "development":
        raise RuntimeError(
            f"Refusing to execute dev seed in ENV={env_name!r}. "
            "seed.py is dev-only and requires ENV=development."
        )


async def ensure_demo_extras(db: AsyncIOMotorDatabase, *, demo_pin: str | None = None) -> dict:
    """Idempotently ensure Phase 2-4 sample attendance, announcements, feedback, QR PINs, and badges."""
    _assert_dev_seed_allowed()
    resolved_pin = (demo_pin or os.getenv("DEV_SEED_PIN") or "").strip()
    if resolved_pin and not validate_qr_pin(resolved_pin):
        raise ValueError("DEV_SEED_PIN must be 6-12 numeric digits.")
    now = datetime.now(timezone.utc)
    pin_hash = hash_secret(resolved_pin) if resolved_pin else None

    # Backfill default QR metadata on legacy records missing qr_pin_hash
    await db.users.update_many(
        {"qr_pin_hash": {"$exists": False}},
        {
            "$set": {
                "qr_pin_hash": pin_hash,
                "qr_version": 1,
                "qr_grace_version": None,
                "qr_grace_until": None,
                "qr_rotated_at": now,
            }
        },
    )

    admin = await db.users.find_one({"email": "admin@sevaconnect.org"})
    coord1 = await db.users.find_one({"email": "coord.north@sevaconnect.org"})
    rohan = await db.users.find_one({"email": "rohan.gupta@example.org"})
    vikram = await db.users.find_one({"email": "vikram.singh@example.org"})
    lit_ev = await db.events.find_one({"title": {"$regex": "Weekend Literacy"}})
    drill_ev = await db.events.find_one({"title": {"$regex": "Emergency Flood Preparedness Drill"}})

    added_attendance = 0
    if await db.attendance.count_documents({}) == 0 and drill_ev and rohan and vikram and coord1:
        drill_shifts = await db.shifts.find({"event_id": drill_ev["_id"]}).sort("start_at", 1).to_list(length=2)
        if len(drill_shifts) >= 2:
            await db.attendance.insert_many(
                [
                    {
                        "event_id": drill_ev["_id"],
                        "shift_id": drill_shifts[0]["_id"],
                        "volunteer_id": rohan["_id"],
                        "check_in_at": now - timedelta(days=6),
                        "check_out_at": now - timedelta(days=6) + timedelta(hours=3),
                        "duration_hours": 3.0,
                        "method": "admin_qr",
                        "checked_in_by": coord1["_id"],
                        "approval_status": "approved",
                        "approved_by": coord1["_id"],
                        "notes": "Flood drill participation verified",
                        "created_at": now - timedelta(days=6),
                    },
                    {
                        "event_id": drill_ev["_id"],
                        "shift_id": drill_shifts[1]["_id"],
                        "volunteer_id": vikram["_id"],
                        "check_in_at": now - timedelta(days=6) + timedelta(hours=2),
                        "check_out_at": now - timedelta(days=6) + timedelta(hours=4, minutes=30),
                        "duration_hours": 2.5,
                        "method": "self_qr",
                        "checked_in_by": vikram["_id"],
                        "approval_status": "pending",
                        "approved_by": None,
                        "notes": "Self check-in awaiting approval",
                        "created_at": now - timedelta(days=6),
                    },
                ]
            )
            added_attendance = 2

    added_announcements = 0
    if await db.announcements.count_documents({}) == 0 and admin and coord1 and lit_ev:
        await db.announcements.insert_many(
            [
                {
                    "title": "Monsoon Relief Readiness Briefing",
                    "body": "All approved volunteers in Delhi NCR and Mumbai are invited to update emergency contact details and test their offline QR card.",
                    "scope": "global",
                    "event_id": None,
                    "target_role": "all",
                    "pinned": True,
                    "author_name": admin.get("full_name", "Meera Nair (NGO Director)"),
                    "created_by": admin["_id"],
                    "created_at": now - timedelta(days=1),
                },
                {
                    "title": "Literacy Camp Supplies Ready",
                    "body": "Teaching kits and STEM workbooks are packed at Gandhi Peace Centre. Please bring your QR ID.",
                    "scope": "event",
                    "event_id": lit_ev["_id"],
                    "target_role": "volunteer",
                    "pinned": False,
                    "author_name": coord1.get("full_name", "Arjun Verma (North Coordinator)"),
                    "created_by": coord1["_id"],
                    "created_at": now - timedelta(hours=12),
                },
            ]
        )
        added_announcements = 2

    added_feedback = 0
    if await db.feedback.count_documents({}) == 0 and drill_ev and rohan:
        await db.feedback.insert_one(
            {
                "event_id": drill_ev["_id"],
                "volunteer_id": rohan["_id"],
                "volunteer_name": rohan.get("full_name", "Rohan Gupta"),
                "rating": 5,
                "organization_rating": 5,
                "safety_rating": 5,
                "comment": "Well organized safety drill with clear briefing from coordinators.",
                "anonymous": False,
                "created_at": now - timedelta(days=5),
            }
        )
        added_feedback = 1

    from app.services.badge_service import evaluate_volunteer_badges

    badges_awarded = 0
    badge_emails = [
        "priya.sharma@example.org",
        "rohan.gupta@example.org",
        "ananya.iyer@example.org",
        "vikram.singh@example.org",
        "neha.kapoor@example.org",
    ]
    top_vols = await db.users.find({"email": {"$in": badge_emails}}).to_list(length=10)
    for v in top_vols:
        awarded = await evaluate_volunteer_badges(db, v["_id"])
        badges_awarded += len(awarded)

    return {
        "extras_attendance_added": added_attendance,
        "extras_announcements_added": added_announcements,
        "extras_feedback_added": added_feedback,
        "extras_badges_awarded": badges_awarded,
    }


async def seed_database(
    db: AsyncIOMotorDatabase,
    *,
    demo_password: str | None = None,
    demo_pin: str | None = None,
) -> dict:
    _assert_dev_seed_allowed()
    resolved_password = demo_password or os.getenv("DEV_SEED_PASSWORD") or ""
    resolved_pin = (demo_pin or os.getenv("DEV_SEED_PIN") or "").strip()
    if not resolved_password:
        raise RuntimeError(
            "DEV_SEED_PASSWORD environment variable (or explicit test demo_password) is required."
        )
    pw_err = validate_password_strength(resolved_password)
    if pw_err:
        raise ValueError(pw_err)
    if not validate_qr_pin(resolved_pin):
        raise ValueError(
            "DEV_SEED_PIN environment variable (or explicit test demo_pin) must be 6-12 numeric digits."
        )

    existing_admin = await db.users.find_one({"email": "admin@sevaconnect.org"})
    if existing_admin:
        extras = await ensure_demo_extras(db, demo_pin=resolved_pin)
        return {"status": "already_seeded", **extras}

    now = datetime.now(timezone.utc)
    pw_hash = hash_secret(resolved_password)
    pin_hash = hash_secret(resolved_pin)

    # 1. Admin + 2 Coordinators
    admin_doc = {
        "email": "admin@sevaconnect.org",
        "password_hash": pw_hash,
        "role": "admin",
        "status": "approved",
        "background_check_status": "cleared",
        "background_check_notes": "Staff member",
        "full_name": "Meera Nair (NGO Director)",
        "phone": "+91-9811000001",
        "bio": "Program Director at SevaConnect Foundation.",
        "skills": ["management", "logistics", "fundraising"],
        "languages": ["en", "hi"],
        "availability": {"days": ["mon", "tue", "wed", "thu", "fri", "sat"], "slots": ["morning", "afternoon"]},
        "emergency_contact": {"name": "Ramesh Nair", "relation": "Spouse", "phone": "+91-9811000002"},
        "address": "14 Tolstoy Marg, Connaught Place",
        "city": "New Delhi",
        "pincode": "110001",
        "location": make_geojson_point(28.6289, 77.2195),
        "alert_radius_km": 50,
        "notification_prefs": {"email": True, "sms": False, "push": True, "nearby_alerts": True},
        "preferred_language": "en",
        "qr_version": 1,
        "qr_grace_version": None,
        "qr_grace_until": None,
        "qr_rotated_at": now,
        "qr_pin_hash": pin_hash,
        "total_verified_hours": 0.0,
        "events_completed": 0,
        "badges": [],
        "created_at": now,
        "updated_at": now,
    }
    coord1_doc = {
        **admin_doc,
        "email": "coord.north@sevaconnect.org",
        "role": "coordinator",
        "full_name": "Arjun Verma (North Coordinator)",
        "phone": "+91-9811000010",
        "bio": "Field Coordinator for Delhi NCR education and food drives.",
        "skills": ["teaching", "first_aid", "logistics"],
        "city": "New Delhi",
        "pincode": "110016",
        "location": make_geojson_point(28.5494, 77.2001),
    }
    coord2_doc = {
        **admin_doc,
        "email": "coord.west@sevaconnect.org",
        "role": "coordinator",
        "full_name": "Kavita Deshmukh (West Coordinator)",
        "phone": "+91-9820000020",
        "bio": "Coordinator for Mumbai & Pune coastal and healthcare camps.",
        "skills": ["medical", "coordination", "counseling"],
        "city": "Mumbai",
        "pincode": "400050",
        "location": make_geojson_point(19.0596, 72.8295),
    }

    admin_id = (await db.users.insert_one(admin_doc)).inserted_id
    coord1_id = (await db.users.insert_one(coord1_doc)).inserted_id
    coord2_id = (await db.users.insert_one(coord2_doc)).inserted_id

    # 2. 20 Volunteers (clustered across Delhi NCR, Mumbai, Bengaluru, Pune)
    volunteer_specs = [
        ("Priya Sharma", "priya.sharma@example.org", "New Delhi", "110001", 28.6250, 77.2150, ["teaching", "counseling"], ["en", "hi"], ["sat", "sun"], ["morning", "afternoon"], "approved", "cleared", 28.5),
        ("Rohan Gupta", "rohan.gupta@example.org", "New Delhi", "110016", 28.5510, 77.2020, ["logistics", "driving", "first_aid"], ["en", "hi"], ["sat", "sun"], ["morning"], "approved", "cleared", 16.0),
        ("Ananya Iyer", "ananya.iyer@example.org", "Gurugram", "122001", 28.4620, 77.0280, ["teaching", "art", "translation"], ["en", "hi", "ta"], ["fri", "sat"], ["afternoon"], "approved", "cleared", 12.0),
        ("Vikram Singh", "vikram.singh@example.org", "Noida", "201301", 28.5720, 77.3220, ["first_aid", "disaster_relief", "logistics"], ["en", "hi"], ["sat", "sun"], ["morning", "evening"], "approved", "in_progress", 9.0),
        ("Neha Kapoor", "neha.kapoor@example.org", "New Delhi", "110024", 28.5677, 77.2433, ["medical", "nursing", "counseling"], ["en", "hi", "pa"], ["sun"], ["morning", "afternoon"], "approved", "cleared", 42.0),
        ("Siddharth Joshi", "siddharth.joshi@example.org", "Dwarka, New Delhi", "110075", 28.5921, 77.0460, ["it_support", "teaching"], ["en", "hi"], ["sat"], ["morning"], "approved", "cleared", 6.0),
        ("Fatima Khan", "fatima.khan@example.org", "New Delhi", "110001", 28.6350, 77.2240, ["cooking", "food_distribution", "logistics"], ["en", "hi", "ur"], ["sat", "sun"], ["morning", "afternoon"], "approved", "cleared", 31.5),
        ("Aditya Mehta", "aditya.mehta@example.org", "Faridabad", "121001", 28.4089, 77.3178, ["photography", "social_media", "teaching"], ["en", "hi"], ["sun"], ["afternoon"], "approved", "not_required", 4.0),
        ("Pooja Patel", "pooja.patel@example.org", "Mumbai", "400050", 19.0600, 72.8300, ["environment", "gardening", "logistics"], ["en", "hi", "gu"], ["sat", "sun"], ["morning"], "approved", "cleared", 22.0),
        ("Karan Malhotra", "karan.malhotra@example.org", "Mumbai", "400001", 18.9388, 72.8354, ["first_aid", "medical", "logistics"], ["en", "hi", "mr"], ["sat"], ["morning", "afternoon"], "approved", "cleared", 19.5),
        ("Sneha Kulkarni", "sneha.kulkarni@example.org", "Mumbai", "400070", 19.0728, 72.8826, ["teaching", "women_empowerment", "counseling"], ["en", "hi", "mr"], ["sat", "sun"], ["afternoon"], "approved", "cleared", 35.0),
        ("Rahul Nair", "rahul.nair@example.org", "Thane", "400601", 19.2183, 72.9781, ["driving", "disaster_relief", "first_aid"], ["en", "hi", "ml"], ["sun"], ["morning"], "approved", "in_progress", 8.0),
        ("Divya Menon", "divya.menon@example.org", "Bengaluru", "560001", 12.9716, 77.5946, ["it_support", "teaching", "fundraising"], ["en", "kn", "ml"], ["sat"], ["morning", "afternoon"], "approved", "cleared", 14.0),
        ("Arvind Rao", "arvind.rao@example.org", "Bengaluru", "560034", 12.9279, 77.6271, ["environment", "gardening", "animal_care"], ["en", "kn", "hi"], ["sat", "sun"], ["morning"], "approved", "cleared", 18.0),
        ("Ishita Banerjee", "ishita.banerjee@example.org", "Bengaluru", "560100", 12.8452, 77.6602, ["medical", "first_aid", "counseling"], ["en", "bn", "hi"], ["sun"], ["morning", "afternoon"], "approved", "cleared", 25.0),
        ("Nikhil Chawla", "nikhil.chawla@example.org", "Pune", "411001", 18.5204, 73.8567, ["logistics", "food_distribution"], ["en", "hi", "mr"], ["sat", "sun"], ["morning"], "approved", "cleared", 11.0),
        ("Tanya Verma", "tanya.verma@example.org", "New Delhi", "110016", 28.5550, 77.1950, ["teaching", "art"], ["en", "hi"], ["sat"], ["morning"], "pending", "pending", 0.0),
        ("Harsh Vardhan", "harsh.vardhan@example.org", "Noida", "201309", 28.6095, 77.3645, ["driving", "logistics"], ["en", "hi"], ["sun"], ["afternoon"], "pending", "pending", 0.0),
        ("Zoya Ali", "zoya.ali@example.org", "Mumbai", "400050", 19.0540, 72.8380, ["counseling", "translation"], ["en", "hi", "ur"], ["sat", "sun"], ["evening"], "pending", "in_progress", 0.0),
        ("Manoj Tiwari", "manoj.tiwari@example.org", "New Delhi", "110001", 28.6180, 77.2110, ["logistics"], ["hi", "en"], ["sat"], ["morning"], "suspended", "flagged", 5.0),
    ]

    volunteer_ids = []
    for idx, spec in enumerate(volunteer_specs, start=1):
        (
            name, email, city, pincode, lat, lng,
            skills, langs, days, slots, v_status, bg_status, hours
        ) = spec
        doc = {
            "email": email,
            "password_hash": pw_hash,
            "role": "volunteer",
            "status": v_status,
            "background_check_status": bg_status,
            "background_check_notes": "Seeded record",
            "full_name": name,
            "phone": f"+91-98100{10000 + idx}",
            "bio": f"Community volunteer based in {city}.",
            "skills": skills,
            "languages": langs,
            "availability": {"days": days, "slots": slots},
            "emergency_contact": {"name": "Family Contact", "relation": "Parent", "phone": f"+91-98199{10000 + idx}"},
            "address": f"Block {idx}, {city}",
            "city": city,
            "pincode": pincode,
            "location": make_geojson_point(lat, lng),
            "alert_radius_km": 25,
            "notification_prefs": {"email": True, "sms": False, "push": True, "nearby_alerts": True},
            "preferred_language": "hi" if idx % 4 == 0 else "en",
            "qr_version": 1,
            "qr_grace_version": None,
            "qr_grace_until": None,
            "qr_rotated_at": now,
            "qr_pin_hash": pin_hash,
            "total_verified_hours": hours,
            "events_completed": int(hours // 4),
            "badges": [],
            "created_at": now - timedelta(days=30 - idx),
            "updated_at": now,
        }
        res = await db.users.insert_one(doc)
        volunteer_ids.append(res.inserted_id)

    # 3. 8 Events across causes & locations
    event_specs = [
        (
            "Weekend Literacy & STEM Camp",
            "Interactive reading, numeracy, and basic science workshops for primary school children in central Delhi.",
            "Education",
            now + timedelta(days=3, hours=3),
            now + timedelta(days=3, hours=8),
            "Gandhi Peace Centre, ITO",
            "New Delhi",
            "110001",
            28.6289,
            77.2410,
            ["teaching", "counseling"],
            12,
            2,
            "open",
            [coord1_id],
        ),
        (
            "South Delhi Community Health & Eye Checkup",
            "Support doctors with registration, vision screening triage, and patient guidance at the mobile health clinic.",
            "Healthcare",
            now + timedelta(days=5, hours=2),
            now + timedelta(days=5, hours=7),
            "Hauz Khas Community Hall",
            "New Delhi",
            "110016",
            28.5494,
            77.2001,
            ["medical", "first_aid", "nursing"],
            8,
            1,
            "open",
            [coord1_id],
        ),
        (
            "Yamuna Riverbank Tree Plantation Drive",
            "Planting 500 native saplings and setting up bamboo tree guards along the Yamuna floodplains.",
            "Environment",
            now + timedelta(days=7, hours=1),
            now + timedelta(days=7, hours=5),
            "Noida Sector 18 Biodiversity Park",
            "Noida",
            "201301",
            28.5700,
            77.3200,
            ["environment", "gardening", "logistics"],
            20,
            1,
            "open",
            [coord1_id],
        ),
        (
            "Zero-Hunger Community Kitchen & Meal Pack",
            "Prepare and pack 1,000 nutritious mid-day meals and coordinate shelter deliveries across Gurugram.",
            "Food Security",
            now + timedelta(days=2, hours=4),
            now + timedelta(days=2, hours=9),
            "Civil Lines Community Kitchen",
            "Gurugram",
            "122001",
            28.4595,
            77.0266,
            ["cooking", "food_distribution", "driving"],
            10,
            1,
            "open",
            [coord1_id],
        ),
        (
            "Bandra Beach Coastal Cleanup",
            "Morning plastic waste segregation and marine conservation awareness drive at Bandra Bandstand.",
            "Environment",
            now + timedelta(days=4, hours=1),
            now + timedelta(days=4, hours=5),
            "Bandra Bandstand Promenade",
            "Mumbai",
            "400050",
            19.0434,
            72.8195,
            ["environment", "logistics"],
            15,
            1,
            "open",
            [coord2_id],
        ),
        (
            "Women Digital Skills & Microfinance Clinic",
            "Hands-on UPI safety, smartphone literacy, and bookkeeping mentorship for women entrepreneurs.",
            "Women Empowerment",
            now + timedelta(days=9, hours=3),
            now + timedelta(days=9, hours=8),
            "Kurla Skill Centre",
            "Mumbai",
            "400070",
            19.0728,
            72.8826,
            ["teaching", "women_empowerment", "it_support"],
            2,
            2,
            "full",
            [coord2_id],
        ),
        (
            "Bengaluru Urban Lake Restoration",
            "Invasive weed clearing, native shoreline planting, and water testing at Bellandur perimeter.",
            "Environment",
            now + timedelta(days=11, hours=1),
            now + timedelta(days=11, hours=5),
            "Koramangala Lake Gate",
            "Bengaluru",
            "560034",
            12.9279,
            77.6271,
            ["environment", "gardening"],
            10,
            0,
            "open",
            [coord2_id],
        ),
        (
            "Emergency Flood Preparedness Drill",
            "Rapid triage, supply kit assembly, and first-aid readiness training completed last week.",
            "Disaster Relief",
            now - timedelta(days=6),
            now - timedelta(days=6) + timedelta(hours=5),
            "Lajpat Nagar Relief Depot",
            "New Delhi",
            "110024",
            28.5677,
            77.2433,
            ["disaster_relief", "first_aid", "logistics"],
            8,
            2,
            "completed",
            [coord1_id],
        ),
    ]

    event_ids = []
    shift_ids = []
    for ev in event_specs:
        (
            title, desc, cause, start_at, end_at, addr, city, pin,
            lat, lng, req_skills, needed, approved_cnt, ev_status, coords
        ) = ev
        ev_doc = {
            "title": title,
            "description": desc,
            "cause": cause,
            "start_at": start_at,
            "end_at": end_at,
            "address": addr,
            "city": city,
            "pincode": pin,
            "location": make_geojson_point(lat, lng),
            "geofence_radius_m": 250,
            "require_geofence": False,
            "required_skills": req_skills,
            "volunteers_needed": needed,
            "approved_count": approved_cnt,
            "status": ev_status,
            "coordinator_ids": coords,
            "qr_version": 1,
            "created_by": admin_id,
            "created_at": now - timedelta(days=10),
            "updated_at": now,
        }
        ev_id = (await db.events.insert_one(ev_doc)).inserted_id
        event_ids.append(ev_id)

        # Create 2 non-overlapping shifts per event
        mid = start_at + (end_at - start_at) / 2
        sh1 = {
            "event_id": ev_id,
            "title": "Morning Setup & Intake Shift",
            "description": "Arrive 15 minutes early for briefing and participant intake.",
            "start_at": start_at,
            "end_at": mid,
            "capacity": max(2, needed // 2),
            "assigned_volunteer_ids": [],
            "required_skills": req_skills[:1],
            "created_at": now,
        }
        sh2 = {
            "event_id": ev_id,
            "title": "Main Operations & Wrap-Up Shift",
            "description": "Core field execution and final cleanup.",
            "start_at": mid,
            "end_at": end_at,
            "capacity": max(2, needed - (needed // 2)),
            "assigned_volunteer_ids": [],
            "required_skills": req_skills,
            "created_at": now,
        }
        s1_id = (await db.shifts.insert_one(sh1)).inserted_id
        s2_id = (await db.shifts.insert_one(sh2)).inserted_id
        shift_ids.append((s1_id, s2_id))

    # 4. Seed sample applications & shift assignments matching approved_count
    sample_apps = [
        (event_ids[0], volunteer_ids[0], shift_ids[0][0], "approved", True),   # Priya -> Literacy Camp
        (event_ids[0], volunteer_ids[2], shift_ids[0][1], "approved", True),   # Ananya -> Literacy Camp
        (event_ids[0], volunteer_ids[5], shift_ids[0][0], "pending", False),   # Siddharth pending
        (event_ids[1], volunteer_ids[4], shift_ids[1][0], "approved", True),   # Neha -> Health Camp
        (event_ids[2], volunteer_ids[3], shift_ids[2][0], "approved", True),   # Vikram -> Yamuna Plantation
        (event_ids[3], volunteer_ids[6], shift_ids[3][0], "approved", True),   # Fatima -> Meal Pack
        (event_ids[4], volunteer_ids[8], shift_ids[4][0], "approved", True),   # Pooja -> Bandra Beach
        (event_ids[5], volunteer_ids[10], shift_ids[5][0], "approved", True),  # Sneha -> Mumbai Women Digital (full)
        (event_ids[5], volunteer_ids[9], shift_ids[5][1], "approved", True),   # Karan -> Mumbai Women Digital (full)
        (event_ids[7], volunteer_ids[1], shift_ids[7][0], "approved", True),   # Rohan -> Completed Drill
        (event_ids[7], volunteer_ids[3], shift_ids[7][1], "approved", True),   # Vikram -> Completed Drill
    ]

    for ev_id, vol_id, sh_id, app_status, assign_shift in sample_apps:
        await db.applications.insert_one(
            {
                "event_id": ev_id,
                "volunteer_id": vol_id,
                "preferred_shift_id": sh_id,
                "note": "Happy to support this initiative.",
                "status": app_status,
                "review_note": "Verified fit" if app_status == "approved" else "",
                "reviewed_by": admin_id if app_status == "approved" else None,
                "reviewed_at": now if app_status == "approved" else None,
                "created_at": now - timedelta(days=2),
            }
        )
        if assign_shift and app_status == "approved":
            await db.shifts.update_one({"_id": sh_id}, {"$addToSet": {"assigned_volunteer_ids": vol_id}})

    await db.notifications.insert_one(
        {
            "user_id": volunteer_ids[0],
            "type": "application_status",
            "title": "Application Approved: Weekend Literacy & STEM Camp",
            "body": "You are approved for the Morning Setup & Intake Shift.",
            "link": f"/events/{event_ids[0]}",
            "read": False,
            "channels": ["in_app"],
            "created_at": now,
        }
    )

    extras = await ensure_demo_extras(db, demo_pin=resolved_pin)

    return {
        "status": "seeded",
        "admin_email": "admin@sevaconnect.org",
        "coordinators": ["coord.north@sevaconnect.org", "coord.west@sevaconnect.org"],
        "volunteers_count": len(volunteer_ids),
        "events_count": len(event_ids),
        **extras,
    }


async def _run_cli() -> None:
    _assert_dev_seed_allowed()
    db = await connect_to_mongo()
    try:
        result = await seed_database(db)
        print("Seed result:", result)
    finally:
        await close_mongo_connection()


if __name__ == "__main__":
    try:
        asyncio.run(_run_cli())
    except Exception as exc:
        print(f"Seed aborted: {exc}", file=sys.stderr)
        raise SystemExit(1)
