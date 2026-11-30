"""Pydantic schemas for People, IOUs, Repayments, Forgiveness, and Split conversions."""

import datetime as dt
from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import Field, field_validator

from app.schemas.base import ApiModel
from app.utils.money import MAX_AMOUNT


def _clean_currency(value: str) -> str:
    code = value.strip().upper()
    if len(code) < 3 or len(code) > 6 or not code.isalpha():
        raise ValueError("Currency must be a valid 3-6 letter ISO code")
    return code


class PersonCreate(ApiModel):
    name: str = Field(min_length=1, max_length=120)
    contact: str | None = Field(default=None, max_length=120)
    avatar_color: str = Field(default="#5B8CFF", pattern=r"^#[0-9A-Fa-f]{6}$")


class PersonUpdate(ApiModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    contact: str | None = Field(default=None, max_length=120)
    avatar_color: str | None = Field(default=None, pattern=r"^#[0-9A-Fa-f]{6}$")


class PersonOut(ApiModel):
    id: UUID
    user_id: UUID
    name: str
    contact: str | None = None
    avatar_color: str
    created_at: datetime
    updated_at: datetime


class IouPaymentCreate(ApiModel):
    amount_minor: int = Field(gt=0, le=MAX_AMOUNT)
    date: str | None = None
    account_id: UUID | None = None
    note: str | None = Field(default=None, max_length=500)


class IouPaymentOut(ApiModel):
    id: UUID
    user_id: UUID
    iou_id: UUID
    amount_minor: int
    date: datetime
    account_id: UUID | None = None
    transaction_id: UUID | None = None
    note: str | None = None
    created_at: datetime


class IouCreate(ApiModel):
    person_id: UUID | None = None
    person_name: str | None = Field(default=None, min_length=1, max_length=120)
    person_contact: str | None = Field(default=None, max_length=120)
    person_avatar_color: str | None = Field(default=None, pattern=r"^#[0-9A-Fa-f]{6}$")
    direction: Literal["lent", "borrowed"]
    principal_minor: int = Field(gt=0, le=MAX_AMOUNT)
    currency: str = Field(default="USD", min_length=3, max_length=6)
    date: str | None = None
    due_date: str | None = None
    note: str | None = Field(default=None, max_length=500)
    linked_account_id: UUID | None = None
    record_cash_movement: bool = True
    source_split_id: str | None = Field(default=None, max_length=120)

    _check_currency = field_validator("currency")(_clean_currency)


class IouUpdate(ApiModel):
    due_date: str | None = None
    note: str | None = Field(default=None, max_length=500)
    snoozed_until: str | None = None


class IouForgiveRequest(ApiModel):
    convert_to_expense: bool = False
    account_id: UUID | None = None
    category_id: UUID | None = None
    date: str | None = None
    note: str | None = Field(default=None, max_length=500)


class IouSplitShareItem(ApiModel):
    person_name: str = Field(min_length=1, max_length=120)
    person_contact: str | None = Field(default=None, max_length=120)
    amount_minor: int = Field(gt=0, le=MAX_AMOUNT)
    note: str | None = Field(default=None, max_length=500)


class IouSplitConvertRequest(ApiModel):
    source_transaction_id: UUID | None = None
    currency: str = Field(default="USD", min_length=3, max_length=6)
    date: str | None = None
    due_date: str | None = None
    shares: list[IouSplitShareItem] = Field(min_length=1, max_length=30)

    _check_currency = field_validator("currency")(_clean_currency)


class IouOut(ApiModel):
    id: UUID
    user_id: UUID
    person_id: UUID
    direction: str
    principal_minor: int
    paid_minor: int = 0
    outstanding_minor: int = 0
    currency: str
    date: datetime
    due_date: dt.date | None = None
    note: str | None = None
    status: str
    linked_account_id: UUID | None = None
    linked_transaction_id: UUID | None = None
    forgiven_as_expense: bool = False
    forgiven_transaction_id: UUID | None = None
    snoozed_until: dt.date | None = None
    source_split_id: str | None = None
    created_at: datetime
    updated_at: datetime
    person: PersonOut
    payments: list[IouPaymentOut] = Field(default_factory=list)


class IouOverviewOut(ApiModel):
    people: list[PersonOut]
    ious: list[IouOut]
