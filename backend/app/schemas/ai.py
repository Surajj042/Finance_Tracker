"""AI-domain schemas: LLM structured outputs + API request/response payloads.

LLM-facing models (plain BaseModel) are validated Pydantic v2 contracts the
provider must satisfy — malformed JSON never crosses this boundary. API
payloads extend ApiModel for camelCase wire parity with the frontend.
Amounts on the wire stay integer minor units; LLM-facing amounts are floats
in major units exactly as printed on the receipt (the LLM transcribes, Python
converts — LLMs never do money math).
"""

from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.base import ApiModel
from app.utils.money import MAX_AMOUNT

# ---------- LLM structured-output contracts ----------

class LineItemRaw(BaseModel):
    """One receipt line, exactly as printed (major-unit price)."""

    name: str
    qty: float = 1
    price: float


class ReceiptExtraction(BaseModel):
    """Feature 1: what the vision model must return for a bill/invoice image.

    is_receipt=False is the model's escape hatch for blank/blurry/non-receipt
    images — the other fields may then be null instead of hallucinated."""

    is_receipt: bool = True
    merchant_name: str | None = None
    date: str | None = None  # YYYY-MM-DD if printed on the receipt, else null
    total_amount: float | None = None  # grand total as printed
    tax_amount: float | None = None
    currency: str = "NPR"
    suggested_category: str | None = None  # one name from the user's category list
    line_items: list[LineItemRaw] = Field(default_factory=list)
    confidence_score: float = Field(default=0.5, ge=0, le=1)


class LLMCategoryChoice(BaseModel):
    """Feature 2: pick exactly one of the user's category names (or none)."""

    category_name: str | None = None  # exact name from the provided list, or null
    confidence: float = Field(default=0.5, ge=0, le=1)
    reasoning: str = ""


class BatchCategoryChoiceItem(BaseModel):
    index: int
    category_name: str | None = None
    confidence: float = Field(default=0.5, ge=0, le=1)
    reasoning: str = ""


class BatchCategoryChoices(BaseModel):
    items: list[BatchCategoryChoiceItem] = Field(default_factory=list)


class AnomalyExplanationItem(BaseModel):
    """Feature 3: one alert rewrite, keyed to the flag order in the prompt."""

    index: int
    explanation: str = Field(min_length=1, max_length=400)


class AnomalyExplanations(BaseModel):
    items: list[AnomalyExplanationItem] = Field(default_factory=list)


class FinancialReport(BaseModel):
    """Feature 5: narrative sections. The LLM only interprets the exact
    metrics it is given — every number in the final report also appears in the
    deterministic metrics table."""

    title: str = Field(max_length=120)
    executive_summary: str = Field(min_length=1, max_length=1200)
    key_wins: list[str] = Field(default_factory=list, max_length=6)
    spending_drivers: list[str] = Field(default_factory=list, max_length=6)
    budget_adherence: str = Field(default="", max_length=800)
    recommendations: list[str] = Field(min_length=1, max_length=5)


class ChatIntent(BaseModel):
    """Feature 6 step 1: classify the question and extract structured filters.
    Dates: only explicit ISO dates; relative periods come via period_hint and
    are resolved to exact bounds in Python (LLMs never compute dates)."""

    query_type: str = Field(pattern="^(aggregate|semantic|mixed|smalltalk)$")
    aggregation: str = Field(default="none", pattern="^(sum|count|top|list|none)$")
    target: str = Field(default="expense", pattern="^(expense|income|transfer|any)$")
    category_name: str | None = None  # exact name from the user's list, or null
    merchant: str | None = None  # merchant substring, or null
    start_date: str | None = None  # YYYY-MM-DD, explicit dates only
    end_date: str | None = None
    period_hint: str | None = Field(
        default=None,
        pattern="^(this_month|last_month|last_30_days|last_90_days|this_year|last_year|all|none)$",
    )
    top_n: int | None = Field(default=None, ge=1, le=20)


class ChatMessageIn(ApiModel):
    session_id: UUID | None = None
    content: str = Field(min_length=1, max_length=2000)
    current_path: str | None = Field(default=None, max_length=200)


# ---------- Feature 2: categorization API ----------

class CategorizeRequest(ApiModel):
    merchant: str = Field(min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=1000)
    amount: int | None = Field(default=None, ge=0, le=MAX_AMOUNT)  # minor units
    type: str = Field(default="expense", pattern="^(income|expense)$")


class CategorizeResult(ApiModel):
    category_id: UUID | None = None
    category_name: str | None = None
    confidence: float
    reasoning: str
    source: str  # cache | history | ai | rules | none


class BulkCategorizeResult(ApiModel):
    updated: int
    skipped: int
    remaining: int  # still uncategorized after this run


class CorrectionRequest(ApiModel):
    merchant: str = Field(min_length=1, max_length=255)
    category_id: UUID


# ---------- Feature 1: scan-receipt API ----------

class LineItemOut(ApiModel):
    name: str
    qty: float = 1
    price: int  # minor units


class ScanReceiptResponse(ApiModel):
    """Draft transaction for user review — nothing is saved automatically."""

    merchant_name: str
    date: str  # YYYY-MM-DD (today if not printed)
    total_amount: int  # minor units
    tax_amount: int | None = None
    currency: str
    suggested_category_id: UUID | None = None
    suggested_category_name: str | None = None
    line_items: list[LineItemOut] = Field(default_factory=list)
    confidence: float
    reconciliation_warning: str | None = None


# ---------- Feature 3: anomalies API ----------

class AnomalyOut(ApiModel):
    id: UUID
    transaction_id: UUID
    category_id: UUID | None = None
    anomaly_type: str  # amount_outlier | category_spike | duplicate_charge
    severity: str  # low | medium | high
    amount: int  # minor units
    baseline_amount: int | None = None
    z_score: float | None = None
    explanation: str
    is_dismissed: bool
    created_at: datetime
    merchant: str | None = None
    date: datetime | None = None
    category_name: str | None = None


# ---------- Feature 5: reports API ----------

class ReportGenerateRequest(ApiModel):
    period_type: str = Field(pattern="^(monthly|quarterly|custom)$")
    start_date: str | None = None  # YYYY-MM-DD, custom only
    end_date: str | None = None


class ReportSummary(ApiModel):
    id: UUID
    title: str
    period_type: str
    period_start: date
    period_end: date
    created_at: datetime


# ---------- Optional Quick-Add LLM fallback ----------

class LLMQuickParse(BaseModel):
    """Strict JSON schema for optional LLM natural-language quick-add fallback."""

    type: str = Field(default="expense", pattern="^(income|expense)$")
    merchant: str | None = Field(default=None, max_length=255)
    amount_major: float | None = Field(default=None, gt=0)
    currency: str | None = Field(default=None, max_length=10)
    category_name: str | None = None
    account_name: str | None = None
    date: str | None = None  # YYYY-MM-DD
    confidence: float = Field(default=0.5, ge=0, le=1)
    reasoning: str = ""


class QuickParseRequest(ApiModel):
    text: str = Field(min_length=1, max_length=500)
    reference_date: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    default_currency: str = Field(default="NPR", max_length=10)


class QuickParseResult(ApiModel):
    type: str
    merchant: str | None = None
    amount_cents: int | None = None
    currency: str
    category_id: UUID | None = None
    category_name: str | None = None
    account_id: UUID | None = None
    account_name: str | None = None
    date: str | None = None
    confidence: float
    reasoning: str
    ai_available: bool
