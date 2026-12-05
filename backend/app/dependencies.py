from bson import ObjectId
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWTError
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.database import get_database
from app.models.schemas import parse_oid
from app.services.security import decode_jwt

bearer_scheme = HTTPBearer(auto_error=False)


async def get_db() -> AsyncIOMotorDatabase:
    return get_database()


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
        )
    try:
        payload = decode_jwt(credentials.credentials)
    except PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
        ) from exc

    if payload.get("typ") != "access":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token type.")

    user_oid = parse_oid(str(payload.get("sub", "")))
    if not user_oid:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token subject.")

    user = await db.users.find_one({"_id": user_oid})
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User account no longer exists.")

    if user.get("status") == "suspended":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is suspended. Contact an NGO administrator.",
        )
    return user


async def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict | None:
    if not credentials or not credentials.credentials:
        return None
    try:
        return await get_current_user(credentials, db)
    except HTTPException:
        return None


def require_roles(*allowed_roles: str):
    async def _guard(user: dict = Depends(get_current_user)) -> dict:
        if user.get("role") not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action.",
            )
        return user

    return _guard


async def require_approved_volunteer(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "volunteer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This action is restricted to volunteer accounts.",
        )
    if user.get("status") != "approved":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Volunteer account must be approved first (current status: {user.get('status')}).",
        )
    return user


def assert_event_staff(user: dict, event_doc: dict) -> None:
    """Allow Admin on any event; allow Coordinator ONLY on events assigned to them."""
    role = user.get("role")
    if role == "admin":
        return
    if role == "coordinator":
        coord_ids = event_doc.get("coordinator_ids", [])
        if user["_id"] in coord_ids or event_doc.get("created_by") == user["_id"]:
            return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You are not assigned to manage this event.",
    )


async def get_coordinator_event_ids(db: AsyncIOMotorDatabase, coordinator_oid: ObjectId) -> list[ObjectId]:
    cursor = db.events.find(
        {"$or": [{"coordinator_ids": coordinator_oid}, {"created_by": coordinator_oid}]},
        {"_id": 1},
    )
    docs = await cursor.to_list(length=500)
    return [doc["_id"] for doc in docs]


async def get_coordinator_scoped_volunteer_ids(
    db: AsyncIOMotorDatabase,
    coordinator_oid: ObjectId,
) -> set[ObjectId]:
    """Return volunteer ObjectIds enrolled/applied/assigned to any event coordinated by this user."""
    event_ids = await get_coordinator_event_ids(db, coordinator_oid)
    if not event_ids:
        return set()

    vol_ids: set[ObjectId] = set()
    apps = await db.applications.find(
        {"event_id": {"$in": event_ids}},
        {"volunteer_id": 1},
    ).to_list(length=2000)
    for app in apps:
        if isinstance(app.get("volunteer_id"), ObjectId):
            vol_ids.add(app["volunteer_id"])

    shifts = await db.shifts.find(
        {"event_id": {"$in": event_ids}},
        {"assigned_volunteer_ids": 1},
    ).to_list(length=2000)
    for sh in shifts:
        for vid in sh.get("assigned_volunteer_ids", []):
            if isinstance(vid, ObjectId):
                vol_ids.add(vid)

    return vol_ids
