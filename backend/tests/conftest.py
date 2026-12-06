import os
from pathlib import Path
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from mongomock_motor import AsyncMongoMockClient

from app.config import get_settings
from app.database import init_indexes
from app.dependencies import get_db
from app.main import create_app
from app.seed import seed_database


@pytest.fixture
def temp_upload_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir(parents=True, exist_ok=True)
    monkeypatch.setenv("UPLOAD_DIR", str(upload_dir))
    get_settings.cache_clear()
    yield upload_dir
    get_settings.cache_clear()


@pytest_asyncio.fixture
async def test_db(temp_upload_dir, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("ENV", "development")
    get_settings.cache_clear()
    client = AsyncMongoMockClient()
    db = client["ngo_vms_test"]
    await init_indexes(db)
    await seed_database(db, demo_password="Password123!", demo_pin="123456")
    yield db
    get_settings.cache_clear()


@pytest_asyncio.fixture
async def client(test_db):
    app = create_app()
    app.dependency_overrides[get_db] = lambda: test_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac
    app.dependency_overrides.clear()


async def login_as(client: AsyncClient, email: str, password: str = "Password123!") -> dict:
    resp = await client.post("/api/auth/login", json={"email": email, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()


def auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}
