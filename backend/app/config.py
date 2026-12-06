import os
from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parent.parent

_PLACEHOLDER_SECRET_PREFIXES = (
    "dev-only",
    "change-me",
    "replace-with",
)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    ENV: str = "development"  # development | staging | production
    DEBUG: bool = False

    MONGODB_URI: str = ""
    MONGODB_DB_NAME: str = "ngo_volunteer_management"

    JWT_SECRET: str = "dev-only-insecure-secret-change-in-env"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_MINUTES: int = 30
    REFRESH_TOKEN_DAYS: int = 14

    QR_HMAC_SECRET: str = "dev-only-qr-hmac-secret-change-in-env"
    QR_AUTO_ROTATE_DAYS: int = 30
    QR_ROTATION_GRACE_DAYS: int = 7

    GOOGLE_CLIENT_ID: str = ""
    ALLOW_DEMO_GOOGLE_AUTH: bool = False

    FRONTEND_URL: str = "http://localhost:5173"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    UPLOAD_DIR: str = "storage/uploads"
    MAX_UPLOAD_MB: int = 5
    MAX_AVATAR_MB: int = 2

    EMAIL_PROVIDER: str = "auto"  # auto | smtp | resend | brevo | outbox
    RESEND_API_KEY: str = ""
    BREVO_API_KEY: str = ""
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = "noreply@sevaconnect.org"

    SMS_WEBHOOK_URL: str = ""

    VAPID_PUBLIC_KEY: str = ""
    VAPID_PRIVATE_KEY: str = ""
    VAPID_SUBJECT: str = "mailto:admin@sevaconnect.org"

    WEASYPRINT_DLL_DIRECTORIES: str = r"C:\Program Files\GTK3-Runtime Win64\bin"

    @property
    def env_normalized(self) -> str:
        return (self.ENV or "development").strip().lower()

    @property
    def is_development(self) -> bool:
        return self.env_normalized == "development"

    @property
    def is_production(self) -> bool:
        return self.env_normalized == "production"

    @property
    def docs_enabled(self) -> bool:
        # Expose Swagger/OpenAPI only in local development (or if explicitly enabled in non-prod debugging)
        if self.is_production:
            return False
        return self.is_development or bool(self.DEBUG)

    @property
    def cors_origin_list(self) -> list[str]:
        raw = [o.strip().rstrip("/") for o in self.CORS_ORIGINS.split(",") if o.strip()]
        if self.is_production:
            # Lock production CORS strictly to non-wildcard explicit origins (prefer FRONTEND_URL if localhost defaults remain)
            prod_origins = [
                o
                for o in raw
                if o != "*"
                and "localhost" not in o.lower()
                and "127.0.0.1" not in o.lower()
            ]
            fe = self.FRONTEND_URL.strip().rstrip("/")
            if not prod_origins and fe and fe != "*" and "localhost" not in fe.lower() and "127.0.0.1" not in fe.lower():
                prod_origins = [fe]
            return prod_origins
        return raw

    @property
    def upload_root_path(self) -> Path:
        p = Path(self.UPLOAD_DIR)
        if not p.is_absolute():
            p = BACKEND_ROOT / p
        p.mkdir(parents=True, exist_ok=True)
        return p.resolve()

    def validate_production_safety(self) -> None:
        if not self.is_production:
            return
        if self.ALLOW_DEMO_GOOGLE_AUTH:
            raise RuntimeError("ALLOW_DEMO_GOOGLE_AUTH must be false in production.")
        for label, secret in (("JWT_SECRET", self.JWT_SECRET), ("QR_HMAC_SECRET", self.QR_HMAC_SECRET)):
            val = (secret or "").strip()
            if len(val) < 32 or any(val.startswith(prefix) for prefix in _PLACEHOLDER_SECRET_PREFIXES):
                raise RuntimeError(f"{label} must be set to a strong >=32-character secret in production.")
        if self.JWT_SECRET.strip() == self.QR_HMAC_SECRET.strip():
            raise RuntimeError("QR_HMAC_SECRET must be distinct from JWT_SECRET in production.")
        if not self.cors_origin_list:
            raise RuntimeError("CORS_ORIGINS / FRONTEND_URL must specify a deployed HTTPS frontend origin in production.")


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    if settings.WEASYPRINT_DLL_DIRECTORIES and os.path.isdir(settings.WEASYPRINT_DLL_DIRECTORIES):
        os.environ.setdefault("WEASYPRINT_DLL_DIRECTORIES", settings.WEASYPRINT_DLL_DIRECTORIES)
    return settings
