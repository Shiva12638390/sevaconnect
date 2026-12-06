"""One-off CLI script to create the initial Admin account from environment variables.

Never hardcodes passwords. Reads ADMIN_EMAIL and ADMIN_PASSWORD from the environment.

Usage (from backend/ with .env or production env vars configured):
  ADMIN_EMAIL=director@my-ngo.org ADMIN_PASSWORD=... python -m scripts.create_admin
"""
import argparse
import asyncio
import os
import sys
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import EmailStr, TypeAdapter, ValidationError

from app.database import close_mongo_connection, connect_to_mongo
from app.services.audit_service import log_audit
from app.services.security import hash_secret, utcnow, validate_password_strength

_email_adapter = TypeAdapter(EmailStr)


async def create_admin_from_env(
    db: AsyncIOMotorDatabase,
    *,
    email: str | None = None,
    password: str | None = None,
    full_name: str | None = None,
    city: str | None = None,
    update_existing: bool = False,
) -> dict:
    raw_email = (email if email is not None else os.getenv("ADMIN_EMAIL", "")).strip().lower()
    raw_password = password if password is not None else os.getenv("ADMIN_PASSWORD", "")
    resolved_name = (full_name if full_name is not None else os.getenv("ADMIN_FULL_NAME", "NGO Administrator")).strip()
    resolved_city = (city if city is not None else os.getenv("ADMIN_CITY", "")).strip()

    if not raw_email or not raw_password:
        raise ValueError("Both ADMIN_EMAIL and ADMIN_PASSWORD environment variables must be set.")

    try:
        validated_email = str(_email_adapter.validate_python(raw_email)).lower()
    except ValidationError as exc:
        raise ValueError(f"Invalid ADMIN_EMAIL: {raw_email}") from exc

    if raw_password != raw_password.strip():
        raise ValueError("ADMIN_PASSWORD must not start or end with whitespace.")
    pw_err = validate_password_strength(raw_password)
    if pw_err:
        raise ValueError(pw_err)
    if len(resolved_name) < 2:
        raise ValueError("ADMIN_FULL_NAME must be at least 2 characters.")

    now = utcnow()
    existing = await db.users.find_one({"email": validated_email})
    if existing:
        if not update_existing:
            raise ValueError(
                f"Account '{validated_email}' already exists. Pass --update-existing to reset password/promote."
            )
        await db.users.update_one(
            {"_id": existing["_id"]},
            {
                "$set": {
                    "password_hash": hash_secret(raw_password),
                    "role": "admin",
                    "status": "approved",
                    "background_check_status": "cleared",
                    "full_name": resolved_name,
                    "city": resolved_city or existing.get("city", ""),
                    "updated_at": now,
                }
            },
        )
        await db.refresh_tokens.update_many({"user_id": existing["_id"]}, {"$set": {"revoked": True}})
        await log_audit(
            db,
            actor_id=str(existing["_id"]),
            actor_role="admin",
            action="initial_admin_updated",
            resource_type="user",
            resource_id=str(existing["_id"]),
        )
        return {"action": "updated", "id": str(existing["_id"]), "email": validated_email}

    doc = {
        "email": validated_email,
        "password_hash": hash_secret(raw_password),
        "role": "admin",
        "status": "approved",
        "background_check_status": "cleared",
        "background_check_notes": "Provisioned via create_admin script",
        "full_name": resolved_name,
        "phone": "",
        "bio": "",
        "skills": [],
        "languages": ["en"],
        "availability": {"days": [], "slots": []},
        "emergency_contact": {"name": "", "relation": "", "phone": ""},
        "address": "",
        "city": resolved_city,
        "pincode": "",
        "alert_radius_km": 50,
        "notification_prefs": {"email": True, "sms": False, "push": True, "nearby_alerts": True},
        "preferred_language": "en",
        "accepted_terms": True,
        "terms_accepted_at": now,
        "qr_version": 1,
        "qr_grace_version": None,
        "qr_grace_until": None,
        "qr_rotated_at": now,
        "qr_pin_hash": None,
        "total_verified_hours": 0.0,
        "events_completed": 0,
        "badges": [],
        "created_at": now,
        "updated_at": now,
    }
    res = await db.users.insert_one(doc)
    await log_audit(
        db,
        actor_id=str(res.inserted_id),
        actor_role="admin",
        action="initial_admin_created",
        resource_type="user",
        resource_id=str(res.inserted_id),
    )
    return {"action": "created", "id": str(res.inserted_id), "email": validated_email}


async def _run_cli(update_existing: bool) -> int:
    db = await connect_to_mongo()
    try:
        result = await create_admin_from_env(db, update_existing=update_existing)
        print(f"Admin account {result['action']}: id={result['id']} email={result['email']}")
        return 0
    except Exception as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    finally:
        await close_mongo_connection()


def main() -> None:
    parser = argparse.ArgumentParser(description="Create the initial NGO Admin account from ADMIN_EMAIL/ADMIN_PASSWORD.")
    parser.add_argument(
        "--update-existing",
        action="store_true",
        help="Update an existing account with matching ADMIN_EMAIL to approved admin with the new password.",
    )
    args = parser.parse_args()
    raise SystemExit(asyncio.run(_run_cli(update_existing=args.update_existing)))


if __name__ == "__main__":
    main()
