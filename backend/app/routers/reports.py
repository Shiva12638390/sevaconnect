from datetime import datetime
import io
import zipfile
from typing import Literal
from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request, Response, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.dependencies import assert_event_staff, get_current_user, get_db, require_roles
from app.models.schemas import oid_str, parse_oid
from app.services.audit_service import log_audit
from app.services.pdf_service import (
    build_csv_bytes,
    build_xlsx_bytes,
    load_avatar_data_uri,
    render_admin_hours_report_pdf,
    render_certificates_pdf,
    render_event_attendance_sheet_pdf,
    render_hours_summary_pdf,
    render_impact_report_pdf,
    render_shift_schedule_pdf,
    render_volunteer_directory_pdf,
    render_volunteer_id_cards_pdf,
    render_volunteer_profile_pdf,
)
from app.services.qr_service import (
    issue_event_qr_token,
    issue_volunteer_qr_token,
    render_qr_data_uri,
)
from app.services.rate_limit_service import get_client_ip
from app.services.time_service import ensure_utc, format_ist, format_ist_date

router = APIRouter(prefix="/api/reports", tags=["reports"])


def _pdf_response(pdf_bytes: bytes, filename: str) -> Response:
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


async def _resolve_target_volunteer(db: AsyncIOMotorDatabase, current_user: dict, user_id: str | None) -> dict:
    if not user_id or user_id == oid_str(current_user["_id"]):
        return current_user
    if current_user["role"] != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only Admins can generate reports for other users.")
    target_oid = parse_oid(user_id)
    if not target_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Volunteer not found.")
    doc = await db.users.find_one({"_id": target_oid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Volunteer not found.")
    return doc


async def _format_id_card_entry(db: AsyncIOMotorDatabase, vol: dict) -> dict:
    token, exp = issue_volunteer_qr_token(vol)
    em = vol.get("emergency_contact") or {}
    return {
        "id": oid_str(vol["_id"]),
        "full_name": vol.get("full_name", ""),
        "initials": (vol.get("full_name") or "V")[:1].upper(),
        "status": vol.get("status", "pending"),
        "city": vol.get("city", ""),
        "phone": vol.get("phone", ""),
        "skills_text": ", ".join(vol.get("skills", [])),
        "emergency_text": f"{em.get('name', '')} {em.get('phone', '')}".strip(),
        "qr_version": int(vol.get("qr_version", 1)),
        "expires_date": format_ist_date(exp),
        "qr_uri": render_qr_data_uri(token),
        "avatar_uri": await load_avatar_data_uri(db, vol),
    }


@router.get("/volunteers/me/id-card.pdf")
async def download_volunteer_id_card_pdf(
    user_id: str | None = Query(default=None),
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    vol = await _resolve_target_volunteer(db, current_user, user_id)
    if vol.get("status") != "approved":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Volunteer must be approved to download ID card.")
    card = await _format_id_card_entry(db, vol)
    pdf_bytes = render_volunteer_id_cards_pdf([card])
    return _pdf_response(pdf_bytes, f"volunteer-id-{oid_str(vol['_id'])}.pdf")


@router.get("/volunteers/me/certificate/{event_id}.pdf")
async def download_certificate_pdf(
    event_id: str,
    volunteer_id: str | None = Query(default=None),
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")

    if volunteer_id and volunteer_id != oid_str(current_user["_id"]):
        assert_event_staff(current_user, event_doc)
        vol_oid = parse_oid(volunteer_id)
        vol = await db.users.find_one({"_id": vol_oid}) if vol_oid else None
        if not vol:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Volunteer not found.")
    else:
        vol = current_user

    approved_att = await db.attendance.find(
        {
            "event_id": ev_oid,
            "volunteer_id": vol["_id"],
            "approval_status": {"$in": ["approved", "adjusted"]},
        }
    ).to_list(length=100)
    if not approved_att:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Approved attendance is required before downloading an event certificate.",
        )

    hours = round(sum(float(a.get("duration_hours", 0.0)) for a in approved_att), 2)
    ref_code = f"SC-{event_id[-6:].upper()}-{oid_str(vol['_id'])[-6:].upper()}"
    cert_data = {
        "volunteer_name": vol.get("full_name", ""),
        "event_title": event_doc.get("title", ""),
        "cause": event_doc.get("cause", ""),
        "city": event_doc.get("city", ""),
        "event_date": format_ist_date(event_doc["start_at"]),
        "hours": hours,
        "ref_code": ref_code,
        "qr_uri": render_qr_data_uri(f"SevaConnectCert:{ref_code}:{vol.get('full_name', '')}:{hours}h"),
    }
    pdf_bytes = render_certificates_pdf([cert_data])
    return _pdf_response(pdf_bytes, f"certificate-{event_id}.pdf")


@router.get("/volunteers/me/hours.pdf")
async def download_hours_summary_pdf(
    user_id: str | None = Query(default=None),
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    vol = await _resolve_target_volunteer(db, current_user, user_id)
    atts = await db.attendance.find({"volunteer_id": vol["_id"]}).sort("check_in_at", -1).to_list(length=500)
    ev_ids = list({a["event_id"] for a in atts})
    events = await db.events.find({"_id": {"$in": ev_ids}}).to_list(length=200)
    ev_map = {e["_id"]: e.get("title", "") for e in events}
    rows = [
        {
            "event_title": ev_map.get(a["event_id"], "Event"),
            "check_in": format_ist(a["check_in_at"]),
            "check_out": format_ist(a["check_out_at"]) if a.get("check_out_at") else "—",
            "method": a.get("method", ""),
            "approval_status": a.get("approval_status", "pending"),
            "hours": a.get("duration_hours", 0.0),
        }
        for a in atts
    ]
    total_hours = round(
        sum(float(a.get("duration_hours", 0.0)) for a in atts if a.get("approval_status") in ("approved", "adjusted")),
        2,
    )
    pdf_bytes = render_hours_summary_pdf(vol, rows, total_hours)
    return _pdf_response(pdf_bytes, f"hours-summary-{oid_str(vol['_id'])}.pdf")


@router.get("/volunteers/me/schedule.pdf")
async def download_schedule_pdf(
    user_id: str | None = Query(default=None),
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    vol = await _resolve_target_volunteer(db, current_user, user_id)
    shifts = await db.shifts.find({"assigned_volunteer_ids": vol["_id"]}).sort("start_at", 1).to_list(length=200)
    ev_ids = list({s["event_id"] for s in shifts})
    events = await db.events.find({"_id": {"$in": ev_ids}}).to_list(length=200)
    ev_map = {e["_id"]: e for e in events}
    rows = []
    for sh in shifts:
        ev = ev_map.get(sh["event_id"], {})
        rows.append(
            {
                "event_title": ev.get("title", "Event"),
                "shift_title": sh.get("title", ""),
                "start": format_ist(sh["start_at"]),
                "end": format_ist(sh["end_at"]),
                "venue": f"{ev.get('address', '')}, {ev.get('city', '')}".strip(", "),
            }
        )
    pdf_bytes = render_shift_schedule_pdf(vol, rows)
    return _pdf_response(pdf_bytes, f"shift-schedule-{oid_str(vol['_id'])}.pdf")


@router.get("/admin/volunteers.pdf")
async def download_admin_volunteers_pdf(
    status_filter: str | None = Query(default=None, alias="status"),
    city: str | None = None,
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    query: dict = {"role": "volunteer"}
    if status_filter:
        query["status"] = status_filter
    if city:
        query["city"] = city
    vols = await db.users.find(query).sort("full_name", 1).to_list(length=1000)
    pdf_bytes = render_volunteer_directory_pdf(vols, f"status={status_filter or 'all'}, city={city or 'all'}")
    return _pdf_response(pdf_bytes, "volunteers-directory.pdf")


@router.get("/admin/volunteers/{user_id}.pdf")
async def download_admin_volunteer_profile_pdf(
    user_id: str,
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    vol_oid = parse_oid(user_id)
    if not vol_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Volunteer not found.")
    vol = await db.users.find_one({"_id": vol_oid})
    if not vol:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Volunteer not found.")
    atts = await db.attendance.find({"volunteer_id": vol_oid}).sort("check_in_at", -1).to_list(length=200)
    ev_ids = list({a["event_id"] for a in atts})
    events = await db.events.find({"_id": {"$in": ev_ids}}).to_list(length=200)
    ev_map = {e["_id"]: e.get("title", "") for e in events}
    rows = [
        {
            "event_title": ev_map.get(a["event_id"], "Event"),
            "check_in": format_ist(a["check_in_at"]),
            "hours": a.get("duration_hours", 0.0),
            "approval_status": a.get("approval_status", "pending"),
        }
        for a in atts
    ]
    pdf_bytes = render_volunteer_profile_pdf(vol, rows)
    return _pdf_response(pdf_bytes, f"volunteer-profile-{user_id}.pdf")


@router.get("/events/{event_id}/attendance-sheet.pdf")
async def download_event_attendance_sheet_pdf(
    event_id: str,
    staff: dict = Depends(require_roles("admin", "coordinator")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    assert_event_staff(staff, event_doc)

    apps = await db.applications.find({"event_id": ev_oid, "status": "approved"}).to_list(length=500)
    vol_ids = [a["volunteer_id"] for a in apps]
    vols = await db.users.find({"_id": {"$in": vol_ids}}).sort("full_name", 1).to_list(length=500)
    roster = [
        {
            "full_name": v.get("full_name", ""),
            "email": v.get("email", ""),
            "phone": v.get("phone", ""),
            "app_status": "Approved",
        }
        for v in vols
    ]
    token, _, _, _ = issue_event_qr_token(event_doc)
    ev_ctx = {**event_doc, "start_str": format_ist(event_doc["start_at"])}
    pdf_bytes = render_event_attendance_sheet_pdf(ev_ctx, roster, render_qr_data_uri(token))
    return _pdf_response(pdf_bytes, f"attendance-sheet-{event_id}.pdf")


@router.get("/admin/hours.pdf")
async def download_admin_hours_pdf(
    event_id: str | None = Query(default=None),
    volunteer_id: str | None = Query(default=None),
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    query: dict = {}
    if event_id:
        ev_oid = parse_oid(event_id)
        if not ev_oid:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid event_id.")
        query["event_id"] = ev_oid
    if volunteer_id:
        vol_oid = parse_oid(volunteer_id)
        if not vol_oid:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid volunteer_id.")
        query["volunteer_id"] = vol_oid

    atts = await db.attendance.find(query).sort("check_in_at", -1).to_list(length=1000)
    ev_ids = list({a["event_id"] for a in atts})
    vol_ids = list({a["volunteer_id"] for a in atts})
    events = await db.events.find({"_id": {"$in": ev_ids}}).to_list(length=300)
    vols = await db.users.find({"_id": {"$in": vol_ids}}).to_list(length=500)
    ev_map = {e["_id"]: e.get("title", "") for e in events}
    vol_map = {v["_id"]: v.get("full_name", "") for v in vols}

    rows = [
        {
            "volunteer_name": vol_map.get(a["volunteer_id"], "Volunteer"),
            "event_title": ev_map.get(a["event_id"], "Event"),
            "check_in": format_ist(a["check_in_at"]),
            "method": a.get("method", ""),
            "approval_status": a.get("approval_status", "pending"),
            "hours": float(a.get("duration_hours", 0.0)),
        }
        for a in atts
    ]
    total_hours = round(sum(r["hours"] for r in rows), 2)
    pdf_bytes = render_admin_hours_report_pdf(rows, total_hours, f"event={event_id or 'all'}, volunteer={volunteer_id or 'all'}")
    return _pdf_response(pdf_bytes, "admin-hours-report.pdf")


@router.get("/admin/impact.pdf")
async def download_impact_report_pdf(
    period: Literal["monthly", "annual"] = Query(default="monthly"),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    from_utc = ensure_utc(date_from) if date_from else None
    to_utc = ensure_utc(date_to) if date_to else None

    event_query: dict = {}
    if from_utc and to_utc:
        event_query = {"start_at": {"$lte": to_utc}, "end_at": {"$gte": from_utc}}
    elif from_utc:
        event_query = {"end_at": {"$gte": from_utc}}
    elif to_utc:
        event_query = {"start_at": {"$lte": to_utc}}

    att_query: dict = {"approval_status": {"$in": ["approved", "adjusted"]}}
    if from_utc or to_utc:
        att_range: dict = {}
        if from_utc:
            att_range["$gte"] = from_utc
        if to_utc:
            att_range["$lte"] = to_utc
        att_query["check_in_at"] = att_range

    vols = await db.users.find({"role": "volunteer", "status": "approved"}).to_list(length=None)
    events = await db.events.find(event_query).to_list(length=None)
    atts = await db.attendance.find(att_query).to_list(length=None)

    reported_hours = round(sum(float(a.get("duration_hours", 0.0)) for a in atts), 2)

    ev_by_id = {e["_id"]: e for e in events}
    missing_ev_ids = list({a["event_id"] for a in atts if a.get("event_id") and a["event_id"] not in ev_by_id})
    if missing_ev_ids:
        extra_evs = await db.events.find({"_id": {"$in": missing_ev_ids}}).to_list(length=None)
        for e in extra_evs:
            ev_by_id[e["_id"]] = e

    cause_stats: dict[str, dict] = {}
    for ev in events:
        c = ev.get("cause", "General")
        cause_stats.setdefault(c, {"cause": c, "events": 0, "hours": 0.0})
        cause_stats[c]["events"] += 1
    for a in atts:
        ev = ev_by_id.get(a.get("event_id"))
        if ev:
            c = ev.get("cause", "General")
            cause_stats.setdefault(c, {"cause": c, "events": 0, "hours": 0.0})
            cause_stats[c]["hours"] += float(a.get("duration_hours", 0.0))

    max_val = max((max(v["hours"], v["events"] * 4.0) for v in cause_stats.values()), default=1.0)
    cause_rows = []
    for v in sorted(cause_stats.values(), key=lambda x: (-x["hours"], -x["events"])):
        metric = max(v["hours"], v["events"] * 4.0)
        cause_rows.append(
            {
                "cause": v["cause"],
                "events": v["events"],
                "hours": round(v["hours"], 2),
                "bar_width": max(18, int((metric / max_val) * 240)),
            }
        )

    vol_hours: dict = {}
    vol_events: dict = {}
    for a in atts:
        vid = a.get("volunteer_id")
        if not vid:
            continue
        vol_hours[vid] = round(vol_hours.get(vid, 0.0) + float(a.get("duration_hours", 0.0)), 2)
        vol_events.setdefault(vid, set()).add(a.get("event_id"))

    if from_utc or to_utc:
        top_vols = sorted(
            [
                {
                    "full_name": v.get("full_name", ""),
                    "city": v.get("city", ""),
                    "total_verified_hours": vol_hours.get(v["_id"], 0.0),
                    "events_completed": len(vol_events.get(v["_id"], set())),
                }
                for v in vols
            ],
            key=lambda x: (-x["total_verified_hours"], -x["events_completed"]),
        )[:8]
    else:
        top_vols = sorted(vols, key=lambda x: -float(x.get("total_verified_hours", 0.0)))[:8]

    summary = {
        "approved_volunteers": len(vols),
        "total_events": len(events),
        "total_hours": reported_hours,
        "estimated_value": int(reported_hours * 300),
    }
    label = "Monthly" if period == "monthly" else "Annual"
    if from_utc or to_utc:
        from_s = format_ist_date(from_utc) if from_utc else "Start"
        to_s = format_ist_date(to_utc) if to_utc else "Present"
        label = f"{label} ({from_s} - {to_s})"
    pdf_bytes = render_impact_report_pdf(summary, cause_rows, top_vols, label)
    return _pdf_response(pdf_bytes, f"sevaconnect-{period}-impact-report.pdf")


@router.get("/admin/bulk-certificates.zip")
async def download_bulk_certificates(
    event_id: str,
    format_type: Literal["zip", "pdf"] = Query(default="zip", alias="format"),
    request: Request = None,
    staff: dict = Depends(require_roles("admin", "coordinator")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    ev_oid = parse_oid(event_id)
    if not ev_oid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    event_doc = await db.events.find_one({"_id": ev_oid})
    if not event_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    assert_event_staff(staff, event_doc)

    atts = await db.attendance.find(
        {"event_id": ev_oid, "approval_status": {"$in": ["approved", "adjusted"]}}
    ).to_list(length=500)
    if not atts:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No approved attendees found for this event.")

    hours_by_vol: dict = {}
    for a in atts:
        hours_by_vol[a["volunteer_id"]] = hours_by_vol.get(a["volunteer_id"], 0.0) + float(a.get("duration_hours", 0.0))

    vols = await db.users.find({"_id": {"$in": list(hours_by_vol.keys())}}).to_list(length=500)
    certs_data = []
    for vol in vols:
        hrs = round(hours_by_vol[vol["_id"]], 2)
        ref_code = f"SC-{event_id[-6:].upper()}-{oid_str(vol['_id'])[-6:].upper()}"
        certs_data.append(
            {
                "volunteer_name": vol.get("full_name", ""),
                "event_title": event_doc.get("title", ""),
                "cause": event_doc.get("cause", ""),
                "city": event_doc.get("city", ""),
                "event_date": format_ist_date(event_doc["start_at"]),
                "hours": hrs,
                "ref_code": ref_code,
                "qr_uri": render_qr_data_uri(f"SevaConnectCert:{ref_code}:{vol.get('full_name', '')}:{hrs}h"),
            }
        )

    await log_audit(
        db,
        actor_id=oid_str(staff["_id"]),
        actor_role=staff["role"],
        action="bulk_certificates_exported",
        resource_type="event",
        resource_id=event_id,
        details={"count": len(certs_data), "format": format_type},
        ip_address=get_client_ip(request) if request else None,
    )

    if format_type == "pdf":
        return _pdf_response(render_certificates_pdf(certs_data), f"bulk-certificates-{event_id}.pdf")

    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for cert in certs_data:
            safe_name = "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in cert["volunteer_name"])
            zf.writestr(f"{safe_name}_{cert['ref_code']}.pdf", render_certificates_pdf([cert]))
    return Response(
        content=zip_buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="bulk-certificates-{event_id}.zip"'},
    )


@router.post("/admin/bulk-id-cards.pdf")
async def download_bulk_id_cards_pdf(
    user_ids: list[str] | None = Body(default=None, embed=True),
    request: Request = None,
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    query: dict = {"role": "volunteer", "status": "approved"}
    if user_ids:
        oids = [parse_oid(uid) for uid in user_ids if parse_oid(uid)]
        query["_id"] = {"$in": oids}
    vols = await db.users.find(query).sort("full_name", 1).to_list(length=300)
    if not vols:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No approved volunteers matched.")

    cards = [await _format_id_card_entry(db, v) for v in vols]
    await log_audit(
        db,
        actor_id=oid_str(admin_user["_id"]),
        actor_role="admin",
        action="bulk_id_cards_exported",
        resource_type="user",
        details={"count": len(cards)},
        ip_address=get_client_ip(request) if request else None,
    )
    return _pdf_response(render_volunteer_id_cards_pdf(cards), "bulk-volunteer-id-cards.pdf")


@router.get("/exports/{dataset}.{ext}")
async def export_dataset(
    dataset: Literal["volunteers", "events", "attendance", "impact"],
    ext: Literal["csv", "xlsx"],
    event_id: str | None = Query(default=None),
    staff: dict = Depends(require_roles("admin", "coordinator")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    # Coordinators are strictly limited to attendance exports for their assigned events
    if staff["role"] == "coordinator":
        if dataset != "attendance" or not event_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Coordinators can only export attendance for a specific assigned event.",
            )
        ev_oid = parse_oid(event_id)
        event_doc = await db.events.find_one({"_id": ev_oid}) if ev_oid else None
        if not event_doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
        assert_event_staff(staff, event_doc)

    if dataset == "volunteers":
        vols = await db.users.find({"role": "volunteer"}).sort("full_name", 1).to_list(length=1000)
        headers = ["ID", "Name", "Email", "Phone", "City", "Pincode", "Status", "Background Check", "Skills", "Verified Hours"]
        rows = [
            [
                oid_str(v["_id"]),
                v.get("full_name", ""),
                v.get("email", ""),
                v.get("phone", ""),
                v.get("city", ""),
                v.get("pincode", ""),
                v.get("status", ""),
                v.get("background_check_status", ""),
                ", ".join(v.get("skills", [])),
                float(v.get("total_verified_hours", 0.0)),
            ]
            for v in vols
        ]
    elif dataset == "events":
        events = await db.events.find({}).sort("start_at", 1).to_list(length=500)
        headers = ["ID", "Title", "Cause", "City", "Start (IST)", "End (IST)", "Status", "Approved", "Needed"]
        rows = [
            [
                oid_str(e["_id"]),
                e.get("title", ""),
                e.get("cause", ""),
                e.get("city", ""),
                format_ist(e["start_at"]),
                format_ist(e["end_at"]),
                e.get("status", ""),
                int(e.get("approved_count", 0)),
                int(e.get("volunteers_needed", 0)),
            ]
            for e in events
        ]
    elif dataset == "attendance":
        query: dict = {}
        if event_id:
            ev_oid = parse_oid(event_id)
            if not ev_oid:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid event_id.")
            query["event_id"] = ev_oid
        atts = await db.attendance.find(query).sort("check_in_at", -1).to_list(length=1000)
        ev_map = {e["_id"]: e.get("title", "") for e in await db.events.find({}).to_list(length=500)}
        vol_map = {v["_id"]: v.get("full_name", "") for v in await db.users.find({}).to_list(length=1000)}
        headers = ["ID", "Volunteer", "Event", "Check-In (IST)", "Check-Out (IST)", "Method", "Approval", "Hours"]
        rows = [
            [
                oid_str(a["_id"]),
                vol_map.get(a["volunteer_id"], ""),
                ev_map.get(a["event_id"], ""),
                format_ist(a["check_in_at"]),
                format_ist(a["check_out_at"]) if a.get("check_out_at") else "",
                a.get("method", ""),
                a.get("approval_status", ""),
                float(a.get("duration_hours", 0.0)),
            ]
            for a in atts
        ]
    else:  # impact
        events = await db.events.find({}).to_list(length=500)
        by_cause: dict[str, list] = {}
        for ev in events:
            c = ev.get("cause", "General")
            by_cause.setdefault(c, [0, 0])
            by_cause[c][0] += 1
            by_cause[c][1] += int(ev.get("approved_count", 0))
        headers = ["Cause", "Events Count", "Approved Volunteer Slots"]
        rows = [[c, vals[0], vals[1]] for c, vals in sorted(by_cause.items())]

    if ext == "csv":
        data = build_csv_bytes(headers, rows)
        return Response(
            content=data,
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{dataset}.csv"'},
        )

    data = build_xlsx_bytes(dataset.title(), headers, rows)
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{dataset}.xlsx"'},
    )
