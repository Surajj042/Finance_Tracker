"""ORM models — import all so Alembic/Base.metadata sees every table."""

from app.models.ai import (
    AiAnomaly,
    AiCategoryCorrection,
    AiChatMessage,
    AiChatSession,
    AiProviderConfig,
    AiReport,
    AiUsageLog,
    AiUserSettings,
    TransactionEmbedding,
)
from app.models.investments import (
    Portfolio,
    PortfolioHolding,
    PortfolioSnapshot,
    PortfolioTransaction,
    Watchlist,
    WatchlistItem,
)
from app.models.ious import Iou, IouPayment, Person
from app.models.ledger import Account, Category, FxRate, Preset, Transaction
from app.models.planning import (
    Budget,
    DashboardLayout,
    RecurringExecution,
    RecurringTransaction,
    SavingsGoal,
)
from app.models.profile import PlaidItem, Profile

__all__ = [
    "Account",
    "AiAnomaly",
    "AiCategoryCorrection",
    "AiChatMessage",
    "AiChatSession",
    "AiProviderConfig",
    "AiReport",
    "AiUsageLog",
    "AiUserSettings",
    "Budget",
    "Category",
    "DashboardLayout",
    "FxRate",
    "Iou",
    "IouPayment",
    "Person",
    "PlaidItem",
    "Portfolio",
    "PortfolioHolding",
    "PortfolioSnapshot",
    "PortfolioTransaction",
    "Preset",
    "Profile",
    "RecurringExecution",
    "RecurringTransaction",
    "SavingsGoal",
    "Transaction",
    "TransactionEmbedding",
    "Watchlist",
    "WatchlistItem",
]
