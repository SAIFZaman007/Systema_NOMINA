"""API schemas for an employee's personal data (Miro Employee_labor_data and Sons).

Same rules as the front-end form (frontend/src/features/users/validation.ts). Option codes are
editable defaults pending the client's confirmation (README, "Open questions").
"""

import re
import uuid
from datetime import date
from typing import Annotated, Literal, Self

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints, model_validator

BloodType = Literal["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"]
MaritalStatus = Literal["single", "married", "civil_union", "divorced", "widowed"]
AccountType = Literal["savings", "checking"]
EducationLevel = Literal["none", "primary", "secondary", "technical", "university", "postgraduate"]
Relationship = Literal[
    "father", "mother", "spouse", "partner", "son", "daughter", "sibling", "grandparent", "relative", "friend", "other"
]

MAX_CHILDREN = 30
MAX_DOCUMENTS = 20
MAX_DOCUMENT_BYTES = 5 * 1024 * 1024

_PHONE_CHARS = re.compile(r"^\+?[\d\s().-]+$")


def _phone(value: str) -> str:
    """Ecuador national (09XXXXXXXX mobile, 0[2-7]XXXXXXX landline) or international +<7-15 digits>."""
    digits = re.sub(r"\D", "", value)
    ok = bool(_PHONE_CHARS.match(value)) and (
        (value.startswith("+") and 7 <= len(digits) <= 15)
        or (digits.startswith("09") and len(digits) == 10)
        or (bool(re.match(r"^0[2-7]", digits)) and len(digits) == 9)
    )
    if not ok:
        raise ValueError("invalid phone number")
    return value


def _account(value: str) -> str:
    digits = re.sub(r"[\s-]", "", value)
    if not re.fullmatch(r"\d{5,20}", digits):
        raise ValueError("account number must have 5 to 20 digits")
    return digits


def _past(value: date) -> date:
    if not date(1900, 1, 1) <= value <= date.today():
        raise ValueError("date must not be in the future")
    return value


def _text(max_length: int):
    return Annotated[str | None, StringConstraints(strip_whitespace=True, min_length=1, max_length=max_length)]


Phone = Annotated[str, StringConstraints(strip_whitespace=True, max_length=20), AfterValidator(_phone)]
PastDate = Annotated[date, AfterValidator(_past)]


class EmployeeLaborDataIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    disability: bool = False
    blood_type: BloodType | None = None
    birth_date: PastDate | None = None
    birth_country: _text(100) = None
    birth_city: _text(100) = None
    home_address: _text(255) = None
    home_city: _text(100) = None
    home_country: _text(100) = None
    bank_name: _text(100) = None
    # Hidden from repr so the number never lands in logs or tracebacks.
    bank_account_number: Annotated[str, AfterValidator(_account)] | None = Field(default=None, repr=False)
    bank_account_type: AccountType | None = None
    education_level: EducationLevel | None = None
    degree_title: _text(50) = None
    marital_status: MaritalStatus | None = None
    emergency_contact_name: _text(50) = None
    emergency_contact_relationship: Relationship | None = None
    emergency_contact_phone: Phone | None = None
    spouse_name: _text(50) = None
    spouse_works: bool | None = None  # Figma "Trabajo Cónyuge"
    spouse_employer: _text(50) = None
    spouse_position: _text(50) = None
    children_count: int = Field(default=0, ge=0, le=MAX_CHILDREN)

    @model_validator(mode="after")
    def _groups(self) -> Self:
        bank = (self.bank_name, self.bank_account_type, self.bank_account_number)
        if any(bank) and not all(bank):
            raise ValueError("bank name, account type and account number go together")
        emergency = (self.emergency_contact_name, self.emergency_contact_relationship, self.emergency_contact_phone)
        if any(emergency) and not (self.emergency_contact_name and self.emergency_contact_phone):
            raise ValueError("the emergency contact needs a name and a phone")
        return self


class ChildIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: uuid.UUID | None = None
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
    birth_date: PastDate
    birth_certificate_file: Annotated[str, StringConstraints(max_length=255)] | None = None


class EmployeeDocumentIn(BaseModel):
    """A person file ("Cargar Archivos"): reference returned by POST /people/documents."""

    model_config = ConfigDict(extra="forbid")

    id: uuid.UUID | None = None
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    size: int = Field(ge=0, le=MAX_DOCUMENT_BYTES)
    file: Annotated[str, StringConstraints(min_length=1, max_length=255)]


class EmployeeProfileIn(BaseModel):
    """Body of PATCH /people/{id} for the personal data (Milestone 3)."""

    model_config = ConfigDict(extra="forbid")

    labor: EmployeeLaborDataIn = EmployeeLaborDataIn()
    children: list[ChildIn] = Field(default_factory=list, max_length=MAX_CHILDREN)
    documents: list[EmployeeDocumentIn] = Field(default_factory=list, max_length=MAX_DOCUMENTS)

    @model_validator(mode="after")
    def _count(self) -> Self:
        if self.labor.children_count < len(self.children):
            raise ValueError("children_count cannot be lower than the registered children")
        return self
