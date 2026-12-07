"""Account service — parity port of account-actions.ts."""

from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import app_cache
from app.core.errors import NotFoundError
from app.models import Account, Profile
from app.schemas.ledger import AccountSave
from app.utils.naive import utcnow


async def list_accounts(session: AsyncSession, user_id: UUID) -> list[Account]:
    cached = app_cache.get(f"accounts:{user_id}")
    if cached is not None:
        return cached
    rows = list(
        (
            await session.execute(
                select(Account)
                .where(Account.user_id == user_id)
                .order_by(Account.updated_at.desc())
            )
        )
        .scalars()
        .all()
    )
    app_cache.set(f"accounts:{user_id}", rows, ttl_seconds=1800)
    return rows


async def save_account(session: AsyncSession, user_id: UUID, data: AccountSave) -> Account:
    """Upsert — mirrors saveAccount (id present -> update)."""
    async with session.begin():
        if data.id:
            values = {
                "name": data.name,
                "type": data.type,
                "institution": data.institution,
                "balance": data.balance,
                "updated_at": utcnow(),
            }
            if data.currency is not None:
                values["currency"] = data.currency
            if "credit_limit" in data.model_fields_set:
                values["credit_limit"] = data.credit_limit
            result = await session.execute(
                update(Account)
                .where(Account.id == data.id, Account.user_id == user_id)
                .values(**values)
            )
            if result.rowcount == 0:
                raise NotFoundError("Account not found or access denied")
            account = (
                await session.execute(select(Account).where(Account.id == data.id))
            ).scalar_one()
        else:
            currency = data.currency
            if not currency:
                prof_cur = (
                    await session.execute(select(Profile.currency).where(Profile.id == user_id))
                ).scalar_one_or_none()
                currency = (prof_cur or "NPR").strip().upper()
            account = Account(
                user_id=user_id,
                name=data.name,
                type=data.type,
                balance=data.balance,
                currency=currency,
                institution=data.institution,
                credit_limit=data.credit_limit,
            )
            session.add(account)
    app_cache.invalidate(f"accounts:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")
    return account


async def _set_archived(session: AsyncSession, user_id: UUID, account_id: UUID, archived: bool) -> None:
    async with session.begin():
        result = await session.execute(
            update(Account)
            .where(Account.id == account_id, Account.user_id == user_id)
            .values(is_archived=archived, updated_at=utcnow())
        )
        if result.rowcount == 0:
            raise NotFoundError("Account not found or access denied")
    app_cache.invalidate(f"accounts:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")


async def archive_account(session: AsyncSession, user_id: UUID, account_id: UUID) -> None:
    await _set_archived(session, user_id, account_id, True)


async def unarchive_account(session: AsyncSession, user_id: UUID, account_id: UUID) -> None:
    await _set_archived(session, user_id, account_id, False)


async def delete_account(session: AsyncSession, user_id: UUID, account_id: UUID) -> None:
    from sqlalchemy import delete as sa_delete

    async with session.begin():
        existing = (
            await session.execute(
                select(Account).where(Account.id == account_id, Account.user_id == user_id)
            )
        ).scalar_one_or_none()
        if not existing:
            raise NotFoundError("Account not found or access denied")
        await session.execute(
            sa_delete(Account).where(Account.id == account_id, Account.user_id == user_id)
        )
    app_cache.invalidate(f"accounts:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")
