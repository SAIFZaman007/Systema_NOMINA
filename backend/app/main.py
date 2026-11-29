import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from sqlalchemy import select, text

from app.api.v1 import api_router
from app.core.config import get_settings
from app.core.limiter import limiter
from app.core.security import hash_password
from app.db import SessionLocal, engine
from app.models import User, UserRole

settings = get_settings()
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("systema_nomina")


async def _bootstrap_admin() -> None:
    """Create the first administrator from env vars, only if no user with that e-mail exists."""
    if not (settings.first_admin_email and settings.first_admin_password):
        return
    async with SessionLocal() as session:
        if await session.scalar(select(User.id).where(User.email == settings.first_admin_email.lower())):
            return
        session.add(
            User(
                email=settings.first_admin_email.lower(),
                full_name=settings.first_admin_name,
                hashed_password=hash_password(settings.first_admin_password),
                role=UserRole.ADMIN,
            )
        )
        await session.commit()
        logger.info("Bootstrap administrator created")


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    await _bootstrap_admin()
    yield
    await engine.dispose()


app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    lifespan=lifespan,
    docs_url=None if settings.is_production else "/api/docs",
    redoc_url=None,
    openapi_url=None if settings.is_production else "/api/openapi.json",
)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

if settings.cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE"],
        allow_headers=["Authorization", "Content-Type", "Accept-Language"],
    )

app.include_router(api_router, prefix=settings.api_prefix)


@app.get("/api/health", tags=["health"])
async def health() -> dict[str, str]:
    async with engine.connect() as conn:
        await conn.execute(text("SELECT 1"))
    return {"status": "ok"}
