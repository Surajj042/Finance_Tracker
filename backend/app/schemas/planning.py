"""Planning & dashboard schemas: SavingsGoal, DashboardData."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import Field

from app.schemas.base import ApiModel
from app.schemas.investments import PortfolioHoldingOut
from app.schemas.ledger import AccountOut, CategoryOut, PresetOut, TransactionOut
from app.schemas.profile import ProfileOut
from app.utils.money import MAX_AMOUNT


class BudgetSaveIn(ApiModel):
    id: UUID | None = None
    category_id: UUID
    amount: int = Field(gt=0, le=MAX_AMOUNT)
    period: Literal["monthly", "weekly"] = "monthly"


class GoalSaveIn(ApiModel):
    id: UUID | None = None
    name: str = Field(min_length=1, max_length=100)
    target_amount: int = Field(gt=0, le=MAX_AMOUNT)
    current_amount: int = Field(default=0, ge=0, le=MAX_AMOUNT)
    deadline: str | None = None
    description: str | None = Field(default=None, max_length=500)
    category_id: UUID | None = None


class GoalContributeIn(ApiModel):
    add_amount: int = Field(gt=0, le=MAX_AMOUNT)


class GoalStatusIn(ApiModel):
    status: Literal["active", "paused", "archived", "completed"]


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
    layout_tablet: dict | None = None
    layout_mobile: dict | None = None
    holdings: list[PortfolioHoldingOut] = Field(default_factory=list)
    aggregates: dict
    presets: list[PresetOut] = Field(default_factory=list)
