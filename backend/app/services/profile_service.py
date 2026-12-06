"""Profile service — parity port of profile-actions.ts DB operations and
welcome/actions.ts preference updates. GoTrue metadata updates stay in the
Next.js auth actions; this service owns the profiles table."""

from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import app_cache
from app.core.errors import NotFoundError
from app.models import (
    Account,
    Budget,
    Category,
    DashboardLayout,
    PlaidItem,
    Portfolio,
    PortfolioHolding,
    PortfolioSnapshot,
    PortfolioTransaction,
    Profile,
    RecurringTransaction,
    SavingsGoal,
    Transaction,
    Watchlist,
    WatchlistItem,
)
from app.utils.naive import utcnow


async def get_profile(session: AsyncSession, user_id: UUID) -> Profile | None:
    cached = app_cache.get(f"profile:{user_id}")
    if cached is not None:
        return cached
    row = (
        await session.execute(select(Profile).where(Profile.id == user_id))
    ).scalar_one_or_none()
    if row is not None:
        app_cache.set(f"profile:{user_id}", row, ttl_seconds=60)
    return row


async def update_profile(session: AsyncSession, user_id: UUID, data: dict) -> None:
    """PATCH /profile — mirrors updatePersonalInfo / updateProfile field subsets."""
    values: dict = {}
    field_map = {
        "full_name": "fullName",
        "email": "email",
        "currency": "currency",
        "phone": "phone",
        "country": "country",
        "timezone": "timezone",
        "bio": "bio",
        "avatar_url": "avatarUrl",
        "theme_preference": "themePreference",
    }
    for column, incoming in field_map.items():
        if data.get(incoming) is not None:
            values[column] = data[incoming]

    async with session.begin():
        if values:
            await session.execute(
                update(Profile).where(Profile.id == user_id).values(**values, updated_at=utcnow())
            )
    app_cache.invalidate(f"profile:{user_id}")
    app_cache.invalidate(f"ai_ctx:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")
    app_cache.invalidate_prefix(f"forecast:{user_id}")


async def update_preferences(session: AsyncSession, user_id: UUID, patch: dict) -> dict:
    """Merge-patch into profiles.preferences JSONB (parity with updatePreferences,
    updateAppearance, updateFinancialPreferences, markWelcomeTour, etc.)."""
    async with session.begin():
        profile = (
            await session.execute(select(Profile).where(Profile.id == user_id))
        ).scalar_one_or_none()
        if not profile:
            raise NotFoundError("Profile not found")

        preferences = dict(profile.preferences or {})
        for key, val in patch.items():
            if isinstance(val, dict) and isinstance(preferences.get(key), dict):
                merged = dict(preferences[key])
                merged.update(val)
                preferences[key] = merged
            else:
                preferences[key] = val

        values: dict = {"preferences": preferences, "updated_at": utcnow()}
        if patch.get("themePreference") is not None:
            values["theme_preference"] = patch["themePreference"]

        await session.execute(update(Profile).where(Profile.id == user_id).values(**values))
    app_cache.invalidate(f"profile:{user_id}")
    app_cache.invalidate(f"ai_ctx:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")
    app_cache.invalidate_prefix(f"forecast:{user_id}")
    return preferences


async def delete_all_user_data(session: AsyncSession, user_id: UUID) -> None:
    """Parity port of the DB cascade in deleteAccount (profile-actions.ts).
    The GoTrue admin deletion and sign-out stay in the Next.js auth action."""
    from sqlalchemy import delete as sa_delete

    from app.models.ious import Iou, IouPayment, Person

    async with session.begin():
        for model, column in (
            (IouPayment, "user_id"),
            (Iou, "user_id"),
            (Person, "user_id"),
            (PortfolioTransaction, "user_id"),
            (PortfolioHolding, "user_id"),
            (PortfolioSnapshot, "user_id"),
            (Portfolio, "user_id"),
            (WatchlistItem, "user_id"),
            (Watchlist, "user_id"),
            (Transaction, "user_id"),
            (Budget, "user_id"),
            (SavingsGoal, "user_id"),
            (RecurringTransaction, "user_id"),
            (Category, "user_id"),
            (Account, "user_id"),
            (PlaidItem, "user_id"),
            (DashboardLayout, "user_id"),
        ):
            await session.execute(sa_delete(model).where(getattr(model, column) == user_id))
        await session.execute(sa_delete(Profile).where(Profile.id == user_id))
    for prefix in ("dashboard", "profile", "ai_ctx", "accounts", "categories", "goals", "presets"):
        app_cache.invalidate(f"{prefix}:{user_id}")
    app_cache.invalidate_prefix(f"forecast:{user_id}")
