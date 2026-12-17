import uuid

from sqlalchemy import Boolean, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base, TimestampMixin


class Store(TimestampMixin, Base):
    """A work site ("local"), the Miro ``Stores`` table.

    Only the columns whose meaning is confirmed are modelled. ``foreign_id`` and ``store_location``
    (point) from the Miro diagram are pending the client's definition.
    """

    __tablename__ = "stores"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(80), unique=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
