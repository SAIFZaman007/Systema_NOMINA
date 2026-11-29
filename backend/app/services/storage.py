import asyncio
from functools import lru_cache

import cloudinary
import cloudinary.uploader

from app.core.config import get_settings


class StorageNotConfiguredError(RuntimeError):
    pass


@lru_cache
def _configure() -> None:
    settings = get_settings()
    if not settings.cloudinary_url:
        raise StorageNotConfiguredError("Cloudinary is not configured")
    cloudinary.config(cloudinary_url=settings.cloudinary_url, secure=True)


async def upload_image(data: bytes, public_id: str) -> str:
    """Upload an image to Cloudinary and return its HTTPS URL."""
    _configure()
    settings = get_settings()
    result = await asyncio.to_thread(
        cloudinary.uploader.upload,
        data,
        folder=settings.cloudinary_folder,
        public_id=public_id,
        overwrite=True,
        resource_type="image",
        transformation=[{"width": 256, "height": 256, "crop": "fill", "gravity": "face"}],
    )
    return result["secure_url"]
