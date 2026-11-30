"""Investment-domain schemas: portfolios, holdings, transactions, watchlists."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import Field, field_validator

from app.schemas.base import ApiModel
from app.utils.money import MAX_AMOUNT


class PortfolioSaveIn(ApiModel):
    id: UUID | None = None
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    is_default: bool = False


class StockTransactionIn(ApiModel):
    portfolio_id: UUID
    symbol: str = Field(min_length=1, max_length=32)
    type: Literal["buy", "sell", "add"] = "buy"
    quantity: int = Field(gt=0, le=1_000_000_000)
    price: int = Field(gt=0, le=MAX_AMOUNT)
    fees: int | None = Field(default=None, ge=0, le=MAX_AMOUNT)
    account_id: UUID | None = None
    broker: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=1000)

    @field_validator("symbol", mode="before")
    @classmethod
    def _clean_symbol(cls, v):
        return v.strip() if isinstance(v, str) else v

    @field_validator("type", mode="before")
    @classmethod
    def _lower_type(cls, v):
        return v.strip().lower() if isinstance(v, str) else v


class WatchlistCreateIn(ApiModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=500)


class WatchlistItemAddIn(ApiModel):
    symbol: str = Field(min_length=1, max_length=32)

    @field_validator("symbol", mode="before")
    @classmethod
    def _clean_item_symbol(cls, v):
        return v.strip() if isinstance(v, str) else v


class PortfolioOut(ApiModel):
    id: UUID
    user_id: UUID
    name: str
    description: str | None = None
    is_default: bool
    created_at: datetime
    updated_at: datetime


class PortfolioHoldingOut(ApiModel):
    id: UUID
    portfolio_id: UUID
    user_id: UUID
    symbol: str
    company_name: str
    sector: str | None = None
    quantity: int
    avg_buy_price: int  # paisa
    total_invested: int  # paisa
    broker: str | None = None
    notes: str | None = None
    created_at: datetime
    updated_at: datetime


class PortfoliosPayloadOut(ApiModel):
    portfolios: list[PortfolioOut]
    holdings: list[PortfolioHoldingOut]


class PortfolioSaveResult(ApiModel):
    success: bool
    portfolio: PortfolioOut | None = None


class WatchlistItemOut(ApiModel):
    id: UUID
    watchlist_id: UUID
    user_id: UUID
    symbol: str
    company_name: str | None = None
    sector: str | None = None
    target_buy_price: int | None = None
    target_sell_price: int | None = None
    added_at: datetime


class WatchlistOut(ApiModel):
    id: UUID
    user_id: UUID
    name: str
    description: str | None = None
    created_at: datetime
    updated_at: datetime


class WatchlistsPayloadOut(ApiModel):
    watchlists: list[WatchlistOut]
    items: list[WatchlistItemOut]


class WatchlistSaveResult(ApiModel):
    success: bool
    watchlist: WatchlistOut | None = None
