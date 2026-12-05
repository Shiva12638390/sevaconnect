import os
from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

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
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def upload_root_path(self) -> Path:
        p = Path(self.UPLOAD_DIR)
        if not p.is_absolute():
            p = BACKEND_ROOT / p
        p.mkdir(parents=True, exist_ok=True)
        return p.resolve()


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    if settings.WEASYPRINT_DLL_DIRECTORIES and os.path.isdir(settings.WEASYPRINT_DLL_DIRECTORIES):
        os.environ.setdefault("WEASYPRINT_DLL_DIRECTORIES", settings.WEASYPRINT_DLL_DIRECTORIES)
    return settings
