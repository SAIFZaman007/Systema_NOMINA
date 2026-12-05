import csv
import io
import math
import uuid
from datetime import UTC, datetime, time

from pydantic import ValidationError
from sqlalchemy import Select, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Shift, Tag, User
from app.schemas.shift import ShiftCreate, ShiftFields, ShiftUpdate, validate_segments

CSV_COLUMNS = [
    "name",
    "entry_time",
    "exit_time",
    "entry_time_2",
    "exit_time_2",
    "break_minutes",
    "has_transport",
    "tags",
]
# Export adds the approval state; import ignores it (approval is never granted through a file).
EXPORT_COLUMNS = [*CSV_COLUMNS, "is_approved"]
MAX_IMPORT_ROWS = 5000


class ShiftConflictError(Exception):
    pass


def build_query(
    search: str | None,
    has_transport: bool | None,
    is_active: bool | None,
    is_approved: bool | None,
    tag_ids: list[uuid.UUID] | None,
) -> Select[tuple[Shift]]:
    query = select(Shift)
    if search:
        query = query.where(Shift.name.ilike(f"%{search.strip()}%"))
    if has_transport is not None:
        query = query.where(Shift.has_transport.is_(has_transport))
    if is_active is not None:
        query = query.where(Shift.is_active.is_(is_active))
    if is_approved is not None:
        query = query.where(Shift.is_approved.is_(is_approved))
    if tag_ids:
        query = query.where(Shift.tags.any(Tag.id.in_(tag_ids)))
    return query


async def paginate(session: AsyncSession, query: Select[tuple[Shift]], page: int, page_size: int) -> dict:
    total = await session.scalar(select(func.count()).select_from(query.order_by(None).subquery())) or 0
    ordered = query.order_by(Shift.created_at, Shift.name)
    items = (await session.scalars(ordered.offset((page - 1) * page_size).limit(page_size))).all()
    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "pages": max(1, math.ceil(total / page_size)),
    }


async def _load_tags(session: AsyncSession, tag_ids: list[uuid.UUID]) -> list[Tag]:
    if not tag_ids:
        return []
    tags = (await session.scalars(select(Tag).where(Tag.id.in_(set(tag_ids))))).all()
    if len(tags) != len(set(tag_ids)):
        raise LookupError("One or more tags do not exist")
    return list(tags)


async def _ensure_unique_name(session: AsyncSession, name: str, exclude_id: uuid.UUID | None = None) -> None:
    query = select(Shift.id).where(func.lower(Shift.name) == name.lower())
    if exclude_id:
        query = query.where(Shift.id != exclude_id)
    if await session.scalar(query):
        raise ShiftConflictError(f"A shift named '{name}' already exists")


async def create_shift(session: AsyncSession, data: ShiftCreate) -> Shift:
    await _ensure_unique_name(session, data.name)
    shift = Shift(**data.model_dump(exclude={"tag_ids"}))
    shift.tags = await _load_tags(session, data.tag_ids)
    session.add(shift)
    await session.commit()
    await session.refresh(shift)
    return shift


async def update_shift(session: AsyncSession, shift: Shift, data: ShiftUpdate) -> Shift:
    changes = data.model_dump(exclude_unset=True)
    tag_ids = changes.pop("tag_ids", None)
    if "name" in changes:
        if changes["name"] is None:
            raise ValueError("name cannot be empty")
        changes["name"] = changes["name"].strip()
        await _ensure_unique_name(session, changes["name"], exclude_id=shift.id)
    for required in ("entry_time", "exit_time", "break_minutes", "has_transport", "is_active"):
        if required in changes and changes[required] is None:
            raise ValueError(f"{required} cannot be null")

    merged = {
        key: changes.get(key, getattr(shift, key)) for key in ("entry_time", "exit_time", "entry_time_2", "exit_time_2")
    }
    validate_segments(merged["entry_time"], merged["exit_time"], merged["entry_time_2"], merged["exit_time_2"])

    timing_changed = any(key in changes for key in merged) or "break_minutes" in changes
    for key, value in changes.items():
        setattr(shift, key, value)
    if timing_changed and shift.is_approved:
        # Any change to the schedule requires a new approval.
        shift.is_approved, shift.approved_at, shift.approved_by_id = False, None, None
    if tag_ids is not None:
        shift.tags = await _load_tags(session, tag_ids)
    await session.commit()
    await session.refresh(shift)
    return shift


async def approve_shifts(session: AsyncSession, ids: list[uuid.UUID], approver: User) -> int:
    approved = await session.scalars(
        update(Shift)
        .where(Shift.id.in_(ids), Shift.is_approved.is_(False), Shift.is_active.is_(True))
        .values(is_approved=True, approved_at=datetime.now(UTC), approved_by_id=approver.id)
        .returning(Shift.id)
    )
    count = len(approved.all())
    await session.commit()
    return count


# ---------- CSV import / export ----------


def _fmt(value: time | None) -> str:
    return value.strftime("%H:%M") if value else ""


def export_csv(shifts: list[Shift]) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(EXPORT_COLUMNS)
    for s in shifts:
        writer.writerow(
            [
                _sanitize_cell(s.name),
                _fmt(s.entry_time),
                _fmt(s.exit_time),
                _fmt(s.entry_time_2),
                _fmt(s.exit_time_2),
                s.break_minutes,
                "si" if s.has_transport else "no",
                _sanitize_cell("|".join(t.name for t in s.tags)),
                "si" if s.is_approved else "no",
            ]
        )
    return "﻿" + buffer.getvalue()  # BOM so Excel detects UTF-8


def _sanitize_cell(value: str) -> str:
    """Prevent CSV/formula injection when the file is opened in a spreadsheet."""
    return f"'{value}" if value[:1] in ("=", "+", "-", "@", "\t", "\r") else value


def _parse_bool(value: str) -> bool:
    return value.strip().lower() in {"1", "true", "si", "sí", "yes", "y", "s"}


async def import_csv(session: AsyncSession, content: str) -> dict:
    reader = csv.DictReader(io.StringIO(content.lstrip("﻿")))
    missing = {"name", "entry_time", "exit_time"} - set(reader.fieldnames or [])
    if missing:
        return {"created": 0, "updated": 0, "errors": [f"Missing columns: {', '.join(sorted(missing))}"]}

    existing = {s.name.lower(): s for s in (await session.scalars(select(Shift))).all()}
    tags = {t.name.lower(): t for t in (await session.scalars(select(Tag))).all()}
    created = updated = 0
    errors: list[str] = []

    for line, row in enumerate(reader, start=2):
        if line - 1 > MAX_IMPORT_ROWS:
            errors.append(f"Only the first {MAX_IMPORT_ROWS} rows were processed")
            break
        try:
            fields = ShiftFields(
                name=row.get("name") or "",
                entry_time=row.get("entry_time") or None,
                exit_time=row.get("exit_time") or None,
                entry_time_2=row.get("entry_time_2") or None,
                exit_time_2=row.get("exit_time_2") or None,
                break_minutes=row.get("break_minutes") or 0,
                has_transport=_parse_bool(row.get("has_transport") or ""),
            )
        except ValidationError as exc:
            errors.append(f"Row {line}: {exc.errors()[0]['msg']}")
            continue

        row_tags = []
        for raw in (row.get("tags") or "").split("|"):
            name = raw.strip()[:50]
            if not name:
                continue
            if name.lower() not in tags:
                tags[name.lower()] = Tag(name=name)
                session.add(tags[name.lower()])
            row_tags.append(tags[name.lower()])

        shift = existing.get(fields.name.lower())
        values = fields.model_dump(exclude={"is_active"})
        if shift is None:
            shift = Shift(**values)
            session.add(shift)
            existing[fields.name.lower()] = shift
            created += 1
        else:
            for key, value in values.items():
                setattr(shift, key, value)
            shift.is_approved, shift.approved_at, shift.approved_by_id = False, None, None
            updated += 1
        shift.tags = row_tags

    await session.commit()
    return {"created": created, "updated": updated, "errors": errors}
