import os

os.environ.update(
    ENVIRONMENT="test",
    DATABASE_URL="sqlite+aiosqlite:///:memory:",
    SECRET_KEY="test-secret-key-0123456789abcdef-0123456789",
    COOKIE_SECURE="false",
    LOGIN_RATE_LIMIT="1000/minute",
)

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.core.security import hash_password
from app.db import Base, get_session
from app.main import app
from app.models import User, UserRole

PASSWORD = "S3cure-pass!"


@pytest.fixture
async def session_factory():
    engine = create_async_engine("sqlite+aiosqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    async with factory() as session:
        session.add_all(
            [
                User(
                    email="admin@test.com",
                    full_name="Admin",
                    hashed_password=hash_password(PASSWORD),
                    role=UserRole.ADMIN,
                ),
                User(email="op@test.com", full_name="Operativo", hashed_password=hash_password(PASSWORD)),
            ]
        )
        await session.commit()
    yield factory
    await engine.dispose()


@pytest.fixture
async def client(session_factory):
    async def _session():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_session] = _session
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


async def login(client: AsyncClient, email: str = "admin@test.com") -> dict[str, str]:
    response = await client.post("/api/v1/auth/login", json={"email": email, "password": PASSWORD})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}
