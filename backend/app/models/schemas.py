from datetime import datetime
from typing import Any, Literal
from bson import ObjectId
from pydantic import BaseModel, EmailStr, Field, field_validator

from app.services.security import PIN_PATTERN

UserRole = Literal["admin", "coordinator", "volunteer"]
UserStatus = Literal["pending", "approved", "rejected", "suspended"]
BackgroundCheckStatus = Literal["not_required", "pending", "in_progress", "cleared", "flagged"]
EventStatus = Literal["open", "full", "completed", "cancelled"]
ApplicationStatus = Literal["pending", "approved", "rejected", "withdrawn"]
LanguageCode = Literal["en", "hi"]


def oid_str(val: Any) -> str:
    return str(val) if isinstance(val, ObjectId) else str(val or "")


def parse_oid(val: str) -> ObjectId | None:
    try:
        return ObjectId(val)
    except Exception:
        return None


class EmergencyContact(BaseModel):
    name: str = Field(default="", max_length=100)
    relation: str = Field(default="", max_length=60)
    phone: str = Field(default="", max_length=30)


class AvailabilityConfig(BaseModel):
    days: list[str] = Field(default_factory=list)  # e.g. ["sat", "sun"]
    slots: list[str] = Field(default_factory=list)  # e.g. ["morning", "afternoon", "evening"]


class NotificationPrefs(BaseModel):
    email: bool = True
    sms: bool = False
    push: bool = True
    nearby_alerts: bool = True


# ---------------- Auth Schemas ----------------
class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=120)
    phone: str = Field(default="", max_length=30)
    skills: list[str] = Field(default_factory=list)
    languages: list[str] = Field(default_factory=lambda: ["en"])
    availability: AvailabilityConfig = Field(default_factory=AvailabilityConfig)
    emergency_contact: EmergencyContact = Field(default_factory=EmergencyContact)
    address: str = Field(default="", max_length=240)
    city: str = Field(default="", max_length=80)
    pincode: str = Field(default="", max_length=20)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    alert_radius_km: int = Field(default=25, ge=5, le=100)
    preferred_language: LanguageCode = "en"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class GoogleAuthRequest(BaseModel):
    id_token: str = Field(min_length=10)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=16, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=16)


class QrPinUpdateRequest(BaseModel):
    pin: str = Field(min_length=6, max_length=12)
    current_password: str | None = Field(default=None, max_length=128)
    current_pin: str | None = Field(default=None, max_length=12)

    @field_validator("pin")
    @classmethod
    def check_pin_digits(cls, v: str) -> str:
        if not PIN_PATTERN.fullmatch(v):
            raise ValueError("QR PIN must be 6 to 12 numeric digits.")
        return v


# ---------------- Volunteer / User Schemas ----------------
class VolunteerProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=30)
    bio: str | None = Field(default=None, max_length=500)
    skills: list[str] | None = None
    languages: list[str] | None = None
    availability: AvailabilityConfig | None = None
    emergency_contact: EmergencyContact | None = None
    address: str | None = Field(default=None, max_length=240)
    city: str | None = Field(default=None, max_length=80)
    pincode: str | None = Field(default=None, max_length=20)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    alert_radius_km: int | None = Field(default=None, ge=5, le=100)
    notification_prefs: NotificationPrefs | None = None
    preferred_language: LanguageCode | None = None


class UserStatusUpdate(BaseModel):
    status: UserStatus
    reason: str = Field(default="", max_length=300)


class BackgroundCheckUpdate(BaseModel):
    background_check_status: BackgroundCheckStatus
    notes: str = Field(default="", max_length=300)


class UserRoleUpdate(BaseModel):
    role: UserRole


# ---------------- Events & Shifts Schemas ----------------
class EventCreate(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    description: str = Field(min_length=10, max_length=4000)
    cause: str = Field(min_length=2, max_length=80)
    start_at: datetime
    end_at: datetime
    address: str = Field(min_length=3, max_length=240)
    city: str = Field(min_length=2, max_length=80)
    pincode: str = Field(default="", max_length=20)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    geofence_radius_m: int = Field(default=250, ge=50, le=5000)
    require_geofence: bool = False
    required_skills: list[str] = Field(default_factory=list)
    volunteers_needed: int = Field(ge=1, le=5000)
    coordinator_ids: list[str] = Field(default_factory=list)


class EventUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=160)
    description: str | None = Field(default=None, min_length=10, max_length=4000)
    cause: str | None = Field(default=None, min_length=2, max_length=80)
    start_at: datetime | None = None
    end_at: datetime | None = None
    address: str | None = Field(default=None, min_length=3, max_length=240)
    city: str | None = Field(default=None, min_length=2, max_length=80)
    pincode: str | None = Field(default=None, max_length=20)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    geofence_radius_m: int | None = Field(default=None, ge=50, le=5000)
    require_geofence: bool | None = None
    required_skills: list[str] | None = None
    volunteers_needed: int | None = Field(default=None, ge=1, le=5000)
    coordinator_ids: list[str] | None = None


class EventStatusUpdate(BaseModel):
    status: EventStatus


class ShiftCreate(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    description: str = Field(default="", max_length=1000)
    start_at: datetime
    end_at: datetime
    capacity: int = Field(ge=1, le=1000)
    required_skills: list[str] = Field(default_factory=list)


class ShiftUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    start_at: datetime | None = None
    end_at: datetime | None = None
    capacity: int | None = Field(default=None, ge=1, le=1000)
    required_skills: list[str] | None = None


# ---------------- Applications & Push Schemas ----------------
class ApplicationCreate(BaseModel):
    preferred_shift_id: str | None = None
    note: str = Field(default="", max_length=600)


class ApplicationReview(BaseModel):
    status: Literal["approved", "rejected"]
    review_note: str = Field(default="", max_length=400)


class PushSubscriptionKeys(BaseModel):
    p256dh: str = Field(min_length=10)
    auth: str = Field(min_length=6)


class PushSubscriptionCreate(BaseModel):
    endpoint: str = Field(min_length=10, max_length=1000)
    keys: PushSubscriptionKeys


class PushSubscriptionDelete(BaseModel):
    endpoint: str = Field(min_length=10, max_length=1000)


# ---------------- QR & Attendance Schemas ----------------
class QrLoginRequest(BaseModel):
    qr_token: str = Field(min_length=20, max_length=2000)
    pin: str = Field(min_length=6, max_length=12)


class VolunteerQrScanRequest(BaseModel):
    qr_token: str = Field(min_length=20, max_length=2000)
    event_id: str
    shift_id: str | None = None
    action: Literal["auto", "checkin", "checkout"] = "auto"
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    scanned_at_offline: datetime | None = None


class EventSelfCheckInRequest(BaseModel):
    qr_token: str = Field(min_length=20, max_length=2000)
    shift_id: str | None = None
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)


class ManualAttendanceRequest(BaseModel):
    event_id: str
    shift_id: str | None = None
    volunteer_id: str | None = None
    check_in_at: datetime
    check_out_at: datetime
    notes: str = Field(default="", max_length=500)


class AttendanceApprovalRequest(BaseModel):
    approval_status: Literal["approved", "adjusted", "rejected"]
    adjusted_hours: float | None = Field(default=None, ge=0.0, le=48.0)
    notes: str = Field(default="", max_length=500)


# ---------------- Phase 4 Schemas ----------------
class AnnouncementCreate(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    body: str = Field(min_length=5, max_length=4000)
    scope: Literal["global", "event"] = "global"
    event_id: str | None = None
    target_role: Literal["all", "volunteer", "coordinator"] = "all"
    pinned: bool = False


class EventMessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=2000)


class BulkCommunicationRequest(BaseModel):
    subject: str = Field(min_length=3, max_length=160)
    body: str = Field(min_length=5, max_length=5000)
    channels: list[Literal["email", "sms", "in_app"]] = Field(default_factory=lambda: ["email", "in_app"])
    role: UserRole | None = "volunteer"
    status_filter: UserStatus | None = "approved"
    city: str | None = None
    skill: str | None = None
    event_id: str | None = None


class EmergencyCalloutCreate(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    message: str = Field(min_length=5, max_length=2000)
    urgency: Literal["high", "critical"] = "critical"
    city: str | None = None
    pincode: str | None = None
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    radius_km: float = Field(default=25.0, ge=1.0, le=100.0)
    required_skills: list[str] = Field(default_factory=list)
    event_id: str | None = None


class FeedbackCreate(BaseModel):
    rating: int = Field(ge=1, le=5)
    organization_rating: int = Field(ge=1, le=5)
    safety_rating: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=2000)
    anonymous: bool = False


# ---------------- Document Serializers ----------------
def serialize_user(doc: dict, *, include_private_doc_meta: bool = True) -> dict:
    coords = (doc.get("location") or {}).get("coordinates")
    lat = coords[1] if coords and len(coords) == 2 else None
    lng = coords[0] if coords and len(coords) == 2 else None
    id_doc = doc.get("id_document")
    avatar = doc.get("photo_file")
    out = {
        "id": oid_str(doc.get("_id")),
        "email": doc.get("email"),
        "role": doc.get("role", "volunteer"),
        "status": doc.get("status", "pending"),
        "background_check_status": doc.get("background_check_status", "not_required"),
        "background_check_notes": doc.get("background_check_notes", ""),
        "full_name": doc.get("full_name", ""),
        "phone": doc.get("phone", ""),
        "bio": doc.get("bio", ""),
        "skills": doc.get("skills", []),
        "languages": doc.get("languages", []),
        "availability": doc.get("availability", {"days": [], "slots": []}),
        "emergency_contact": doc.get("emergency_contact", {"name": "", "relation": "", "phone": ""}),
        "address": doc.get("address", ""),
        "city": doc.get("city", ""),
        "pincode": doc.get("pincode", ""),
        "lat": lat,
        "lng": lng,
        "alert_radius_km": doc.get("alert_radius_km", 25),
        "notification_prefs": doc.get("notification_prefs", {"email": True, "sms": False, "push": True, "nearby_alerts": True}),
        "preferred_language": doc.get("preferred_language", "en"),
        "has_avatar": bool(avatar),
        "has_id_document": bool(id_doc),
        "has_qr_pin": bool(doc.get("qr_pin_hash")),
        "qr_version": doc.get("qr_version", 1),
        "total_verified_hours": doc.get("total_verified_hours", 0.0),
        "events_completed": doc.get("events_completed", 0),
        "badges": doc.get("badges", []),
        "created_at": doc.get("created_at"),
        "updated_at": doc.get("updated_at"),
    }
    if include_private_doc_meta and id_doc:
        out["id_document_meta"] = {
            "original_name": id_doc.get("original_name"),
            "mime_type": id_doc.get("mime_type"),
            "size_bytes": id_doc.get("size_bytes"),
            "uploaded_at": id_doc.get("uploaded_at"),
        }
    return out


def serialize_event(doc: dict, *, distance_km: float | None = None) -> dict:
    coords = (doc.get("location") or {}).get("coordinates")
    lat = coords[1] if coords and len(coords) == 2 else None
    lng = coords[0] if coords and len(coords) == 2 else None
    approved_count = int(doc.get("approved_count", 0))
    volunteers_needed = int(doc.get("volunteers_needed", 0))
    out = {
        "id": oid_str(doc.get("_id")),
        "title": doc.get("title", ""),
        "description": doc.get("description", ""),
        "cause": doc.get("cause", ""),
        "start_at": doc.get("start_at"),
        "end_at": doc.get("end_at"),
        "address": doc.get("address", ""),
        "city": doc.get("city", ""),
        "pincode": doc.get("pincode", ""),
        "lat": lat,
        "lng": lng,
        "geofence_radius_m": doc.get("geofence_radius_m", 250),
        "require_geofence": bool(doc.get("require_geofence", False)),
        "required_skills": doc.get("required_skills", []),
        "volunteers_needed": volunteers_needed,
        "approved_count": approved_count,
        "open_spots": max(0, volunteers_needed - approved_count),
        "status": doc.get("status", "open"),
        "coordinator_ids": [oid_str(cid) for cid in doc.get("coordinator_ids", [])],
        "created_by": oid_str(doc.get("created_by")),
        "created_at": doc.get("created_at"),
        "updated_at": doc.get("updated_at"),
    }
    if distance_km is not None:
        out["distance_km"] = distance_km
    return out


def serialize_shift(doc: dict, *, current_user_id: str | None = None) -> dict:
    assigned = [oid_str(uid) for uid in doc.get("assigned_volunteer_ids", [])]
    capacity = int(doc.get("capacity", 0))
    return {
        "id": oid_str(doc.get("_id")),
        "event_id": oid_str(doc.get("event_id")),
        "title": doc.get("title", ""),
        "description": doc.get("description", ""),
        "start_at": doc.get("start_at"),
        "end_at": doc.get("end_at"),
        "capacity": capacity,
        "assigned_count": len(assigned),
        "open_spots": max(0, capacity - len(assigned)),
        "assigned_volunteer_ids": assigned,
        "is_signed_up": bool(current_user_id and current_user_id in assigned),
        "required_skills": doc.get("required_skills", []),
        "created_at": doc.get("created_at"),
    }


def serialize_application(doc: dict) -> dict:
    return {
        "id": oid_str(doc.get("_id")),
        "event_id": oid_str(doc.get("event_id")),
        "volunteer_id": oid_str(doc.get("volunteer_id")),
        "preferred_shift_id": oid_str(doc["preferred_shift_id"]) if doc.get("preferred_shift_id") else None,
        "note": doc.get("note", ""),
        "status": doc.get("status", "pending"),
        "review_note": doc.get("review_note", ""),
        "reviewed_by": oid_str(doc["reviewed_by"]) if doc.get("reviewed_by") else None,
        "reviewed_at": doc.get("reviewed_at"),
        "created_at": doc.get("created_at"),
    }


def serialize_attendance(doc: dict) -> dict:
    return {
        "id": oid_str(doc.get("_id")),
        "event_id": oid_str(doc.get("event_id")),
        "shift_id": oid_str(doc["shift_id"]) if doc.get("shift_id") else None,
        "volunteer_id": oid_str(doc.get("volunteer_id")),
        "check_in_at": doc.get("check_in_at"),
        "check_out_at": doc.get("check_out_at"),
        "duration_hours": float(doc.get("duration_hours", 0.0)),
        "method": doc.get("method", "manual"),
        "checked_in_by": oid_str(doc["checked_in_by"]) if doc.get("checked_in_by") else None,
        "approval_status": doc.get("approval_status", "pending"),
        "approved_by": oid_str(doc["approved_by"]) if doc.get("approved_by") else None,
        "notes": doc.get("notes", ""),
        "created_at": doc.get("created_at"),
    }


def serialize_qr_scan(doc: dict) -> dict:
    return {
        "id": oid_str(doc.get("_id")),
        "scan_type": doc.get("scan_type"),
        "jti": doc.get("jti"),
        "token_version": doc.get("token_version"),
        "actor_user_id": oid_str(doc.get("actor_user_id")) if doc.get("actor_user_id") else None,
        "target_user_id": oid_str(doc.get("target_user_id")) if doc.get("target_user_id") else None,
        "event_id": oid_str(doc.get("event_id")) if doc.get("event_id") else None,
        "outcome": doc.get("outcome"),
        "reason": doc.get("reason", ""),
        "geo": doc.get("geo"),
        "ip_address": doc.get("ip_address"),
        "scanned_at": doc.get("scanned_at"),
    }
