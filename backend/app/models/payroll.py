"""Rol de pagos: one row per employee, store and month (the Miro ``Payroll`` table).

Column order and formulas follow the client's template ``PLANTILLA ROLES.xlsx``, sheet
"ROL DE PAGOS X SITIOS". Comments give the Miro column name and the Excel column letter.
Input columns are typed by HR or synced from schedules; calculated columns are filled by
``app.services.payroll_calc.calculate`` on every save and frozen once the row is approved.
"""

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, Numeric, SmallInteger, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base, TimestampMixin

MONEY = Numeric(12, 2)
HOURS = Numeric(6, 2)
ZERO = Decimal("0.00")

# Money inputs, in template order (Excel P-S income, Z-AM deductions).
INCOME_INPUTS = ("commissions", "food_bonus", "efficiency_bonus", "other_income")
DEDUCTION_INPUTS = (
    "iess_unsecured_loan",
    "iess_mortgage_loan",
    "sickness_subsidy",
    "company_loan",
    "income_tax",
    "salary_advance",
    "inventory_deduction",
    "cash_deduction",
    "platform_deduction",
    "fines",
    "meals_deduction",
    "late_deduction",
    "employee_purchases",
    "other_deductions",
)
# Inputs HR may edit inline in the Rol table: the cells painted green (FF00FF00) in row 9 of the client's
# template (P, R, S, Z-AJ, AL, AM). Bono alimentacion (Q) and atrasos (AK) stay read-only there.
EDITABLE_INPUTS = (
    "commissions",
    "efficiency_bonus",
    "other_income",
    "iess_unsecured_loan",
    "iess_mortgage_loan",
    "sickness_subsidy",
    "company_loan",
    "income_tax",
    "salary_advance",
    "inventory_deduction",
    "cash_deduction",
    "platform_deduction",
    "fines",
    "meals_deduction",
    "employee_purchases",
    "other_deductions",
)
HOUR_INPUTS = ("worked_hours", "overtime_50_hours", "overtime_100_hours", "night_hours")
CALCULATED = (
    "earned_salary",
    "overtime_50_amount",
    "overtime_100_amount",
    "iess_taxable_income",
    "reserve_fund",
    "total_income",
    "iess_personal",
    "total_deductions",
    "net_pay",
)


def _money(**kw) -> Mapped[Decimal]:
    return mapped_column(MONEY, default=ZERO, server_default="0", **kw)


def _hours() -> Mapped[Decimal]:
    return mapped_column(HOURS, default=ZERO, server_default="0")


class PayrollEntry(TimestampMixin, Base):
    __tablename__ = "payroll_entries"
    __table_args__ = (
        # One row per employee, store and month; also serves look-ups by employee.
        UniqueConstraint("employee_id", "store_id", "year", "month", name="uq_payroll_entries_employee_period"),
        # Loading one rol (store + month).
        Index("ix_payroll_entries_period", "store_id", "year", "month"),
        CheckConstraint("month BETWEEN 1 AND 12", name="month_range"),
        CheckConstraint("year BETWEEN 2000 AND 2100", name="year_range"),
        CheckConstraint("worked_days BETWEEN 0 AND 31", name="worked_days_range"),
        CheckConstraint("iess_personal_rate BETWEEN 0 AND 100", name="iess_rate_range"),
        CheckConstraint("base_salary >= 0", name="base_salary_positive"),
        *(CheckConstraint(f"{c} >= 0", name=f"{c}_positive") for c in HOUR_INPUTS + INCOME_INPUTS + DEDUCTION_INPUTS),
        CheckConstraint(
            "(is_approved AND approved_at IS NOT NULL) OR (NOT is_approved AND approved_at IS NULL)",
            name="approval_consistent",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)  # payroll_id
    # Miro Employees maps to our users table (Usuarios). RESTRICT: payroll history is never deleted with a user.
    employee_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    store_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("stores.id", ondelete="RESTRICT"))
    year: Mapped[int] = mapped_column(SmallInteger)  # payroll_year
    month: Mapped[int] = mapped_column(SmallInteger)  # payroll_month (1-12)

    # Snapshots of the rates used, so a closed month never changes when settings or salaries do.
    base_salary: Mapped[Decimal] = _money()  # H  SALARIO
    iess_personal_rate: Mapped[Decimal] = mapped_column(Numeric(5, 2))  # X  IESS PERSONAL %
    pays_reserve_fund: Mapped[bool] = mapped_column(Boolean, default=False)  # U  FONDOS DE RESERVA?

    worked_days: Mapped[int] = mapped_column(SmallInteger, default=0)  # worked_days / I
    worked_hours: Mapped[Decimal] = _hours()  # worked_hours / J  HORAS TOTALES
    overtime_50_hours: Mapped[Decimal] = _hours()  # horas_suple / L  SUPLEMENTARIAS CANT
    overtime_100_hours: Mapped[Decimal] = _hours()  # horas_extra / N  EXTRAORDINARIAS CANT
    night_hours: Mapped[Decimal] = _hours()  # horas_noctu (no Excel column; surcharge pending)

    # Income inputs
    commissions: Mapped[Decimal] = _money()  # comisiones / P
    food_bonus: Mapped[Decimal] = _money()  # bono_alimen / Q
    efficiency_bonus: Mapped[Decimal] = _money()  # bono_eficien / R
    other_income: Mapped[Decimal] = _money()  # otros_ingresos / S  (no aportables)

    # Deduction inputs
    iess_unsecured_loan: Mapped[Decimal] = _money()  # ptmo_quiro / Z
    iess_mortgage_loan: Mapped[Decimal] = _money()  # ptmo_hipo / AA
    sickness_subsidy: Mapped[Decimal] = _money()  # AB  (Excel only)
    company_loan: Mapped[Decimal] = _money()  # AC  (Excel only)
    income_tax: Mapped[Decimal] = _money()  # imp_renta / AD
    salary_advance: Mapped[Decimal] = _money()  # anticipo_sueldo / AE
    inventory_deduction: Mapped[Decimal] = _money()  # desc_inventario / AF
    cash_deduction: Mapped[Decimal] = _money()  # desc_caja / AG
    platform_deduction: Mapped[Decimal] = _money()  # desc_plat / AH
    fines: Mapped[Decimal] = _money()  # desc_multas / AI
    meals_deduction: Mapped[Decimal] = _money()  # desc_alimen / AJ  ALMUERZOS
    late_deduction: Mapped[Decimal] = _money()  # desc_atrasos / AK
    employee_purchases: Mapped[Decimal] = _money()  # desc_consumos / AL
    other_deductions: Mapped[Decimal] = _money()  # otros_egresos / AM

    # Calculated (see payroll_calc)
    earned_salary: Mapped[Decimal] = _money()  # sueldo / K
    overtime_50_amount: Mapped[Decimal] = _money()  # M
    overtime_100_amount: Mapped[Decimal] = _money()  # O
    iess_taxable_income: Mapped[Decimal] = _money()  # T
    reserve_fund: Mapped[Decimal] = _money()  # V
    total_income: Mapped[Decimal] = _money()  # W
    iess_personal: Mapped[Decimal] = _money()  # Y
    total_deductions: Mapped[Decimal] = _money()  # AN
    net_pay: Mapped[Decimal] = mapped_column(MONEY, default=ZERO, server_default="0")  # AO (may be negative)

    # Approval and audit (approved_state / approved_time / modified_time = updated_at)
    is_approved: Mapped[bool] = mapped_column(Boolean, default=False)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    approved_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    updated_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
