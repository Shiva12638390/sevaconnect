import hashlib
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any
import jwt
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher

from app.config import get_settings

# Argon2id slow password hash used for both user passwords and >=6-digit QR login PINs
_pwd_hasher = PasswordHash((Argon2Hasher(),))
PIN_PATTERN = re.compile(r"^\d{6,12}$")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def hash_secret(plain: str) -> str:
    return _pwd_hasher.hash(plain)


def verify_secret(plain: str, hashed: str) -> bool:
    if not hashed:
        return False
    try:
        return _pwd_hasher.verify(plain, hashed)
    except Exception:
        return False


def validate_qr_pin(pin: str) -> bool:
    return bool(PIN_PATTERN.fullmatch(pin or ""))


def validate_password_strength(password: str) -> str | None:
    if len(password) < 8:
        return "Password must be at least 8 characters long."
    if not any(c.isalpha() for c in password) or not any(c.isdigit() for c in password):
        return "Password must contain at least one letter and one number."
    return None


def sha256_hex(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def create_access_token(user_id: str, role: str, extra: dict[str, Any] | None = None) -> str:
    settings = get_settings()
    now = utcnow()
    payload: dict[str, Any] = {
        "sub": user_id,
        "role": role,
        "typ": "access",
        "jti": secrets.token_urlsafe(16),
        "iat": now,
        "exp": now + timedelta(minutes=settings.ACCESS_TOKEN_MINUTES),
    }
    if extra:
        payload.update(extra)
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def create_refresh_token(user_id: str) -> tuple[str, str, datetime]:
    settings = get_settings()
    now = utcnow()
    jti = secrets.token_urlsafe(24)
    exp = now + timedelta(days=settings.REFRESH_TOKEN_DAYS)
    payload = {
        "sub": user_id,
        "typ": "refresh",
        "jti": jti,
        "iat": now,
        "exp": exp,
    }
    token = jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)
    return token, jti, exp


def decode_jwt(token: str) -> dict[str, Any]:
    settings = get_settings()
    return jwt.decode(token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM])
