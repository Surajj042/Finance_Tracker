"""Investment-domain schemas: portfolios, holdings, transactions, watchlists."""

from datetime import datetime
from uuid import UUID

from app.schemas.base import ApiModel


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
