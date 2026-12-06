"""Category service — parity port of category-actions.ts + default-categories.ts."""

from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import app_cache
from app.core.errors import NotFoundError, ValidationError
from app.models import Category, Profile
from app.schemas.ledger import CategorySave
from app.utils.naive import utcnow

REQUIRED_CATEGORY_TYPES: tuple[str, ...] = ("income", "expense", "transfer")

DEFAULT_CATEGORIES: list[dict] = [
    {"name": "Salary & Wages", "type": "income", "icon": "Briefcase", "color": "#10B981"},
    {"name": "Investments & Dividends", "type": "income", "icon": "TrendingUp", "color": "#8B5CF6"},
    {"name": "Freelance & Extra", "type": "income", "icon": "DollarSign", "color": "#06B6D4"},
    {"name": "Other Income", "type": "income", "icon": "Wallet", "color": "#14B8A6"},
    {"name": "Housing & Rent", "type": "expense", "icon": "Home", "color": "#2563FF"},
    {"name": "Groceries & Food", "type": "expense", "icon": "Coffee", "color": "#38BDF8"},
    {"name": "Dining & Drinks", "type": "expense", "icon": "Utensils", "color": "#F59E0B"},
    {"name": "Transportation", "type": "expense", "icon": "Car", "color": "#818CF8"},
    {"name": "Utilities & Bills", "type": "expense", "icon": "Zap", "color": "#34D399"},
    {"name": "Shopping", "type": "expense", "icon": "ShoppingBag", "color": "#F472B6"},
    {"name": "Entertainment", "type": "expense", "icon": "Film", "color": "#A855F7"},
    {"name": "Health & Wellness", "type": "expense", "icon": "HeartPulse", "color": "#EC4899"},
    {"name": "Transfer", "type": "transfer", "icon": "ArrowRightLeft", "color": "#64748B"},
]


def has_all_required_types(categories: list[Category]) -> bool:
    present = {c.type for c in categories}
    return all(t in present for t in REQUIRED_CATEGORY_TYPES)


def _missing_default_categories(present_types: set[str]) -> list[dict]:
    """Return default categories for any required type not yet present."""
    return [c for c in DEFAULT_CATEGORIES if c["type"] not in present_types]


async def list_categories(session: AsyncSession, user_id: UUID) -> list[Category]:
    cached = app_cache.get(f"categories:{user_id}")
    if cached is not None:
        return cached
    rows = list(
        (
            await session.execute(
                select(Category).where(Category.user_id == user_id).order_by(Category.created_at)
            )
        )
        .scalars()
        .all()
    )
    app_cache.set(f"categories:{user_id}", rows, ttl_seconds=3600)
    return rows


async def _count_categories_by_type(
    session: AsyncSession, user_id: UUID, cat_type: str
) -> int:
    count = (
        await session.execute(
            select(func.count(Category.id)).where(
                Category.user_id == user_id, Category.type == cat_type
            )
        )
    ).scalar_one()
    return int(count or 0)


async def save_category(session: AsyncSession, user_id: UUID, data: CategorySave) -> Category:
    """Upsert — mirrors saveCategory (id present -> update)."""
    async with session.begin():
        if data.id:
            category = (
                await session.execute(
                    select(Category).where(Category.id == data.id, Category.user_id == user_id)
                )
            ).scalar_one_or_none()
            if not category:
                raise NotFoundError("Category not found or access denied")
            if category.type != data.type and (
                await _count_categories_by_type(session, user_id, category.type) <= 1
            ):
                raise ValidationError(f"At least one {category.type} category is required.")
            category.name = data.name
            category.type = data.type
            category.icon = data.icon
            category.color = data.color
        else:
            category = Category(
                user_id=user_id, name=data.name, type=data.type, icon=data.icon, color=data.color
            )
            session.add(category)
    app_cache.invalidate(f"categories:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")
    return category


async def delete_category(session: AsyncSession, user_id: UUID, category_id: UUID) -> None:
    from sqlalchemy import delete as sa_delete

    async with session.begin():
        category = (
            await session.execute(
                select(Category).where(Category.id == category_id, Category.user_id == user_id)
            )
        ).scalar_one_or_none()
        if not category:
            raise NotFoundError("Category not found or access denied")
        if await _count_categories_by_type(session, user_id, category.type) <= 1:
            raise ValidationError(f"At least one {category.type} category is required.")
        await session.execute(
            sa_delete(Category).where(Category.id == category_id, Category.user_id == user_id)
        )
    app_cache.invalidate(f"categories:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")


async def ensure_default_categories(
    session: AsyncSession,
    user_id: UUID,
    email: str | None = None,
    metadata: dict | None = None,
) -> list[Category]:
    """Ensure profile exists and user has default categories for every required type."""
    metadata = metadata or {}
    full_name = metadata.get("full_name") or metadata.get("name")
    avatar_url = metadata.get("avatar_url") or metadata.get("picture")
    added = False

    async with session.begin():
        profile = (
            await session.execute(select(Profile).where(Profile.id == user_id))
        ).scalar_one_or_none()

        if not profile and email:
            session.add(
                Profile(id=user_id, email=email, full_name=full_name, avatar_url=avatar_url)
            )
        elif profile and (full_name or avatar_url):
            updates: dict = {}
            if not profile.full_name and full_name:
                updates["full_name"] = full_name
            if not profile.avatar_url and avatar_url:
                updates["avatar_url"] = avatar_url
            if updates:
                updates["updated_at"] = utcnow()
                await session.execute(
                    update(Profile).where(Profile.id == user_id).values(**updates)
                )

        existing = (
            (
                await session.execute(
                    select(Category).where(Category.user_id == user_id)
                )
            )
            .scalars()
            .all()
        )
        missing = _missing_default_categories({c.type for c in existing})
        if not missing:
            return list(existing)

        session.add_all(
            [
                Category(
                    user_id=user_id,
                    name=cat["name"],
                    type=cat["type"],
                    icon=cat["icon"],
                    color=cat["color"],
                )
                for cat in missing
            ]
        )
        added = True

    if added:
        app_cache.invalidate(f"categories:{user_id}")
        app_cache.invalidate(f"profile:{user_id}")
        app_cache.invalidate(f"dashboard:{user_id}")
    return await list_categories(session, user_id)


async def seed_categories(
    session: AsyncSession,
    user_id: UUID,
    categories_to_seed: list[dict],
) -> list[Category]:
    """Parity port of seedCategoriesForUser (onboarding subset seeding)."""
    if not categories_to_seed:
        return await ensure_default_categories(session, user_id)

    async with session.begin():
        existing = (
            (
                await session.execute(
                    select(Category).where(Category.user_id == user_id)
                )
            )
            .scalars()
            .all()
        )
        if not existing:
            seeded_types = {c["type"] for c in categories_to_seed}
            rows = [
                Category(
                    user_id=user_id,
                    name=c["name"],
                    type=c["type"],
                    icon=c.get("icon") or "Tag",
                    color=c.get("color") or "#2563FF",
                )
                for c in categories_to_seed
            ]
            for c in _missing_default_categories(seeded_types):
                rows.append(
                    Category(
                        user_id=user_id,
                        name=c["name"],
                        type=c["type"],
                        icon=c["icon"],
                        color=c["color"],
                    )
                )
            session.add_all(rows)

    app_cache.invalidate(f"categories:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")
    return await list_categories(session, user_id)
