"""spouse_works and employee_documents

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-17 05:30:00

Figma "Edición de Usuarios": the "Trabajo Cónyuge" Sí/No field and the files uploaded with "Cargar Archivos".
Sensitive personal data: see app/models/employee.py.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0004"
down_revision: str | Sequence[str] | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column("employee_labor_data", sa.Column("spouse_works", sa.Boolean(), nullable=True))
    op.create_table(
        "employee_documents",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("employee_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("size", sa.Integer(), nullable=False),
        sa.Column("file", sa.String(length=255), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("size BETWEEN 0 AND 5242880", name=op.f("ck_employee_documents_size_range")),
        sa.ForeignKeyConstraint(
            ["employee_id"], ["users.id"], name=op.f("fk_employee_documents_employee_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_employee_documents")),
    )
    op.create_index(op.f("ix_employee_documents_employee_id"), "employee_documents", ["employee_id"], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f("ix_employee_documents_employee_id"), table_name="employee_documents")
    op.drop_table("employee_documents")
    op.drop_column("employee_labor_data", "spouse_works")
