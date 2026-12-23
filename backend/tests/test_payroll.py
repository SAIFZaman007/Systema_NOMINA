from decimal import Decimal

import pytest
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.models import PayrollEntry, Store, User
from app.models.payroll import EDITABLE_INPUTS
from app.schemas.payroll import PayrollEntryEdit, PayrollEntryInput, PayrollEntryOut
from app.services.payroll_calc import (
    PayrollInput,
    PayrollLockedError,
    apply_edit,
    calculate,
    late_deduction,
    recalculate,
)

D = Decimal
ZERO = D("0.00")


def template_row(**overrides) -> PayrollInput:
    """Row 9 of PLANTILLA ROLES.xlsx (ROL DE PAGOS X SITIOS), with the commission sheet empty."""
    values = {
        "base_salary": D("460.04"),
        "worked_days": 18,
        "overtime_50_hours": D(20),
        "overtime_100_hours": D(5),
        "commissions": ZERO,
        "efficiency_bonus": ZERO,
        "other_income": ZERO,
        "pays_reserve_fund": True,
        "iess_personal_rate": D("9.45"),
        "deductions": (D("5.42"),),  # DESCUENTO INVENTARIO
    }
    return PayrollInput(**(values | overrides))


def test_matches_excel_template_row():
    a = calculate(template_row())
    assert a.earned_salary == D("276.02")  # 460.04 / 30 * 18 = 276.024
    assert a.overtime_50_amount == D("57.51")  # 460.04 / 240 * 20 * 1.5 = 57.505
    assert a.overtime_100_amount == D("19.17")  # 460.04 / 240 * 5 * 2 = 19.1683
    assert a.iess_taxable_income == D("352.70")
    assert a.reserve_fund == D("29.27")  # 352.70 * 8.3 % = 29.2741
    assert a.total_income == D("381.97")
    assert a.iess_personal == D("33.33")  # 352.70 * 9.45 % = 33.330
    assert a.total_deductions == D("38.75")
    assert a.net_pay == D("343.22")


def test_food_bonus_and_non_contributable_income_stay_out_of_totals():
    # The template's T and W leave out Q (bono alimentacion) and S (otros ingresos no aportables).
    a = calculate(template_row(commissions=D(10), efficiency_bonus=D(5)))
    assert a.iess_taxable_income == D("367.70")


def test_reserve_fund_only_when_flagged():
    assert calculate(template_row(pays_reserve_fund=False)).reserve_fund == ZERO


async def test_entry_persists_and_rejects_duplicates_and_negatives(session_factory):
    async with session_factory() as session:
        admin = (await session.scalars(select(User).where(User.email == "admin@test.com"))).one()
        store = Store(name="Recreo")
        session.add(store)
        await session.flush()
        data = PayrollEntryInput(worked_days=18, overtime_50_hours=D(20), inventory_deduction=D("5.42"))
        entry = PayrollEntry(
            employee_id=admin.id,
            store_id=store.id,
            year=2026,
            month=12,
            base_salary=D("460.04"),
            iess_personal_rate=D("9.45"),
            **data.model_dump(),
        )
        recalculate(entry)
        session.add(entry)
        await session.commit()
        out = PayrollEntryOut.model_validate(entry)
        assert out.earned_salary == D("276.02")
        assert out.is_approved is False

        session.add(
            PayrollEntry(employee_id=admin.id, store_id=store.id, year=2026, month=12, iess_personal_rate=D("9.45"))
        )
        with pytest.raises(IntegrityError):
            await session.commit()


@pytest.mark.parametrize(
    "payload",
    [{"fines": "-1"}, {"worked_days": 32}, {"overtime_50_hours": "800"}, {"net_pay": "100"}, {"fines": "1.234"}],
)
def test_input_validation(payload):
    with pytest.raises(ValidationError):
        PayrollEntryInput.model_validate(payload)


# --- Inline editing (green cells of the template) -------------------------------------------------

GREEN_CELLS = {  # Excel column -> field, read from the fills of row 9 (FF00FF00)
    "P": "commissions",
    "R": "efficiency_bonus",
    "S": "other_income",
    "Z": "iess_unsecured_loan",
    "AA": "iess_mortgage_loan",
    "AB": "sickness_subsidy",
    "AC": "company_loan",
    "AD": "income_tax",
    "AE": "salary_advance",
    "AF": "inventory_deduction",
    "AG": "cash_deduction",
    "AH": "platform_deduction",
    "AI": "fines",
    "AJ": "meals_deduction",
    "AL": "employee_purchases",
    "AM": "other_deductions",
}


def test_editable_inputs_are_the_green_cells():
    assert set(EDITABLE_INPUTS) == set(GREEN_CELLS.values())
    assert set(PayrollEntryEdit.model_fields) == set(EDITABLE_INPUTS)
    assert "food_bonus" not in EDITABLE_INPUTS
    assert "late_deduction" not in EDITABLE_INPUTS


def make_entry(**overrides) -> PayrollEntry:
    data = PayrollEntryInput(
        worked_days=18, overtime_50_hours=D(20), overtime_100_hours=D(5), inventory_deduction=D("5.42")
    )
    entry = PayrollEntry(
        base_salary=D("460.04"),
        iess_personal_rate=D("9.45"),
        **(data.model_dump() | {"pays_reserve_fund": True, "is_approved": False} | overrides),
    )
    recalculate(entry)
    return entry


def test_edit_recalculates_totals():
    entry = make_entry()
    assert entry.net_pay == D("343.22")
    edit = PayrollEntryEdit.model_validate({"commissions": "10", "efficiency_bonus": "5.5", "other_income": "7"})
    apply_edit(entry, edit.changes())
    # T = 352.70 + 10 + 5.50 = 368.20; V = 30.56 (368.20 * 8.3 % = 30.5606); W = 368.20 + 30.56 + 7 = 405.76
    assert entry.iess_taxable_income == D("368.20")
    assert entry.reserve_fund == D("30.56")
    assert entry.total_income == D("405.76")
    # Y = 368.20 * 9.45 % = 34.7949 -> 34.79; AN = 34.79 + 5.42
    assert entry.iess_personal == D("34.79")
    assert entry.total_deductions == D("40.21")
    assert entry.net_pay == D("365.55")


def test_other_income_adds_to_total_income_but_not_to_the_iess_base():
    # Client, Dec 22 2026: "Otros ingresos no aportables" [S] is part of Total Ingresos [W], not of T.
    before, after = make_entry(), make_entry()
    apply_edit(after, PayrollEntryEdit(other_income=D("100")).changes())
    assert after.total_income == before.total_income + 100
    assert after.net_pay == before.net_pay + 100
    for field in ("iess_taxable_income", "reserve_fund", "iess_personal", "total_deductions"):
        assert getattr(after, field) == getattr(before, field)


def test_food_bonus_stays_out_of_total_income():
    assert make_entry(food_bonus=D("50")).total_income == make_entry().total_income


def test_edit_deductions_change_only_egresos_and_net():
    entry = make_entry()
    apply_edit(entry, PayrollEntryEdit(fines=D("12.30"), other_deductions=D("0.70")).changes())
    assert entry.iess_taxable_income == D("352.70")
    assert entry.total_deductions == D("51.75")  # 38.75 + 13.00
    assert entry.net_pay == D("330.22")


def test_edit_refused_on_approved_rows():
    entry = make_entry(is_approved=True)
    with pytest.raises(PayrollLockedError):
        apply_edit(entry, {"fines": D(1)})
    assert entry.fines == ZERO


def test_apply_edit_refuses_read_only_fields_even_without_schema():
    with pytest.raises(ValueError, match="food_bonus"):
        apply_edit(make_entry(), {"food_bonus": D(1)})


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"fines": None},
        {"fines": "-0.01"},
        {"fines": "1.234"},
        {"food_bonus": "1"},
        {"late_deduction": "1"},
        {"worked_days": 10},
        {"net_pay": "100"},
        {"total_deductions": "1"},
    ],
)
def test_edit_schema_rejects(payload):
    with pytest.raises(ValidationError):
        PayrollEntryEdit.model_validate(payload)


def test_edit_schema_keeps_only_sent_fields():
    edit = PayrollEntryEdit.model_validate({"income_tax": "3.10", "fines": "0"})
    assert edit.changes() == {"income_tax": D("3.10"), "fines": D(0)}


@pytest.mark.parametrize(
    ("minutes", "rate", "active", "expected"),
    [
        (37, "0.02", True, "0.74"),
        (10, "0.125", True, "1.25"),  # half up, as in the frontend mock
        (37, "0.02", False, "0.00"),
        (0, "0.02", True, "0.00"),
        (-5, "0.02", True, "0.00"),
    ],
)
def test_late_deduction(minutes, rate, active, expected):
    assert late_deduction(minutes, Decimal(rate), active=active) == Decimal(expected)
