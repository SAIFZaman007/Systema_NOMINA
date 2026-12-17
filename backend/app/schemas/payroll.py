import uuid
from datetime import datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.common import ORMModel

# numeric(12,2) / numeric(6,2): non-negative, two decimals, bounded by the column size.
Money = Annotated[Decimal, Field(ge=0, le=Decimal("9999999999.99"), max_digits=12, decimal_places=2)]
Hours = Annotated[Decimal, Field(ge=0, le=744, max_digits=6, decimal_places=2)]  # 744 h = 31 days


class PayrollEntryInput(BaseModel):
    """Values HR types or uploads with the template. Calculated amounts are never accepted from clients."""

    model_config = ConfigDict(extra="forbid")

    pays_reserve_fund: bool = False
    worked_days: int = Field(default=0, ge=0, le=31)
    worked_hours: Hours = Decimal(0)
    overtime_50_hours: Hours = Decimal(0)
    overtime_100_hours: Hours = Decimal(0)
    night_hours: Hours = Decimal(0)
    commissions: Money = Decimal(0)
    food_bonus: Money = Decimal(0)
    efficiency_bonus: Money = Decimal(0)
    other_income: Money = Decimal(0)
    iess_unsecured_loan: Money = Decimal(0)
    iess_mortgage_loan: Money = Decimal(0)
    sickness_subsidy: Money = Decimal(0)
    company_loan: Money = Decimal(0)
    income_tax: Money = Decimal(0)
    salary_advance: Money = Decimal(0)
    inventory_deduction: Money = Decimal(0)
    cash_deduction: Money = Decimal(0)
    platform_deduction: Money = Decimal(0)
    fines: Money = Decimal(0)
    meals_deduction: Money = Decimal(0)
    late_deduction: Money = Decimal(0)
    employee_purchases: Money = Decimal(0)
    other_deductions: Money = Decimal(0)


class PayrollEntryEdit(BaseModel):
    """``PATCH /payroll/{store}/{year}/{month}/entries/{employee_id}``: inline edit of the Rol table.

    Only the cells the client's template paints green may be sent (``app.models.payroll.EDITABLE_INPUTS``,
    kept in sync by a test); any other key, including calculated amounts, hours, bono alimentacion and
    atrasos, is rejected (extra="forbid").
    Send only the fields that changed; at least one is required. The server recalculates T, V, W, Y, AN, AO.
    """

    model_config = ConfigDict(extra="forbid")

    commissions: Money | None = None
    efficiency_bonus: Money | None = None
    other_income: Money | None = None
    iess_unsecured_loan: Money | None = None
    iess_mortgage_loan: Money | None = None
    sickness_subsidy: Money | None = None
    company_loan: Money | None = None
    income_tax: Money | None = None
    salary_advance: Money | None = None
    inventory_deduction: Money | None = None
    cash_deduction: Money | None = None
    platform_deduction: Money | None = None
    fines: Money | None = None
    meals_deduction: Money | None = None
    employee_purchases: Money | None = None
    other_deductions: Money | None = None

    @model_validator(mode="after")
    def _not_empty(self):
        if not self.changes():
            raise ValueError("Send at least one editable field.")
        return self

    def changes(self) -> dict[str, Decimal]:
        """The fields that were sent, without nulls."""
        return {k: v for k, v in self.model_dump(exclude_unset=True).items() if v is not None}


class PayrollEntryOut(PayrollEntryInput, ORMModel):
    model_config = ConfigDict(from_attributes=True, extra="ignore")

    id: uuid.UUID
    employee_id: uuid.UUID
    store_id: uuid.UUID
    year: int
    month: int
    base_salary: Decimal
    iess_personal_rate: Decimal
    earned_salary: Decimal
    overtime_50_amount: Decimal
    overtime_100_amount: Decimal
    iess_taxable_income: Decimal
    reserve_fund: Decimal
    total_income: Decimal
    iess_personal: Decimal
    total_deductions: Decimal
    net_pay: Decimal
    is_approved: bool
    approved_at: datetime | None
    approved_by_id: uuid.UUID | None
    updated_at: datetime
