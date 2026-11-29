import uuid
from datetime import timedelta

import jwt
from fastapi import APIRouter, Cookie, HTTPException, Request, Response, status
from sqlalchemy import func, select

from app.api.deps import CurrentUser, SessionDep
from app.core.config import get_settings
from app.core.limiter import limiter
from app.core.security import create_token, decode_token, verify_password
from app.models import User
from app.schemas.auth import LoginRequest, TokenResponse, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()
COOKIE_PATH = f"{settings.api_prefix}/auth"


def _issue_tokens(response: Response, user: User, remember_me: bool) -> TokenResponse:
    days = settings.refresh_token_remember_days if remember_me else settings.refresh_token_days
    refresh = create_token(user.id, "refresh", user.token_version, timedelta(days=days))
    # Store "remember" in the cookie lifetime only: a session cookie when not remembered.
    response.set_cookie(
        settings.refresh_cookie_name,
        f"{int(remember_me)}.{refresh}",
        max_age=days * 86400 if remember_me else None,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="strict",
        path=COOKIE_PATH,
    )
    access = create_token(user.id, "access", user.token_version, timedelta(minutes=settings.access_token_minutes))
    return TokenResponse(
        access_token=access, expires_in=settings.access_token_minutes * 60, user=UserOut.model_validate(user)
    )


@router.post("/login", response_model=TokenResponse)
@limiter.limit(settings.login_rate_limit)
async def login(request: Request, response: Response, body: LoginRequest, session: SessionDep) -> TokenResponse:
    user = await session.scalar(select(User).where(func.lower(User.email) == body.email.lower()))
    if not verify_password(body.password, user.hashed_password if user else None) or user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid credentials")
    return _issue_tokens(response, user, body.remember_me)


@router.post("/refresh", response_model=TokenResponse)
async def refresh(
    response: Response,
    session: SessionDep,
    sn_refresh: str | None = Cookie(default=None, alias=settings.refresh_cookie_name),
) -> TokenResponse:
    invalid = HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired")
    if not sn_refresh or "." not in sn_refresh:
        raise invalid
    remember, token = sn_refresh.split(".", 1)
    try:
        payload = decode_token(token, "refresh")
        user = await session.get(User, uuid.UUID(payload["sub"]))
    except (jwt.PyJWTError, ValueError):
        raise invalid from None
    if user is None or not user.is_active or user.token_version != payload["ver"]:
        raise invalid
    return _issue_tokens(response, user, remember == "1")


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(response: Response, user: CurrentUser, session: SessionDep) -> None:
    user.token_version += 1  # revokes every refresh and access token for this user
    await session.commit()
    response.delete_cookie(
        settings.refresh_cookie_name, path=COOKIE_PATH, secure=settings.cookie_secure, httponly=True, samesite="strict"
    )


@router.get("/me", response_model=UserOut)
async def me(user: CurrentUser) -> User:
    return user
