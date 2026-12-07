"""Ledger-domain schemas: accounts, categories, transactions.

Amounts cross the API in integer minor units (parity with the TS entities).
"""

from datetime import datetime
from uuid import UUID

from pydantic import Field, field_validator

from app.schemas.base import ApiModel
from app.utils.money import MAX_AMOUNT

# ---------- Categories ----------

class CategoryOut(ApiModel):
    id: UUID
    user_id: UUID
    name: str
    type: str
    icon: str | None = None
    color: str | None = None
    created_at: datetime


class CategorySave(ApiModel):
    """Upsert payload — mirrors saveCategory (id present -> update)."""

    id: UUID | None = None
    name: str = Field(min_length=1, max_length=255)
    type: str = Field(pattern="^(income|expense|transfer)$")
    icon: str | None = None
    color: str | None = Field(default=None, pattern=r"^#[0-9A-Fa-f]{6}$")

    @field_validator("color", mode="before")
    @classmethod
    def _empty_color_to_none(cls, v):
        return None if v == "" else v


# ---------- Accounts ----------

class AccountOut(ApiModel):
    id: UUID
    user_id: UUID
    name: str
    type: str
    balance: int  # minor units
    currency: str = "NPR"
    institution: str | None = None
    credit_limit: int | None = None
    is_archived: bool
    plaid_item_id: UUID | None = None
    plaid_account_id: str | None = None
    created_at: datetime
    updated_at: datetime


class AccountSave(ApiModel):
    """Upsert payload — mirrors saveAccount (id present -> update)."""

    id: UUID | None = None
    name: str = Field(min_length=1, max_length=100)
    type: str = Field(min_length=1)
    balance: int = Field(ge=-MAX_AMOUNT, le=MAX_AMOUNT)  # minor units
    currency: str | None = Field(default=None, min_length=3, max_length=6)
    institution: str | None = Field(default=None, max_length=100)
    credit_limit: int | None = Field(default=None, gt=0, le=MAX_AMOUNT)

    @field_validator("currency")
    @classmethod
    def _norm_currency(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip().upper()
        if not cleaned.isalpha():
            raise ValueError("Currency code must contain letters only")
        return cleaned


# ---------- Transactions ----------

class CategoryRef(ApiModel):
    id: UUID
    name: str
    type: str
    icon: str | None = None
    color: str | None = None


class AccountRef(ApiModel):
    id: UUID
    name: str
    type: str
    currency: str = "NPR"


class TransactionOut(ApiModel):
    id: UUID
    user_id: UUID
    account_id: UUID
    category_id: UUID | None = None
    amount: int  # signed minor units
    type: str
    date: datetime
    merchant: str | None = None
    notes: str | None = None
    status: str
    transfer_group_id: UUID | None = None
    recurring_id: UUID | None = None
    preset_id: UUID | None = None
    plaid_transaction_id: str | None = None
    created_at: datetime
    updated_at: datetime
    account: AccountRef | None = None
    category: CategoryRef | None = None


class TransactionSave(ApiModel):
    """Create/update payload — mirrors saveTransaction semantics.

    `amount` is a positive major-unit minor-int count of the transaction value;
    sign is derived from `type` exactly like the TS action did.
    """

    id: UUID | None = None
    amount: int = Field(gt=0, le=MAX_AMOUNT)
    type: str = Field(pattern="^(income|expense)$")
    account_id: UUID
    category_id: UUID | None = None
    merchant: str | None = Field(default=None, max_length=255)
    date: str  # ISO date or datetime; anchored per parse_date_input
    notes: str | None = Field(default=None, max_length=1000)
    recurring_id: UUID | None = None


class TransferSave(ApiModel):
    """Mirrors createTransfer / TransferSchema (source != destination enforced
    here AND re-checked in the service)."""

    id: UUID | None = None
    transfer_group_id: UUID | None = None
    amount: int = Field(gt=0, le=MAX_AMOUNT)
    source_account_id: UUID
    destination_account_id: UUID
    category_id: UUID | None = None
    date: str
    notes: str | None = Field(default=None, max_length=1000)


class ImportRecord(ApiModel):
    account_id: UUID
    category_id: UUID | None = None
    amount: int = Field(gt=0, le=MAX_AMOUNT)  # positive minor units
    type: str = Field(pattern="^(income|expense)$")
    merchant: str | None = None
    date: str
    notes: str | None = None


class ImportRequest(ApiModel):
    records: list[ImportRecord] = Field(min_length=1, max_length=5000)


class ImportResult(ApiModel):
    success: bool
    count: int = 0
    error: str | None = None


class RecurringSave(ApiModel):
    """Mirrors saveRecurringTransaction (import-actions.ts)."""

    id: UUID | None = None
    account_id: UUID
    category_id: UUID | None = None
    amount: int = Field(gt=0, le=MAX_AMOUNT)  # positive minor units; sign from type
    type: str = Field(pattern="^(income|expense)$")
    merchant: str | None = None
    frequency: str = Field(pattern="^(daily|weekly|monthly|yearly)$")
    start_date: str
    end_date: str | None = None
    next_date: str
    notes: str | None = None
    status: str = Field(default="active", pattern="^(active|paused|archived)$")


class RecurringOut(ApiModel):
    id: UUID
    user_id: UUID
    account_id: UUID
    category_id: UUID | None = None
    amount: int
    type: str
    frequency: str
    start_date: datetime
    end_date: datetime | None = None
    next_date: datetime
    status: str
    merchant: str | None = None
    notes: str | None = None
    created_at: datetime
    updated_at: datetime


# ---------- One-tap Presets ----------

class PresetSave(ApiModel):
    id: UUID | None = None
    label: str = Field(min_length=1, max_length=60)
    amount_minor: int = Field(gt=0, le=MAX_AMOUNT)
    currency: str = Field(default="NPR", min_length=3, max_length=6)
    type: str = Field(default="expense", pattern="^(income|expense)$")
    category_id: UUID | None = None
    account_id: UUID
    merchant: str | None = Field(default=None, max_length=255)
    notes: str | None = Field(default=None, max_length=1000)
    tags: list[str] = Field(default_factory=list, max_length=12)
    icon: str | None = Field(default=None, max_length=32)
    color: str | None = Field(default=None, pattern=r"^#[0-9A-Fa-f]{6}$")
    sort_order: int = Field(default=0, ge=0)
    pinned: bool = True


class PresetOut(ApiModel):
    id: UUID
    user_id: UUID
    label: str
    amount_minor: int
    currency: str
    type: str
    category_id: UUID | None = None
    account_id: UUID
    merchant: str | None = None
    notes: str | None = None
    tags: list[str] = Field(default_factory=list)
    icon: str | None = None
    color: str | None = None
    sort_order: int
    pinned: bool
    use_count: int
    today_count: int = 0
    last_used_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    account: AccountRef | None = None
    category: CategoryRef | None = None


class PresetLogRequest(ApiModel):
    amount_minor: int | None = Field(default=None, gt=0, le=MAX_AMOUNT)
    notes: str | None = Field(default=None, max_length=1000)
    date: str | None = None


class PresetLogOut(ApiModel):
    transaction: TransactionOut
    preset: PresetOut
    previous_use_count: int
    previous_last_used_at: datetime | None = None


class PresetUndoRequest(ApiModel):
    transaction_id: UUID
    previous_use_count: int = Field(ge=0)
    previous_last_used_at: datetime | None = None


class PresetReorderRequest(ApiModel):
    ordered_ids: list[UUID] = Field(min_length=1, max_length=200)


class PresetSuggestionOut(ApiModel):
    key: str
    label: str
    merchant: str
    amount_minor: int
    currency: str
    type: str
    category_id: UUID | None = None
    category_name: str | None = None
    account_id: UUID
    account_name: str | None = None
    icon: str | None = None
    color: str | None = None
    occurrence_count: int
