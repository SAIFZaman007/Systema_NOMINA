import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import func, select

from app.api.deps import CurrentUser, SessionDep, require_roles
from app.core.config import get_settings
from app.models import Shift, Tag, User, UserRole
from app.schemas.common import Page
from app.schemas.shift import ImportResult, ShiftCreate, ShiftIds, ShiftOut, ShiftUpdate, TagCreate, TagOut
from app.services import shifts as service

router = APIRouter(tags=["shifts"])
_MANAGERS = (UserRole.ADMIN, UserRole.HR)


class _Filters:
    def __init__(
        self,
        search: Annotated[str | None, Query(max_length=80)] = None,
        has_transport: bool | None = None,
        is_active: bool | None = None,
        is_approved: bool | None = None,
        tag_ids: Annotated[list[uuid.UUID] | None, Query()] = None,
    ) -> None:
        self.query = service.build_query(search, has_transport, is_active, is_approved, tag_ids)


async def _get_or_404(session: SessionDep, shift_id: uuid.UUID) -> Shift:
    shift = await session.get(Shift, shift_id)
    if shift is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Shift not found")
    return shift


def _handle_domain_errors(exc: Exception) -> HTTPException:
    if isinstance(exc, service.ShiftConflictError):
        return HTTPException(status.HTTP_409_CONFLICT, str(exc))
    return HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(exc))


@router.get("/shifts", response_model=Page[ShiftOut])
async def list_shifts(
    session: SessionDep,
    _: CurrentUser,
    filters: Annotated[_Filters, Depends()],
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 10,
) -> dict:
    return await service.paginate(session, filters.query, page, page_size)


@router.post(
    "/shifts", response_model=ShiftOut, status_code=status.HTTP_201_CREATED, dependencies=[require_roles(*_MANAGERS)]
)
async def create_shift(body: ShiftCreate, session: SessionDep) -> Shift:
    try:
        return await service.create_shift(session, body)
    except (service.ShiftConflictError, LookupError) as exc:
        raise _handle_domain_errors(exc) from None


@router.patch("/shifts/{shift_id}", response_model=ShiftOut, dependencies=[require_roles(*_MANAGERS)])
async def update_shift(shift_id: uuid.UUID, body: ShiftUpdate, session: SessionDep) -> Shift:
    shift = await _get_or_404(session, shift_id)
    try:
        return await service.update_shift(session, shift, body)
    except (service.ShiftConflictError, LookupError, ValueError) as exc:
        raise _handle_domain_errors(exc) from None


@router.delete("/shifts/{shift_id}", status_code=status.HTTP_204_NO_CONTENT, dependencies=[require_roles(*_MANAGERS)])
async def delete_shift(shift_id: uuid.UUID, session: SessionDep) -> None:
    await session.delete(await _get_or_404(session, shift_id))
    await session.commit()


@router.post("/shifts/approve")
async def approve_shifts(
    body: ShiftIds, session: SessionDep, user: Annotated[User, require_roles(*_MANAGERS)]
) -> dict[str, int]:
    return {"approved": await service.approve_shifts(session, body.ids, user)}


@router.get("/shifts/export", response_class=Response)
async def export_shifts(session: SessionDep, _: CurrentUser, filters: Annotated[_Filters, Depends()]) -> Response:
    shifts = list((await session.scalars(filters.query.order_by(Shift.created_at, Shift.name))).all())
    return Response(
        service.export_csv(shifts),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="turnos.csv"'},
    )


@router.post("/shifts/import", response_model=ImportResult, dependencies=[require_roles(*_MANAGERS)])
async def import_shifts(file: UploadFile, session: SessionDep) -> dict:
    max_bytes = get_settings().max_upload_mb * 1024 * 1024
    raw = await file.read(max_bytes + 1)
    if len(raw) > max_bytes:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "File too large")
    try:
        content = raw.decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "The file must be a UTF-8 CSV") from None
    return await service.import_csv(session, content)


@router.get("/tags", response_model=list[TagOut])
async def list_tags(session: SessionDep, _: CurrentUser) -> list[Tag]:
    return list((await session.scalars(select(Tag).order_by(Tag.name))).all())


@router.post(
    "/tags", response_model=TagOut, status_code=status.HTTP_201_CREATED, dependencies=[require_roles(*_MANAGERS)]
)
async def create_tag(body: TagCreate, session: SessionDep) -> Tag:
    if await session.scalar(select(Tag.id).where(func.lower(Tag.name) == body.name.lower())):
        raise HTTPException(status.HTTP_409_CONFLICT, "Tag already exists")
    tag = Tag(name=body.name)
    session.add(tag)
    await session.commit()
    return tag
