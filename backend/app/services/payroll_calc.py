"""Rol de pagos formulas, taken literally from the client's ``PLANTILLA ROLES.xlsx``
(sheet "ROL DE PAGOS X SITIOS", row 9). Excel columns in brackets.

    earned_salary       [K] = salary / 30 * worked_days
    overtime_50_amount  [M] = salary / 240 * overtime_50_hours * 1.5     (suplementarias)
    overtime_100_amount [O] = salary / 240 * overtime_100_hours * 2      (extraordinarias)
    iess_taxable_income [T] = K + M + O + commissions [P] + efficiency_bonus [R]
    reserve_fund        [V] = T * 8.3 % when pays_reserve_fund [U], else 0
    total_income        [W] = T + V + other_income [S]
    iess_personal       [Y] = T * iess_personal_rate [X] / 100
    total_deductions   [AN] = Y + every deduction input [Z..AM]
    net_pay            [AO] = W - AN
    late_deduction     [AK] = late_minutes * amount_per_minute while "Cobrar Atrasos" is active

Atrasos are calculated by backend logic (client, Dec 16 2026), not taken from Novedades or the uploaded
template. The minutes late come from the biometric marks against the assigned schedule (Milestone 3;
grace minutes and which marks count are still open questions).

Notes, kept as in the template and listed as open questions for the client:
- food_bonus [Q] is not part of T nor W.
- other_income [S] is added to W but not to T, so it pays no IESS and no reserve fund. The template leaves it
  out of W; the client asked for this change on Dec 22 2026, so it overrides the template.
- The reserve-fund rate is 8.3 % in the template.
- Night hours have no formula. Employer provisions (AQ-AU) have no formula.
- Each calculated amount is rounded to cents (half up); the template does not round.
"""

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

from app.models.payroll import DEDUCTION_INPUTS, EDITABLE_INPUTS

CENT = Decimal("0.01")
DAYS_PER_MONTH = Decimal(30)
HOURS_PER_MONTH = Decimal(240)
OVERTIME_50_FACTOR = Decimal("1.5")
OVERTIME_100_FACTOR = Decimal(2)
RESERVE_FUND_RATE = Decimal("8.3")


def money(value: Decimal) -> Decimal:
    return value.quantize(CENT, rounding=ROUND_HALF_UP)


def late_deduction(late_minutes: int, amount_per_minute: Decimal, *, active: bool) -> Decimal:
    """Atrasos [AK] = minutes late x "Monto Cobro por minuto" (Configuracion > Reglas de Horas), 0 when off."""
    if not active or late_minutes <= 0 or amount_per_minute <= 0:
        return Decimal("0.00")
    return money(Decimal(late_minutes) * amount_per_minute)


@dataclass(frozen=True, slots=True)
class PayrollInput:
    base_salary: Decimal
    worked_days: int
    overtime_50_hours: Decimal
    overtime_100_hours: Decimal
    commissions: Decimal
    efficiency_bonus: Decimal
    other_income: Decimal
    pays_reserve_fund: bool
    iess_personal_rate: Decimal
    deductions: tuple[Decimal, ...]


@dataclass(frozen=True, slots=True)
class PayrollAmounts:
    earned_salary: Decimal
    overtime_50_amount: Decimal
    overtime_100_amount: Decimal
    iess_taxable_income: Decimal
    reserve_fund: Decimal
    total_income: Decimal
    iess_personal: Decimal
    total_deductions: Decimal
    net_pay: Decimal


def calculate(data: PayrollInput) -> PayrollAmounts:
    # Multiply before dividing so a value like 57.505 is not stored as 57.50499... and rounded down.
    salary = data.base_salary
    earned = money(salary * data.worked_days / DAYS_PER_MONTH)
    ot50 = money(salary * data.overtime_50_hours * OVERTIME_50_FACTOR / HOURS_PER_MONTH)
    ot100 = money(salary * data.overtime_100_hours * OVERTIME_100_FACTOR / HOURS_PER_MONTH)
    taxable = earned + ot50 + ot100 + money(data.commissions) + money(data.efficiency_bonus)
    reserve = money(taxable * RESERVE_FUND_RATE / 100) if data.pays_reserve_fund else Decimal("0.00")
    total_income = taxable + reserve + money(data.other_income)
    iess = money(taxable * data.iess_personal_rate / 100)
    total_deductions = iess + sum((money(d) for d in data.deductions), Decimal("0.00"))
    return PayrollAmounts(
        earned_salary=earned,
        overtime_50_amount=ot50,
        overtime_100_amount=ot100,
        iess_taxable_income=taxable,
        reserve_fund=reserve,
        total_income=total_income,
        iess_personal=iess,
        total_deductions=total_deductions,
        net_pay=total_income - total_deductions,
    )


def recalculate(entry) -> None:
    """Fill the calculated columns of a ``PayrollEntry`` (or any object with the same attributes)."""
    amounts = calculate(
        PayrollInput(
            base_salary=entry.base_salary,
            worked_days=entry.worked_days,
            overtime_50_hours=entry.overtime_50_hours,
            overtime_100_hours=entry.overtime_100_hours,
            commissions=entry.commissions,
            efficiency_bonus=entry.efficiency_bonus,
            other_income=entry.other_income,
            pays_reserve_fund=entry.pays_reserve_fund,
            iess_personal_rate=entry.iess_personal_rate,
            deductions=tuple(getattr(entry, f) for f in DEDUCTION_INPUTS),
        )
    )
    for field in PayrollAmounts.__slots__:
        setattr(entry, field, getattr(amounts, field))


class PayrollLockedError(Exception):
    """The row belongs to an approved (closed) rol and can no longer change. The API answers 409."""


def apply_edit(entry, changes: dict[str, Decimal], *, updated_by_id=None) -> None:
    """Apply an inline edit (``PayrollEntryEdit.changes()``) to a ``PayrollEntry`` and recalculate it.

    Refuses approved rows and any field outside ``EDITABLE_INPUTS``, even if a caller skipped the schema.
    """
    if entry.is_approved:
        raise PayrollLockedError("approved")
    unknown = set(changes) - set(EDITABLE_INPUTS)
    if unknown:
        raise ValueError(f"Not editable: {', '.join(sorted(unknown))}")
    for field, value in changes.items():
        setattr(entry, field, money(Decimal(value)))
    if updated_by_id is not None:
        entry.updated_by_id = updated_by_id
    recalculate(entry)
