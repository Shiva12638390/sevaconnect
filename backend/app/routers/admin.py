from datetime import datetime
import json
import re
from typing import Literal
from fastapi import APIRouter, Depends, Query, Response
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.dependencies import get_db, require_roles
from app.models.schemas import oid_str
from app.services.pdf_service import build_csv_bytes, render_audit_logs_pdf
from app.services.time_service import ensure_utc, format_ist

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _build_audit_query(
    *,
    action: str | None,
    resource_type: str | None,
    actor_role: str | None,
    q: str | None,
    date_from: datetime | None,
    date_to: datetime | None,
) -> dict:
    query: dict = {}
    if action:
        query["action"] = action.strip()
    if resource_type:
        query["resource_type"] = resource_type.strip()
    if actor_role:
        query["actor_role"] = actor_role.strip()
    if date_from or date_to:
        created_q: dict = {}
        if date_from:
            created_q["$gte"] = ensure_utc(date_from)
        if date_to:
            created_q["$lte"] = ensure_utc(date_to)
        query["created_at"] = created_q
    if q:
        safe_q = re.escape(q.strip())
        query["$or"] = [
            {"action": {"$regex": safe_q, "$options": "i"}},
            {"resource_type": {"$regex": safe_q, "$options": "i"}},
            {"resource_id": {"$regex": safe_q, "$options": "i"}},
            {"actor_id": {"$regex": safe_q, "$options": "i"}},
            {"actor_role": {"$regex": safe_q, "$options": "i"}},
            {"ip_address": {"$regex": safe_q, "$options": "i"}},
        ]
    return query


def _serialize_audit_doc(d: dict) -> dict:
    return {
        "id": oid_str(d["_id"]),
        "actor_id": d.get("actor_id"),
        "actor_role": d.get("actor_role"),
        "action": d.get("action"),
        "resource_type": d.get("resource_type"),
        "resource_id": d.get("resource_id"),
        "details": d.get("details", {}),
        "before_value": d.get("before_value"),
        "after_value": d.get("after_value"),
        "ip_address": d.get("ip_address"),
        "created_at": d.get("created_at"),
    }


@router.get("/audit-logs")
async def list_audit_logs(
    action: str | None = Query(default=None),
    resource_type: str | None = Query(default=None),
    actor_role: str | None = Query(default=None),
    q: str | None = Query(default=None),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=500),
    limit: int | None = Query(default=None, ge=1, le=500),
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    eff_size = limit if limit is not None else page_size
    query = _build_audit_query(
        action=action,
        resource_type=resource_type,
        actor_role=actor_role,
        q=q,
        date_from=date_from,
        date_to=date_to,
    )
    total = await db.audit_logs.count_documents(query)
    skip = (page - 1) * eff_size
    docs = await db.audit_logs.find(query).sort("created_at", -1).skip(skip).limit(eff_size).to_list(length=eff_size)
    items = [_serialize_audit_doc(d) for d in docs]
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": eff_size,
    }


@router.get("/audit-logs/export.{ext}")
async def export_audit_logs(
    ext: Literal["csv", "pdf"],
    action: str | None = Query(default=None),
    resource_type: str | None = Query(default=None),
    actor_role: str | None = Query(default=None),
    q: str | None = Query(default=None),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    admin_user: dict = Depends(require_roles("admin")),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    query = _build_audit_query(
        action=action,
        resource_type=resource_type,
        actor_role=actor_role,
        q=q,
        date_from=date_from,
        date_to=date_to,
    )
    docs = await db.audit_logs.find(query).sort("created_at", -1).to_list(length=2000)

    filter_parts = [
        f"action={action or 'all'}",
        f"resource={resource_type or 'all'}",
        f"role={actor_role or 'all'}",
    ]
    if q:
        filter_parts.append(f"q={q}")
    if date_from:
        filter_parts.append(f"from={format_ist(date_from)}")
    if date_to:
        filter_parts.append(f"to={format_ist(date_to)}")
    filters_desc = ", ".join(filter_parts)

    if ext == "pdf":
        pdf_bytes = render_audit_logs_pdf(docs, filters_desc)
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": 'attachment; filename="audit-logs.pdf"'},
        )

    headers = [
        "ID",
        "Timestamp (IST)",
        "Actor Role",
        "Actor ID",
        "Action",
        "Resource Type",
        "Resource ID",
        "Before Value",
        "After Value",
        "Details",
        "IP Address",
    ]
    rows = [
        [
            oid_str(d["_id"]),
            format_ist(d.get("created_at")),
            d.get("actor_role") or "",
            d.get("actor_id") or "",
            d.get("action") or "",
            d.get("resource_type") or "",
            d.get("resource_id") or "",
            json.dumps(d.get("before_value"), default=str, ensure_ascii=False) if d.get("before_value") is not None else "",
            json.dumps(d.get("after_value"), default=str, ensure_ascii=False) if d.get("after_value") is not None else "",
            json.dumps(d.get("details", {}), default=str, ensure_ascii=False),
            d.get("ip_address") or "",
        ]
        for d in docs
    ]
    csv_bytes = build_csv_bytes(headers, rows)
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="audit-logs.csv"'},
    )
