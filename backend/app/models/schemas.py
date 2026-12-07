from datetime import datetime, timedelta, timezone
import re
from typing import Any, Literal
import unicodedata
from bson import ObjectId
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.services.security import PIN_PATTERN, validate_password_strength

UserRole = Literal["admin", "coordinator", "volunteer"]
UserStatus = Literal["pending", "approved", "rejected", "suspended"]
BackgroundCheckStatus = Literal["not_required", "pending", "in_progress", "cleared", "flagged"]
EventStatus = Literal["open", "full", "completed", "cancelled"]
ApplicationStatus = Literal["pending", "approved", "rejected", "withdrawn"]
LanguageCode = Literal["en", "hi"]

INDIAN_PINCODE_RE = re.compile(r"^[1-9]\d{5}$")
PHONE_ALLOWED_RE = re.compile(r"^[+\d\s\-()]+$")
ALLOWED_EMERGENCY_RELATIONS = {
    "parent": "Parent",
    "spouse": "Spouse",
    "sibling": "Sibling",
    "friend": "Friend",
    "other": "Other",
}

FULL_NAME_MIN = 2
FULL_NAME_MAX = 50
CITY_MIN = 2
CITY_MAX = 40
ADDRESS_MAX = 120
MAX_SKILL_ITEMS = 10
MAX_SKILL_LEN = 30
MAX_LANGUAGE_ITEMS = 10
MAX_LANGUAGE_LEN = 30


def _ensure_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


def _clean_text(value: str) -> str:
    normalized = unicodedata.normalize("NFKC", value or "")
    return re.sub(r"\s+", " ", normalized).strip()


def _detect_allowed_script(ch: str) -> str | None:
    """Classify a single Unicode letter/mark into one allowed script, rejecting IPA/Greek/Cyrillic lookalikes."""
    cp = ord(ch)
    cat = unicodedata.category(ch)
    if not (cat.startswith("L") or cat.startswith("M")):
        return None
    # Latin: Basic Latin letters, Latin-1 Supplement letters, Latin Extended-A, standard combining marks
    if (
        (0x0041 <= cp <= 0x005A)
        or (0x0061 <= cp <= 0x007A)
        or (0x00C0 <= cp <= 0x00D6)
        or (0x00D8 <= cp <= 0x00F6)
        or (0x00F8 <= cp <= 0x00FF)
        or (0x0100 <= cp <= 0x017F)
        or (0x0300 <= cp <= 0x036F)
    ):
        return "latin"
    if (0x0900 <= cp <= 0x0963) or (0x0971 <= cp <= 0x097F):
        return "devanagari"
    if (0x0980 <= cp <= 0x09E3) or (0x09EA <= cp <= 0x09FF):
        return "bengali"
    if (0x0A00 <= cp <= 0x0A65) or (0x0A70 <= cp <= 0x0A7F):
        return "gurmukhi"
    if (0x0A80 <= cp <= 0x0AE5) or (0x0AF0 <= cp <= 0x0AFF):
        return "gujarati"
    if (0x0B00 <= cp <= 0x0B65) or (0x0B70 <= cp <= 0x0B7F):
        return "odia"
    if (0x0B80 <= cp <= 0x0BE5) or (0x0BF0 <= cp <= 0x0BFF):
        return "tamil"
    if (0x0C00 <= cp <= 0x0C65) or (0x0C70 <= cp <= 0x0C7F):
        return "telugu"
    if (0x0C80 <= cp <= 0x0CE5) or (0x0CF0 <= cp <= 0x0CFF):
        return "kannada"
    if (0x0D00 <= cp <= 0x0D65) or (0x0D70 <= cp <= 0x0D7F):
        return "malayalam"
    return None


def _validate_single_script_name(
    value: str | None,
    label: str,
    min_len: int,
    max_len: int,
    *,
    allow_empty: bool = False,
) -> str | None:
    if value is None:
        return None
    cleaned = _clean_text(value).replace("\u2019", "'")
    if allow_empty and cleaned == "":
        return ""
    if len(cleaned) < min_len:
        raise ValueError(f"{label} must be at least {min_len} characters.")
    if len(cleaned) > max_len:
        raise ValueError(f"{label} must be at most {max_len} characters.")

    scripts: set[str] = set()
    letter_count = 0
    for ch in cleaned:
        if ch in (" ", ".", "'", "-"):
            continue
        script = _detect_allowed_script(ch)
        if script is None:
            raise ValueError(
                f"{label} may only use letters from one script (Latin or a single Indian script) plus spaces, ., ', or -."
            )
        scripts.add(script)
        if unicodedata.category(ch).startswith("L"):
            letter_count += 1

    if letter_count < 2:
        raise ValueError(f"{label} must contain at least 2 letters.")
    if len(scripts) > 1:
        raise ValueError(f"{label} cannot mix letters from multiple scripts.")
    return cleaned


def _validate_required_text(value: str, label: str, min_len: int, max_len: int) -> str:
    cleaned = _clean_text(value)
    if len(cleaned) < min_len:
        raise ValueError(f"{label} must be at least {min_len} characters.")
    if len(cleaned) > max_len:
        raise ValueError(f"{label} must be at most {max_len} characters.")
    return cleaned


def _validate_optional_text(
    value: str | None,
    label: str,
    min_len: int,
    max_len: int,
    *,
    allow_empty: bool = False,
) -> str | None:
    if value is None:
        return None
    cleaned = _clean_text(value)
    if allow_empty and cleaned == "":
        return ""
    if len(cleaned) < min_len:
        raise ValueError(f"{label} must be at least {min_len} characters.")
    if len(cleaned) > max_len:
        raise ValueError(f"{label} must be at most {max_len} characters.")
    return cleaned


def _validate_pincode(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = _clean_text(value)
    if cleaned == "":
        return ""
    if not INDIAN_PINCODE_RE.fullmatch(cleaned):
        raise ValueError("Pincode must be a valid 6-digit Indian postal code (e.g. 110001).")
    return cleaned


def _validate_phone(value: str | None, label: str = "Phone") -> str | None:
    if value is None:
        return None
    cleaned = _clean_text(value)
    if cleaned == "":
        return ""
    if not PHONE_ALLOWED_RE.fullmatch(cleaned):
        raise ValueError(f"{label} may contain only digits, spaces, +, -, and parentheses.")
    digits = re.sub(r"\D", "", cleaned)
    if not (10 <= len(digits) <= 15):
        raise ValueError(f"{label} must contain 10 to 15 digits.")
    return cleaned


def _validate_string_list(items: list[str] | None, label: str, max_items: int = 25, max_item_len: int = 50) -> list[str] | None:
    if items is None:
        return None
    cleaned: list[str] = []
    seen: set[str] = set()
    for raw in items:
        item = _clean_text(raw)
        if not item:
            continue
        if len(item) > max_item_len:
            raise ValueError(f"Each {label} entry must be at most {max_item_len} characters.")
        key = item.lower()
        if key not in seen:
            seen.add(key)
            cleaned.append(item)
    if len(cleaned) > max_items:
        raise ValueError(f"{label} may contain at most {max_items} items.")
    return cleaned


def _validate_coord_pair(lat: float | None, lng: float | None) -> None:
    if (lat is None) != (lng is None):
        raise ValueError("Both latitude and longitude must be provided together.")


def oid_str(val: Any) -> str:
    return str(val) if isinstance(val, ObjectId) else str(val or "")


def parse_oid(val: str) -> ObjectId | None:
    try:
        return ObjectId(val)
    except Exception:
        return None


class EmergencyContact(BaseModel):
    name: str = Field(default="", max_length=FULL_NAME_MAX)
    relation: str = Field(default="", max_length=30)
    phone: str = Field(default="", max_length=30)

    @field_validator("name")
    @classmethod
    def check_contact_name(cls, v: str) -> str:
        return _validate_single_script_name(
            v, "Emergency contact name", FULL_NAME_MIN, FULL_NAME_MAX, allow_empty=True
        ) or ""

    @field_validator("relation")
    @classmethod
    def check_contact_relation(cls, v: str) -> str:
        cleaned = _clean_text(v)
        if not cleaned:
            return ""
        canonical = ALLOWED_EMERGENCY_RELATIONS.get(cleaned.lower())
        if not canonical:
            raise ValueError("Emergency contact relation must be Parent, Spouse, Sibling, Friend, or Other.")
        return canonical

    @field_validator("phone")
    @classmethod
    def check_contact_phone(cls, v: str) -> str:
        return _validate_phone(v, "Emergency phone") or ""


class AvailabilityConfig(BaseModel):
    days: list[str] = Field(default_factory=list)  # e.g. ["sat", "sun"]
    slots: list[str] = Field(default_factory=list)  # e.g. ["morning", "afternoon", "evening"]

    @field_validator("days", "slots")
    @classmethod
    def clean_availability_items(cls, v: list[str]) -> list[str]:
        return _validate_string_list(v, "availability", max_items=10, max_item_len=20) or []


class NotificationPrefs(BaseModel):
    email: bool = True
    sms: bool = False
    push: bool = True
    nearby_alerts: bool = True


# ---------------- Auth Schemas ----------------
class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=FULL_NAME_MIN, max_length=FULL_NAME_MAX)
    phone: str = Field(default="", max_length=30)
    skills: list[str] = Field(default_factory=list)
    languages: list[str] = Field(default_factory=lambda: ["en"])
    availability: AvailabilityConfig = Field(default_factory=AvailabilityConfig)
    emergency_contact: EmergencyContact = Field(default_factory=EmergencyContact)
    address: str = Field(default="", max_length=ADDRESS_MAX)
    city: str = Field(default="", max_length=CITY_MAX)
    pincode: str = Field(default="", max_length=20)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    alert_radius_km: int = Field(default=25, ge=5, le=100)
    preferred_language: LanguageCode = "en"
    accepted_terms: bool = True

    @field_validator("accepted_terms")
    @classmethod
    def check_terms_accepted(cls, v: bool) -> bool:
        if v is not True:
            raise ValueError("You must accept the Privacy Policy and Terms of Service.")
        return v

    @field_validator("password")
    @classmethod
    def check_password_strength(cls, v: str) -> str:
        if v != v.strip():
            raise ValueError("Password must not start or end with whitespace.")
        err = validate_password_strength(v)
        if err:
            raise ValueError(err)
        return v

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, v: str) -> str:
        return _validate_single_script_name(v, "Full name", FULL_NAME_MIN, FULL_NAME_MAX) or ""

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        return _validate_phone(v, "Phone") or ""

    @field_validator("city")
    @classmethod
    def check_city(cls, v: str) -> str:
        return _validate_single_script_name(v, "City", CITY_MIN, CITY_MAX, allow_empty=True) or ""

    @field_validator("address")
    @classmethod
    def clean_address(cls, v: str) -> str:
        return _validate_optional_text(v, "Address", 0, ADDRESS_MAX, allow_empty=True) or ""

    @field_validator("pincode")
    @classmethod
    def check_pincode(cls, v: str) -> str:
        return _validate_pincode(v) or ""

    @field_validator("skills")
    @classmethod
    def check_skills(cls, v: list[str]) -> list[str]:
        return _validate_string_list(v, "skills", max_items=MAX_SKILL_ITEMS, max_item_len=MAX_SKILL_LEN) or []

    @field_validator("languages")
    @classmethod
    def check_languages(cls, v: list[str]) -> list[str]:
        return _validate_string_list(v, "languages", max_items=MAX_LANGUAGE_ITEMS, max_item_len=MAX_LANGUAGE_LEN) or ["en"]

    @model_validator(mode="after")
    def check_coords(self) -> "RegisterRequest":
        _validate_coord_pair(self.lat, self.lng)
        return self


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class GoogleAuthRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id_token: str = Field(min_length=10)


class ForgotPasswordRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr


class ResetPasswordRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: str = Field(min_length=16, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("token")
    @classmethod
    def check_token(cls, v: str) -> str:
        return _validate_required_text(v, "Reset token", 16, 256)

    @field_validator("new_password")
    @classmethod
    def check_new_password(cls, v: str) -> str:
        if v != v.strip():
            raise ValueError("Password must not start or end with whitespace.")
        err = validate_password_strength(v)
        if err:
            raise ValueError(err)
        return v


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=16)


class QrPinUpdateRequest(BaseModel):
    pin: str = Field(min_length=6, max_length=12)
    current_password: str | None = Field(default=None, max_length=128)
    current_pin: str | None = Field(default=None, max_length=12)

    @field_validator("pin")
    @classmethod
    def check_pin_digits(cls, v: str) -> str:
        cleaned = _clean_text(v)
        if not PIN_PATTERN.fullmatch(cleaned):
            raise ValueError("QR PIN must be 6 to 12 numeric digits.")
        return cleaned


class DeleteAccountRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    confirm_text: str = Field(min_length=1, max_length=32)
    current_password: str | None = Field(default=None, max_length=128)

    @field_validator("confirm_text")
    @classmethod
    def check_delete_phrase(cls, v: str) -> str:
        if _clean_text(v).upper() != "DELETE":
            raise ValueError("Type DELETE to confirm account deletion.")
        return "DELETE"


# ---------------- Volunteer / User Schemas ----------------
class VolunteerProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=FULL_NAME_MIN, max_length=FULL_NAME_MAX)
    phone: str | None = Field(default=None, max_length=30)
    bio: str | None = Field(default=None, max_length=500)
    skills: list[str] | None = None
    languages: list[str] | None = None
    availability: AvailabilityConfig | None = None
    emergency_contact: EmergencyContact | None = None
    address: str | None = Field(default=None, max_length=ADDRESS_MAX)
    city: str | None = Field(default=None, max_length=CITY_MAX)
    pincode: str | None = Field(default=None, max_length=20)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    alert_radius_km: int | None = Field(default=None, ge=5, le=100)
    notification_prefs: NotificationPrefs | None = None
    preferred_language: LanguageCode | None = None

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, v: str | None) -> str | None:
        return _validate_single_script_name(v, "Full name", FULL_NAME_MIN, FULL_NAME_MAX)

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str | None) -> str | None:
        return _validate_phone(v, "Phone")

    @field_validator("bio")
    @classmethod
    def clean_optional_bio(cls, v: str | None) -> str | None:
        return _validate_optional_text(v, "Bio", 0, 500, allow_empty=True)

    @field_validator("address")
    @classmethod
    def clean_optional_address(cls, v: str | None) -> str | None:
        return _validate_optional_text(v, "Address", 0, ADDRESS_MAX, allow_empty=True)

    @field_validator("city")
    @classmethod
    def check_city(cls, v: str | None) -> str | None:
        return _validate_single_script_name(v, "City", CITY_MIN, CITY_MAX, allow_empty=True)

    @field_validator("pincode")
    @classmethod
    def check_pincode(cls, v: str | None) -> str | None:
        return _validate_pincode(v)

    @field_validator("skills")
    @classmethod
    def check_skills(cls, v: list[str] | None) -> list[str] | None:
        return _validate_string_list(v, "skills", max_items=MAX_SKILL_ITEMS, max_item_len=MAX_SKILL_LEN)

    @field_validator("languages")
    @classmethod
    def check_languages(cls, v: list[str] | None) -> list[str] | None:
        return _validate_string_list(v, "languages", max_items=MAX_LANGUAGE_ITEMS, max_item_len=MAX_LANGUAGE_LEN)

    @model_validator(mode="after")
    def check_coords(self) -> "VolunteerProfileUpdate":
        _validate_coord_pair(self.lat, self.lng)
        return self


class UserStatusUpdate(BaseModel):
    status: UserStatus
    reason: str = Field(default="", max_length=300)

    @field_validator("reason")
    @classmethod
    def clean_reason(cls, v: str) -> str:
        return _clean_text(v)


class BackgroundCheckUpdate(BaseModel):
    background_check_status: BackgroundCheckStatus
    notes: str = Field(default="", max_length=300)

    @field_validator("notes")
    @classmethod
    def clean_notes(cls, v: str) -> str:
        return _clean_text(v)


class UserRoleUpdate(BaseModel):
    role: UserRole


class CoordinatorProvisionRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(default="", max_length=FULL_NAME_MAX)
    city: str = Field(default="", max_length=CITY_MAX)

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, v: str) -> str:
        return _validate_single_script_name(v, "Full name", FULL_NAME_MIN, FULL_NAME_MAX, allow_empty=True) or ""

    @field_validator("city")
    @classmethod
    def check_city(cls, v: str) -> str:
        return _validate_single_script_name(v, "City", CITY_MIN, CITY_MAX, allow_empty=True) or ""


# ---------------- Events & Shifts Schemas ----------------
class EventCreate(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    description: str = Field(min_length=10, max_length=4000)
    cause: str = Field(min_length=2, max_length=80)
    start_at: datetime
    end_at: datetime
    address: str = Field(min_length=3, max_length=ADDRESS_MAX)
    city: str = Field(min_length=CITY_MIN, max_length=CITY_MAX)
    pincode: str = Field(default="", max_length=20)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    geofence_radius_m: int = Field(default=250, ge=50, le=5000)
    require_geofence: bool = False
    required_skills: list[str] = Field(default_factory=list)
    volunteers_needed: int = Field(ge=1, le=5000)
    coordinator_ids: list[str] = Field(default_factory=list)

    @field_validator("title")
    @classmethod
    def check_title(cls, v: str) -> str:
        return _validate_required_text(v, "Event title", 3, 160)

    @field_validator("description")
    @classmethod
    def check_description(cls, v: str) -> str:
        return _validate_required_text(v, "Event description", 10, 4000)

    @field_validator("cause")
    @classmethod
    def check_cause(cls, v: str) -> str:
        return _validate_required_text(v, "Cause", 2, 80)

    @field_validator("address")
    @classmethod
    def check_address(cls, v: str) -> str:
        return _validate_required_text(v, "Address", 3, ADDRESS_MAX)

    @field_validator("city")
    @classmethod
    def check_city(cls, v: str) -> str:
        return _validate_single_script_name(v, "City", CITY_MIN, CITY_MAX) or ""

    @field_validator("pincode")
    @classmethod
    def check_pincode(cls, v: str) -> str:
        return _validate_pincode(v) or ""

    @field_validator("required_skills")
    @classmethod
    def check_required_skills(cls, v: list[str]) -> list[str]:
        return _validate_string_list(v, "required_skills", max_items=MAX_SKILL_ITEMS, max_item_len=MAX_SKILL_LEN) or []

    @model_validator(mode="after")
    def check_schedule_and_coords(self) -> "EventCreate":
        _validate_coord_pair(self.lat, self.lng)
        if _ensure_utc(self.end_at) <= _ensure_utc(self.start_at):
            raise ValueError("Event end time must be after start time.")
        return self


class EventUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=160)
    description: str | None = Field(default=None, min_length=10, max_length=4000)
    cause: str | None = Field(default=None, min_length=2, max_length=80)
    start_at: datetime | None = None
    end_at: datetime | None = None
    address: str | None = Field(default=None, min_length=3, max_length=ADDRESS_MAX)
    city: str | None = Field(default=None, min_length=CITY_MIN, max_length=CITY_MAX)
    pincode: str | None = Field(default=None, max_length=20)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    geofence_radius_m: int | None = Field(default=None, ge=50, le=5000)
    require_geofence: bool | None = None
    required_skills: list[str] | None = None
    volunteers_needed: int | None = Field(default=None, ge=1, le=5000)
    coordinator_ids: list[str] | None = None

    @field_validator("title")
    @classmethod
    def check_title(cls, v: str | None) -> str | None:
        return _validate_optional_text(v, "Event title", 3, 160)

    @field_validator("description")
    @classmethod
    def check_description(cls, v: str | None) -> str | None:
        return _validate_optional_text(v, "Event description", 10, 4000)

    @field_validator("cause")
    @classmethod
    def check_cause(cls, v: str | None) -> str | None:
        return _validate_optional_text(v, "Cause", 2, 80)

    @field_validator("address")
    @classmethod
    def check_address(cls, v: str | None) -> str | None:
        return _validate_optional_text(v, "Address", 3, ADDRESS_MAX)

    @field_validator("city")
    @classmethod
    def check_city(cls, v: str | None) -> str | None:
        return _validate_single_script_name(v, "City", CITY_MIN, CITY_MAX)

    @field_validator("pincode")
    @classmethod
    def check_pincode(cls, v: str | None) -> str | None:
        return _validate_pincode(v)

    @field_validator("required_skills")
    @classmethod
    def check_required_skills(cls, v: list[str] | None) -> list[str] | None:
        return _validate_string_list(v, "required_skills", max_items=MAX_SKILL_ITEMS, max_item_len=MAX_SKILL_LEN)

    @model_validator(mode="after")
    def check_schedule_and_coords(self) -> "EventUpdate":
        _validate_coord_pair(self.lat, self.lng)
        if self.start_at is not None and self.end_at is not None:
            if _ensure_utc(self.end_at) <= _ensure_utc(self.start_at):
                raise ValueError("Event end time must be after start time.")
        return self


class EventStatusUpdate(BaseModel):
    status: EventStatus


class ShiftCreate(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    description: str = Field(default="", max_length=1000)
    start_at: datetime
    end_at: datetime
    capacity: int = Field(ge=1, le=1000)
    required_skills: list[str] = Field(default_factory=list)

    @field_validator("title")
    @classmethod
    def check_title(cls, v: str) -> str:
        return _validate_required_text(v, "Shift title", 2, 120)

    @field_validator("description")
    @classmethod
    def clean_desc(cls, v: str) -> str:
        return _clean_text(v)

    @field_validator("required_skills")
    @classmethod
    def check_skills(cls, v: list[str]) -> list[str]:
        return _validate_string_list(v, "required_skills", max_items=MAX_SKILL_ITEMS, max_item_len=MAX_SKILL_LEN) or []

    @model_validator(mode="after")
    def check_times(self) -> "ShiftCreate":
        if _ensure_utc(self.end_at) <= _ensure_utc(self.start_at):
            raise ValueError("Shift end time must be after start time.")
        return self


class ShiftUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    start_at: datetime | None = None
    end_at: datetime | None = None
    capacity: int | None = Field(default=None, ge=1, le=1000)
    required_skills: list[str] | None = None

    @field_validator("title")
    @classmethod
    def check_title(cls, v: str | None) -> str | None:
        return _validate_optional_text(v, "Shift title", 2, 120)

    @field_validator("description")
    @classmethod
    def clean_desc(cls, v: str | None) -> str | None:
        return _clean_text(v) if v is not None else None

    @field_validator("required_skills")
    @classmethod
    def check_skills(cls, v: list[str] | None) -> list[str] | None:
        return _validate_string_list(v, "required_skills", max_items=MAX_SKILL_ITEMS, max_item_len=MAX_SKILL_LEN)

    @model_validator(mode="after")
    def check_times(self) -> "ShiftUpdate":
        if self.start_at is not None and self.end_at is not None:
            if _ensure_utc(self.end_at) <= _ensure_utc(self.start_at):
                raise ValueError("Shift end time must be after start time.")
        return self


# ---------------- Applications & Push Schemas ----------------
class ApplicationCreate(BaseModel):
    preferred_shift_id: str | None = None
    note: str = Field(default="", max_length=600)

    @field_validator("note")
    @classmethod
    def clean_note(cls, v: str) -> str:
        return _clean_text(v)


class ApplicationReview(BaseModel):
    status: Literal["approved", "rejected"]
    review_note: str = Field(default="", max_length=400)

    @field_validator("review_note")
    @classmethod
    def clean_review_note(cls, v: str) -> str:
        return _clean_text(v)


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

    @field_validator("qr_token")
    @classmethod
    def clean_qr_token(cls, v: str) -> str:
        return _validate_required_text(v, "QR token", 20, 2000)

    @field_validator("pin")
    @classmethod
    def check_pin_digits(cls, v: str) -> str:
        cleaned = _clean_text(v)
        if not PIN_PATTERN.fullmatch(cleaned):
            raise ValueError("QR PIN must be 6 to 12 numeric digits.")
        return cleaned


class DeleteAccountRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    confirm_text: str = Field(min_length=1, max_length=32)
    current_password: str | None = Field(default=None, max_length=128)

    @field_validator("confirm_text")
    @classmethod
    def check_delete_phrase(cls, v: str) -> str:
        if _clean_text(v).upper() != "DELETE":
            raise ValueError("Type DELETE to confirm account deletion.")
        return "DELETE"


class VolunteerQrScanRequest(BaseModel):
    qr_token: str = Field(min_length=20, max_length=2000)
    event_id: str
    shift_id: str | None = None
    action: Literal["auto", "checkin", "checkout"] = "auto"
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    scanned_at_offline: datetime | None = None

    @model_validator(mode="after")
    def check_coords(self) -> "VolunteerQrScanRequest":
        _validate_coord_pair(self.lat, self.lng)
        return self


class EventSelfCheckInRequest(BaseModel):
    qr_token: str = Field(min_length=20, max_length=2000)
    shift_id: str | None = None
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)

    @model_validator(mode="after")
    def check_coords(self) -> "EventSelfCheckInRequest":
        _validate_coord_pair(self.lat, self.lng)
        return self


class ManualAttendanceRequest(BaseModel):
    event_id: str
    shift_id: str | None = None
    volunteer_id: str | None = None
    check_in_at: datetime
    check_out_at: datetime
    notes: str = Field(default="", max_length=500)
    auto_approve: bool = False

    @field_validator("notes")
    @classmethod
    def clean_notes(cls, v: str) -> str:
        return _clean_text(v)

    @model_validator(mode="after")
    def check_duration(self) -> "ManualAttendanceRequest":
        now_limit = datetime.now(timezone.utc) + timedelta(minutes=2)
        in_utc = _ensure_utc(self.check_in_at)
        out_utc = _ensure_utc(self.check_out_at)
        if in_utc > now_limit or out_utc > now_limit:
            raise ValueError("Attendance check-in and check-out times cannot be in the future.")
        delta = (out_utc - in_utc).total_seconds()
        if delta <= 0:
            raise ValueError("Check-out time must be after check-in time.")
        if delta > 48 * 3600:
            raise ValueError("Attendance shift duration cannot exceed 48 hours.")
        return self


class StaffAttendanceActionRequest(BaseModel):
    event_id: str
    volunteer_id: str
    shift_id: str | None = None
    action: Literal["checkin", "checkout", "present"] = "checkin"
    hours: float | None = Field(default=None, gt=0.0, le=48.0)
    notes: str = Field(default="", max_length=500)
    auto_approve: bool = True

    @field_validator("notes")
    @classmethod
    def clean_notes(cls, v: str) -> str:
        return _clean_text(v)


class AttendanceApprovalRequest(BaseModel):
    approval_status: Literal["approved", "adjusted", "rejected"]
    adjusted_hours: float | None = Field(default=None, ge=0.0, le=48.0)
    notes: str = Field(default="", max_length=500)

    @field_validator("notes")
    @classmethod
    def clean_notes(cls, v: str) -> str:
        return _clean_text(v)


# ---------------- Phase 4 Schemas ----------------
class AnnouncementCreate(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    body: str = Field(min_length=5, max_length=4000)
    scope: Literal["global", "event"] = "global"
    event_id: str | None = None
    target_role: Literal["all", "volunteer", "coordinator"] = "all"
    pinned: bool = False

    @field_validator("title")
    @classmethod
    def check_title(cls, v: str) -> str:
        return _validate_required_text(v, "Announcement title", 3, 160)

    @field_validator("body")
    @classmethod
    def check_body(cls, v: str) -> str:
        return _validate_required_text(v, "Announcement message", 5, 4000)

    @model_validator(mode="after")
    def check_event_scope(self) -> "AnnouncementCreate":
        if self.scope == "event" and not _clean_text(self.event_id or ""):
            raise ValueError("An event must be selected for event-scoped announcements.")
        return self


class EventMessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=2000)

    @field_validator("content")
    @classmethod
    def check_content(cls, v: str) -> str:
        return _validate_required_text(v, "Message", 1, 2000)


class BulkCommunicationRequest(BaseModel):
    subject: str = Field(min_length=3, max_length=160)
    body: str = Field(min_length=5, max_length=5000)
    channels: list[Literal["email", "sms", "in_app"]] = Field(default_factory=lambda: ["email", "in_app"], min_length=1)
    role: UserRole | None = "volunteer"
    status_filter: UserStatus | None = "approved"
    city: str | None = None
    skill: str | None = None
    event_id: str | None = None

    @field_validator("subject")
    @classmethod
    def check_subject(cls, v: str) -> str:
        return _validate_required_text(v, "Subject", 3, 160)

    @field_validator("body")
    @classmethod
    def check_body(cls, v: str) -> str:
        return _validate_required_text(v, "Message body", 5, 5000)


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

    @field_validator("title")
    @classmethod
    def check_title(cls, v: str) -> str:
        return _validate_required_text(v, "Call-out title", 3, 160)

    @field_validator("message")
    @classmethod
    def check_message(cls, v: str) -> str:
        return _validate_required_text(v, "Call-out message", 5, 2000)

    @field_validator("city")
    @classmethod
    def check_city(cls, v: str | None) -> str | None:
        return _validate_single_script_name(v, "City", CITY_MIN, CITY_MAX, allow_empty=True)

    @field_validator("pincode")
    @classmethod
    def check_pincode(cls, v: str | None) -> str | None:
        return _validate_pincode(v)

    @field_validator("required_skills")
    @classmethod
    def check_skills(cls, v: list[str]) -> list[str]:
        return _validate_string_list(v, "required_skills", max_items=MAX_SKILL_ITEMS, max_item_len=MAX_SKILL_LEN) or []

    @model_validator(mode="after")
    def check_coords(self) -> "EmergencyCalloutCreate":
        _validate_coord_pair(self.lat, self.lng)
        return self


class FeedbackCreate(BaseModel):
    rating: int = Field(ge=1, le=5)
    organization_rating: int = Field(ge=1, le=5)
    safety_rating: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=2000)
    anonymous: bool = False

    @field_validator("comment")
    @classmethod
    def clean_comment(cls, v: str) -> str:
        return _clean_text(v)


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
