"""employee labor data and children

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-15 04:10:00

Miro Employee_labor_data, Sons and Employee_sons. Sensitive personal data: see app/models/employee.py.
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0003"
down_revision: str | Sequence[str] | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _timestamps() -> list[sa.Column]:
    return [
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
    ]


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "employee_labor_data",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("employee_id", sa.Uuid(), nullable=False),
        sa.Column("disability", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("blood_type", sa.String(length=10), nullable=True),
        sa.Column("birth_date", sa.Date(), nullable=True),
        sa.Column("birth_country", sa.String(length=100), nullable=True),
        sa.Column("birth_city", sa.String(length=100), nullable=True),
        sa.Column("home_address", sa.String(length=255), nullable=True),
        sa.Column("home_city", sa.String(length=100), nullable=True),
        sa.Column("home_country", sa.String(length=100), nullable=True),
        sa.Column("bank_name", sa.String(length=100), nullable=True),
        sa.Column("bank_account_number", sa.String(length=20), nullable=True),
        sa.Column("bank_account_type", sa.String(length=20), nullable=True),
        sa.Column("education_level", sa.String(length=20), nullable=True),
        sa.Column("degree_title", sa.String(length=50), nullable=True),
        sa.Column("marital_status", sa.String(length=20), nullable=True),
        sa.Column("emergency_contact_name", sa.String(length=50), nullable=True),
        sa.Column("emergency_contact_relationship", sa.String(length=20), nullable=True),
        sa.Column("emergency_contact_phone", sa.String(length=20), nullable=True),
        sa.Column("spouse_name", sa.String(length=50), nullable=True),
        sa.Column("spouse_employer", sa.String(length=50), nullable=True),
        sa.Column("spouse_position", sa.String(length=50), nullable=True),
        sa.Column("children_count", sa.SmallInteger(), server_default="0", nullable=False),
        *_timestamps(),
        sa.CheckConstraint("children_count BETWEEN 0 AND 30", name=op.f("ck_employee_labor_data_children_count_range")),
        sa.ForeignKeyConstraint(
            ["employee_id"], ["users.id"], name=op.f("fk_employee_labor_data_employee_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_employee_labor_data")),
        sa.UniqueConstraint("employee_id", name=op.f("uq_employee_labor_data_employee_id")),
    )
    op.create_table(
        "children",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("birth_date", sa.Date(), nullable=False),
        sa.Column("birth_certificate_file", sa.String(length=255), nullable=True),
        *_timestamps(),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_children")),
    )
    op.create_table(
        "employee_children",
        sa.Column("employee_id", sa.Uuid(), nullable=False),
        sa.Column("child_id", sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(
            ["child_id"], ["children.id"], name=op.f("fk_employee_children_child_id_children"), ondelete="CASCADE"
        ),
        sa.ForeignKeyConstraint(
            ["employee_id"], ["users.id"], name=op.f("fk_employee_children_employee_id_users"), ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("employee_id", "child_id", name=op.f("pk_employee_children")),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table("employee_children")
    op.drop_table("children")
    op.drop_table("employee_labor_data")
