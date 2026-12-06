from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from motor.motor_asyncio import AsyncIOMotorDatabase
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import get_settings
from app.database import close_mongo_connection, connect_to_mongo
from app.dependencies import get_db
from app.routers import (
    admin,
    analytics,
    applications,
    attendance,
    auth,
    communications,
    events,
    gamification,
    notifications,
    qr,
    reports,
    shifts,
    volunteers,
)
from app.services.scheduler_service import start_scheduler, stop_scheduler


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        settings = get_settings()
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "geolocation=(self), camera=(self), microphone=()")
        if request.url.path in ("/docs", "/redoc") and settings.docs_enabled:
            response.headers.setdefault(
                "Content-Security-Policy",
                "default-src 'self' https://cdn.jsdelivr.net; img-src 'self' data: https:; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; frame-ancestors 'none'",
            )
        else:
            response.headers.setdefault(
                "Content-Security-Policy",
                "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
            )
        if settings.is_production or request.headers.get("x-forwarded-proto") == "https":
            response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        return response


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    settings.validate_production_safety()
    db = await connect_to_mongo()
    start_scheduler(db)
    try:
        yield
    finally:
        stop_scheduler()
        await close_mongo_connection()


def create_app() -> FastAPI:
    settings = get_settings()
    docs_enabled = settings.docs_enabled
    app = FastAPI(
        title="SevaConnect NGO Volunteer Management API",
        version="1.0.0",
        docs_url="/docs" if docs_enabled else None,
        redoc_url="/redoc" if docs_enabled else None,
        openapi_url="/openapi.json" if docs_enabled else None,
        debug=bool(settings.DEBUG and not settings.is_production),
        lifespan=lifespan,
    )

    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.get("/health")
    async def health_liveness():
        return {"status": "ok"}

    @app.get("/api/health")
    async def health(db: AsyncIOMotorDatabase = Depends(get_db)):
        try:
            await db.command("ping")
            return {"status": "ok", "database": "connected", "phase": 4}
        except Exception:
            return JSONResponse(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                content={"status": "degraded", "database": "unavailable"},
            )

    app.include_router(auth.router)
    app.include_router(volunteers.router)
    app.include_router(events.router)
    app.include_router(applications.router)
    app.include_router(shifts.router)
    app.include_router(qr.router)
    app.include_router(attendance.router)
    app.include_router(reports.router)
    app.include_router(notifications.router)
    app.include_router(communications.router)
    app.include_router(gamification.router)
    app.include_router(analytics.router)
    app.include_router(admin.router)

    return app


app = create_app()
