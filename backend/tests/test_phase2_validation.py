from datetime import datetime, timedelta, timezone
import pytest
from mongomock_motor import AsyncMongoMockClient

from scripts.cleanup_completed_event_titles import cleanup_completed_event_titles, strip_completed_suffix
from tests.conftest import auth_headers, login_as


@pytest.mark.asyncio
async def test_pydantic_validation_parity_and_rejections(client):
    admin = await login_as(client, "admin@sevaconnect.org")
    priya = await login_as(client, "priya.sharma@example.org")

    # 1. Registration rejects whitespace-only name, bad pincode, weak password, mismatched coords
    bad_reg = await client.post(
        "/api/auth/register",
        json={
            "email": "bad.vol@example.org",
            "password": "onlyletters",
            "full_name": "   ",
            "phone": "123",
            "pincode": "012345",
            "lat": 28.6,
        },
    )
    assert bad_reg.status_code == 422

    # 2. Profile update rejects bad phone & bad pincode, allows Unicode Devanagari name
    bad_prof = await client.put(
        "/api/volunteers/me",
        json={"pincode": "11001", "phone": "abc123"},
        headers=auth_headers(priya["access_token"]),
    )
    assert bad_prof.status_code == 422

    ok_prof = await client.put(
        "/api/volunteers/me",
        json={"full_name": "  प्रिया शर्मा (Priya Sharma)  ", "pincode": "110001", "phone": "+91-9810010001"},
        headers=auth_headers(priya["access_token"]),
    )
    assert ok_prof.status_code == 200
    assert ok_prof.json()["full_name"] == "प्रिया शर्मा (Priya Sharma)"

    # 3. Event & Shift reject whitespace title, end_at <= start_at, and bad pincode
    now = datetime.now(timezone.utc)
    bad_event = await client.post(
        "/api/events",
        json={
            "title": "   ",
            "description": "Valid enough description here.",
            "cause": "Education",
            "start_at": (now + timedelta(days=3)).isoformat(),
            "end_at": (now + timedelta(days=2)).isoformat(),
            "address": "Connaught Place",
            "city": "New Delhi",
            "pincode": "11000",
            "volunteers_needed": 5,
        },
        headers=auth_headers(admin["access_token"]),
    )
    assert bad_event.status_code == 422

    events = (await client.get("/api/events", headers=auth_headers(admin["access_token"]))).json()["items"]
    ev_id = events[0]["id"]

    bad_shift = await client.post(
        f"/api/events/{ev_id}/shifts",
        json={
            "title": "  ",
            "start_at": (now + timedelta(days=3)).isoformat(),
            "end_at": (now + timedelta(days=3)).isoformat(),
            "capacity": 5,
        },
        headers=auth_headers(admin["access_token"]),
    )
    assert bad_shift.status_code == 422

    # 4. Event announcement without event_id and empty bulk channels rejected cleanly (422)
    bad_ann = await client.post(
        "/api/announcements",
        json={"title": "Event Update", "body": "Bring water bottles.", "scope": "event", "event_id": "   "},
        headers=auth_headers(admin["access_token"]),
    )
    assert bad_ann.status_code == 422

    bad_bulk = await client.post(
        "/api/communications/bulk",
        json={"subject": "Notice", "body": "Check schedule", "channels": []},
        headers=auth_headers(admin["access_token"]),
    )
    assert bad_bulk.status_code == 422


@pytest.mark.asyncio
async def test_seed_has_no_completed_suffix_and_cleanup_script_works(test_db):
    events = await test_db.events.find({}).to_list(length=50)
    assert any(e["status"] == "completed" for e in events)
    assert all("(Completed)" not in e["title"] for e in events)

    assert strip_completed_suffix("Emergency Flood Preparedness Drill (Completed)") == "Emergency Flood Preparedness Drill"
    assert strip_completed_suffix("  Beach Cleanup (completed)  ") == "Beach Cleanup"
    assert strip_completed_suffix("Normal Event Title") == "Normal Event Title"

    mock_client = AsyncMongoMockClient()
    temp_db = mock_client["cleanup_test_db"]
    await temp_db.events.insert_many(
        [
            {"title": "Emergency Flood Preparedness Drill (Completed)", "status": "completed"},
            {"title": "Weekend Literacy & STEM Camp", "status": "open"},
        ]
    )

    dry = await cleanup_completed_event_titles(temp_db, apply=False)
    assert dry["mode"] == "dry-run"
    assert dry["matched"] == 1
    assert dry["updated"] == 0

    applied = await cleanup_completed_event_titles(temp_db, apply=True)
    assert applied["mode"] == "apply"
    assert applied["matched"] == 1
    assert applied["updated"] == 1

    cleaned = await temp_db.events.find_one({"status": "completed"})
    assert cleaned["title"] == "Emergency Flood Preparedness Drill"
