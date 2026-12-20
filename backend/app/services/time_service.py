from datetime import datetime, timedelta, timezone
from typing import overload
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")


def utcnow() -> datetime:
    """Return current timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


@overload
def ensure_utc(dt: None) -> None: ...


@overload
def ensure_utc(dt: datetime) -> datetime: ...


def ensure_utc(dt: datetime | None) -> datetime | None:
    """Normalize naive datetimes as UTC and convert aware datetimes to UTC."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


@overload
def to_ist(dt: None) -> None: ...


@overload
def to_ist(dt: datetime) -> datetime: ...


def to_ist(dt: datetime | None) -> datetime | None:
    """Convert a datetime (naive assumed UTC) to Asia/Kolkata (IST)."""
    utc_dt = ensure_utc(dt)
    if utc_dt is None:
        return None
    return utc_dt.astimezone(IST)


def format_ist(dt: datetime | None, fmt: str = "%d %b %Y, %I:%M %p IST") -> str:
    """Format a datetime in IST; returns empty string when dt is None."""
    ist_dt = to_ist(dt)
    if ist_dt is None:
        return ""
    return ist_dt.strftime(fmt)


def format_ist_date(dt: datetime | None, fmt: str = "%d %b %Y") -> str:
    """Format a date in IST; returns empty string when dt is None."""
    ist_dt = to_ist(dt)
    if ist_dt is None:
        return ""
    return ist_dt.strftime(fmt)


def ist_day_bounds_utc(ref_utc: datetime | None = None) -> tuple[datetime, datetime]:
    """Return half-open [start_utc, end_utc) bounds covering the IST calendar day of ref_utc."""
    ref_ist = to_ist(ensure_utc(ref_utc) if ref_utc is not None else utcnow())
    day_start_ist = ref_ist.replace(hour=0, minute=0, second=0, microsecond=0)
    day_end_ist = day_start_ist + timedelta(days=1)
    return day_start_ist.astimezone(timezone.utc), day_end_ist.astimezone(timezone.utc)
