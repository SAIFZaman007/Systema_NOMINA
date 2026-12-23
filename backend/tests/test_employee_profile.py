from datetime import date, timedelta

import pytest
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.models import Child, EmployeeDocument, EmployeeLaborData, User, employee_children
from app.schemas.employee import ChildIn, EmployeeDocumentIn, EmployeeLaborDataIn, EmployeeProfileIn

# Synthetic values only: no real person's data in tests.
BANK = {"bank_name": "Banco Demo", "bank_account_type": "savings", "bank_account_number": "220-123 4567"}


@pytest.mark.parametrize("phone", ["0991234567", "099 123 4567", "022345678", "(02) 234-5678", "+593 99 123 4567"])
def test_accepts_phones(phone):
    assert EmployeeLaborDataIn(emergency_contact_name="Demo", emergency_contact_phone=phone)


@pytest.mark.parametrize("phone", ["12345", "099123456", "0812345678", "abc", "+12345"])
def test_rejects_phones(phone):
    with pytest.raises(ValidationError):
        EmployeeLaborDataIn(emergency_contact_name="Demo", emergency_contact_phone=phone)


def test_normalises_account_and_hides_it_from_repr():
    data = EmployeeLaborDataIn(**BANK)
    assert data.bank_account_number == "2201234567"
    assert "2201234567" not in repr(data)


@pytest.mark.parametrize(
    "patch",
    [
        {"bank_account_number": "12AB"},
        {"bank_account_type": None},
        {"blood_type": "Z+"},
        {"marital_status": "soltero"},
        {"birth_date": date.today() + timedelta(days=1)},
        {"home_address": "x" * 256},
        {"children_count": 31},
        {"emergency_contact_relationship": "Vecino"},
        {"spouse_works": "maybe"},
        {"unknown": 1},
    ],
)
def test_rejects_invalid_labor_data(patch):
    with pytest.raises(ValidationError):
        EmployeeLaborDataIn(**(BANK | patch))


def test_emergency_contact_needs_name_and_phone():
    with pytest.raises(ValidationError):
        EmployeeLaborDataIn(emergency_contact_relationship="mother")


def test_children_count_covers_the_list():
    child = ChildIn(name="Hijo Demo", birth_date=date(2020, 1, 1))
    with pytest.raises(ValidationError):
        EmployeeProfileIn(labor=EmployeeLaborDataIn(children_count=0), children=[child])
    assert EmployeeProfileIn(labor=EmployeeLaborDataIn(children_count=2), children=[child])


async def test_stores_labor_data_and_children(session_factory):
    async with session_factory() as session:
        employee = (await session.execute(select(User).where(User.email == "op@test.com"))).scalar_one()
        data = EmployeeLaborDataIn(blood_type="O+", marital_status="married", children_count=1, **BANK)
        session.add(EmployeeLaborData(employee_id=employee.id, **data.model_dump()))
        child = Child(name="Hijo Demo", birth_date=date(2020, 1, 1), birth_certificate_file="nomina/actas/demo")
        session.add(child)
        await session.flush()
        await session.execute(employee_children.insert().values(employee_id=employee.id, child_id=child.id))
        await session.commit()

        row = (await session.execute(select(EmployeeLaborData))).scalar_one()
        assert row.bank_account_number == "2201234567"
        assert row.disability is False
        linked = (await session.execute(select(employee_children.c.child_id))).scalars().all()
        assert linked == [child.id]

        # One labor-data row per employee.
        session.add(EmployeeLaborData(employee_id=employee.id))
        with pytest.raises(IntegrityError):
            await session.commit()


def test_spouse_works_is_optional_yes_no():
    assert EmployeeLaborDataIn().spouse_works is None
    assert EmployeeLaborDataIn(spouse_works=False).spouse_works is False


def test_person_files_are_limited():
    doc = {"name": "contrato.pdf", "size": 1000, "file": "nomina/personas/demo"}
    assert EmployeeProfileIn(documents=[EmployeeDocumentIn(**doc)])
    with pytest.raises(ValidationError):
        EmployeeDocumentIn(**(doc | {"size": 5 * 1024 * 1024 + 1}))
    with pytest.raises(ValidationError):
        EmployeeProfileIn(documents=[EmployeeDocumentIn(**doc)] * 21)


async def test_stores_person_files_and_spouse_works(session_factory):
    async with session_factory() as session:
        employee = (await session.execute(select(User).where(User.email == "op@test.com"))).scalar_one()
        session.add(EmployeeLaborData(employee_id=employee.id, spouse_works=True))
        session.add(
            EmployeeDocument(employee_id=employee.id, name="contrato.pdf", size=1000, file="nomina/personas/demo")
        )
        await session.commit()
        assert (await session.execute(select(EmployeeLaborData.spouse_works))).scalar_one() is True
        assert (await session.execute(select(EmployeeDocument.name))).scalars().all() == ["contrato.pdf"]
