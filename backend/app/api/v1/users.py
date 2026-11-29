from fastapi import APIRouter, HTTPException, UploadFile, status

from app.api.deps import CurrentUser, SessionDep
from app.core.config import get_settings
from app.models import User
from app.schemas.auth import UserOut
from app.services.storage import StorageNotConfiguredError, upload_image

router = APIRouter(prefix="/users", tags=["users"])

ALLOWED_IMAGE_TYPES = {"image/png", "image/jpeg", "image/webp"}
# Magic numbers, so the declared content type cannot be spoofed.
_SIGNATURES = (b"\x89PNG\r\n\x1a\n", b"\xff\xd8\xff", b"RIFF")


@router.post("/me/avatar", response_model=UserOut)
async def upload_avatar(file: UploadFile, user: CurrentUser, session: SessionDep) -> User:
    max_bytes = get_settings().max_upload_mb * 1024 * 1024
    data = await file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "File too large")
    if file.content_type not in ALLOWED_IMAGE_TYPES or not data.startswith(_SIGNATURES):
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Only PNG, JPEG or WebP images are allowed")
    try:
        user.avatar_url = await upload_image(data, public_id=f"avatars/{user.id}")
    except StorageNotConfiguredError:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "File storage is not configured") from None
    await session.commit()
    return user
