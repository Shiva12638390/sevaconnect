from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import close_mongo_connection, connect_to_mongo
from app.routers import applications, auth, events, notifications, shifts, volunteers


@asynccontextmanager
async def lifespan(app: FastAPI):
    await connect_to_mongo()
    try:
        yield
    finally:
        await close_mongo_connection()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="SevaConnect NGO Volunteer Management API",
        version="0.1.0 (Phase 1)",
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
        return {"status": "ok", "phase": 1}

    app.include_router(auth.router)
    app.include_router(volunteers.router)
    app.include_router(events.router)
    app.include_router(applications.router)
    app.include_router(shifts.router)
    app.include_router(notifications.router)

    return app


app = create_app()
