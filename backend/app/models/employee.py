"""Personal and family data of an employee: the Miro ``Employee_labor_data``, ``Sons`` and ``Employee_sons`` tables.

Our ``users`` table plays the role of Miro ``Employees``. This is sensitive personal data (health, bank
account, family): only admins may read or change it and it must never be logged (the API schema
hides the bank account number from ``repr``). Option columns hold codes (see ``app.schemas.employee``) whose lists are
editable defaults pending the client's confirmation.
"""

import uuid
from datetime import date
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, CheckConstraint, Column, Date, ForeignKey, Integer, SmallInteger, String, Table
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.user import User

# Miro Employee_sons: a child can be linked to two employees (both parents work for the company).
employee_children = Table(
    "employee_children",
    Base.metadata,
    Column("employee_id", ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("child_id", ForeignKey("children.id", ondelete="CASCADE"), primary_key=True),
)


class EmployeeLaborData(TimestampMixin, Base):
    """One row per employee (Miro Employee_labor_data). Column comments give the Miro name."""

    __tablename__ = "employee_labor_data"
    __table_args__ = (CheckConstraint("children_count BETWEEN 0 AND 30", name="children_count_range"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)  # emp_labor_id
    employee_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    disability: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")  # discapacidad
    blood_type: Mapped[str | None] = mapped_column(String(10))  # tipo_sangre
    birth_date: Mapped[date | None] = mapped_column(Date)  # fecha_nacimiento
    birth_country: Mapped[str | None] = mapped_column(String(100))  # pais_nacimiento
    birth_city: Mapped[str | None] = mapped_column(String(100))  # ciudad_nacimiento
    home_address: Mapped[str | None] = mapped_column(String(255))  # dir_domicilio
    home_city: Mapped[str | None] = mapped_column(String(100))  # ciudad_domicilio
    home_country: Mapped[str | None] = mapped_column(String(100))  # pais_domicilio
    bank_name: Mapped[str | None] = mapped_column(String(100))  # banco_pago
    bank_account_number: Mapped[str | None] = mapped_column(String(20))  # num_cuenta_pago
    bank_account_type: Mapped[str | None] = mapped_column(String(20))  # tipo_cuenta_pago
    education_level: Mapped[str | None] = mapped_column(String(20))  # nivel_instruccion
    degree_title: Mapped[str | None] = mapped_column(String(50))  # titulo_estudio
    marital_status: Mapped[str | None] = mapped_column(String(20))  # estado_civil
    emergency_contact_name: Mapped[str | None] = mapped_column(String(50))  # nombre_cont_emer
    emergency_contact_relationship: Mapped[str | None] = mapped_column(String(20))  # relacion_cont_emer
    emergency_contact_phone: Mapped[str | None] = mapped_column(String(20))  # telf_cont_emer
    spouse_name: Mapped[str | None] = mapped_column(String(50))  # nombre_conyugue
    # Figma "Trabajo Cónyuge" (Sí/No); not in the Miro diagram. NULL = not answered.
    spouse_works: Mapped[bool | None] = mapped_column(Boolean)
    spouse_employer: Mapped[str | None] = mapped_column(String(50))  # empresa_conyugue
    spouse_position: Mapped[str | None] = mapped_column(String(50))  # cargo_conyugue
    children_count: Mapped[int] = mapped_column(SmallInteger, default=0, server_default="0")  # num_hijos


class Child(TimestampMixin, Base):
    """Miro ``Sons``."""

    __tablename__ = "children"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)  # son_id
    name: Mapped[str] = mapped_column(String(100))  # son_name
    birth_date: Mapped[date] = mapped_column(Date)  # fecha_nacimiento
    # acta_nacimiento_file: storage reference (private Cloudinary public_id), never a public URL.
    birth_certificate_file: Mapped[str | None] = mapped_column(String(255))
    parents: Mapped[list["User"]] = relationship(secondary=employee_children, lazy="raise")


class EmployeeDocument(TimestampMixin, Base):
    """A file uploaded with "Cargar Archivos" in the Figma "Edición de Usuarios" popup (contracts, ID copies...).

    ``file`` is the private storage reference (Cloudinary public_id), never a public URL.
    ``created_at`` is the upload time.
    """

    __tablename__ = "employee_documents"
    __table_args__ = (CheckConstraint("size BETWEEN 0 AND 5242880", name="size_range"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    employee_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    size: Mapped[int] = mapped_column(Integer)
    file: Mapped[str] = mapped_column(String(255))
