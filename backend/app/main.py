from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import close_mongo_connection, connect_to_mongo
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


@asynccontextmanager
async def lifespan(app: FastAPI):
    db = await connect_to_mongo()
    start_scheduler(db)
    try:
        yield
    finally:
        stop_scheduler()
        await close_mongo_connection()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="SevaConnect NGO Volunteer Management API",
        version="0.2.0 (Phase 2)",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/api/health")
    async def health():
        return {"status": "ok", "phase": 4}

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
