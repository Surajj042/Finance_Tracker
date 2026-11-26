"""Planning & dashboard schemas: SavingsGoal, DashboardData."""

from datetime import datetime
from uuid import UUID

from app.schemas.base import ApiModel
from app.schemas.investments import PortfolioHoldingOut
from app.schemas.ledger import AccountOut, CategoryOut, PresetOut, TransactionOut
from app.schemas.profile import ProfileOut


class SavingsGoalOut(ApiModel):
    id: UUID
    user_id: UUID
    category_id: UUID | None = None
    name: str
    description: str | None = None
    target_amount: int
    current_amount: int
    deadline: datetime | None = None
    status: str
    created_at: datetime
    updated_at: datetime


class DashboardDataOut(ApiModel):
    accounts: list[AccountOut]
    categories: list[CategoryOut]
    transactions: list[TransactionOut]
    goals: list[SavingsGoalOut]
    profile: ProfileOut | None = None
    layout: dict | None = None
    layout_mobile: dict | None = None
    holdings: list[PortfolioHoldingOut] = []
    aggregates: dict
    presets: list[PresetOut] = []
