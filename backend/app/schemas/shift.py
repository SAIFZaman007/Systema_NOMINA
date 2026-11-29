import uuid
from datetime import time
from typing import Self

from pydantic import BaseModel, Field, field_validator, model_validator

from app.schemas.common import ORMModel


class TagOut(ORMModel):
    id: uuid.UUID
    name: str


class TagCreate(BaseModel):
    name: str = Field(min_length=1, max_length=50)

    @field_validator("name")
    @classmethod
    def _strip(cls, value: str) -> str:
        return value.strip()


class ShiftFields(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    entry_time: time
    exit_time: time
    entry_time_2: time | None = None
    exit_time_2: time | None = None
    break_minutes: int = Field(default=0, ge=0, le=720)
    has_transport: bool = False
    is_active: bool = True

    @field_validator("name")
    @classmethod
    def _strip(cls, value: str) -> str:
        return value.strip()

    @model_validator(mode="after")
    def _check_segments(self) -> Self:
        validate_segments(self.entry_time, self.exit_time, self.entry_time_2, self.exit_time_2)
        return self


def validate_segments(entry: time, exit_: time, entry_2: time | None, exit_2: time | None) -> None:
    if exit_ <= entry:
        raise ValueError("exit_time must be later than entry_time")
    if (entry_2 is None) != (exit_2 is None):
        raise ValueError("entry_time_2 and exit_time_2 must be set together")
    if entry_2 is not None and exit_2 is not None:
        if entry_2 < exit_:
            raise ValueError("entry_time_2 must not be earlier than exit_time")
        if exit_2 <= entry_2:
            raise ValueError("exit_time_2 must be later than entry_time_2")


class ShiftCreate(ShiftFields):
    tag_ids: list[uuid.UUID] = []


class ShiftUpdate(BaseModel):
    """Partial update; segment rules are re-validated against the merged record."""

    name: str | None = Field(default=None, min_length=1, max_length=80)
    entry_time: time | None = None
    exit_time: time | None = None
    entry_time_2: time | None = None
    exit_time_2: time | None = None
    break_minutes: int | None = Field(default=None, ge=0, le=720)
    has_transport: bool | None = None
    is_active: bool | None = None
    tag_ids: list[uuid.UUID] | None = None


class ShiftOut(ORMModel):
    id: uuid.UUID
    name: str
    entry_time: time
    exit_time: time
    entry_time_2: time | None
    exit_time_2: time | None
    break_minutes: int
    has_transport: bool
    is_active: bool
    is_approved: bool
    tags: list[TagOut]


class ShiftIds(BaseModel):
    ids: list[uuid.UUID] = Field(min_length=1, max_length=500)


class ImportResult(BaseModel):
    created: int
    updated: int
    errors: list[str]
