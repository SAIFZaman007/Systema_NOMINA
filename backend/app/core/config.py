from functools import lru_cache
from typing import Annotated, Literal

from pydantic import Field, PostgresDsn, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings, loaded from environment variables (or a local .env file)."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Systema Nomina API"
    environment: Literal["development", "production", "test"] = "production"
    api_prefix: str = "/api/v1"

    database_url: str = Field(description="SQLAlchemy async URL, e.g. postgresql+asyncpg://user:pass@host/db")
    db_pool_size: int = 10
    db_max_overflow: int = 20

    secret_key: str = Field(min_length=32)
    jwt_algorithm: Literal["HS256", "HS384", "HS512"] = "HS256"
    jwt_issuer: str = "systema-nomina"
    access_token_minutes: int = 15
    refresh_token_days: int = 1
    refresh_token_remember_days: int = 30

    refresh_cookie_name: str = "sn_refresh"
    cookie_secure: bool = True

    cors_origins: Annotated[list[str], NoDecode] = []
    login_rate_limit: str = "5/minute"

    first_admin_email: str | None = None
    first_admin_password: str | None = None
    first_admin_name: str = "Administrador"

    cloudinary_url: str | None = None
    cloudinary_folder: str = "systema-nomina"
    max_upload_mb: int = 5

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @field_validator("database_url")
    @classmethod
    def _validate_db_url(cls, value: str) -> str:
        if value.startswith("postgresql"):
            PostgresDsn(value)
        return value

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
