"""Core ledger service — parity port of transaction-actions.ts + import-actions.ts.

Every mutation: (1) validate ownership, (2) mutate inside one transaction,
(3) keep account balances consistent with the transaction rows.
"""

import json
from datetime import UTC
from uuid import UUID, uuid4

from sqlalchemy import delete as sa_delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import app_cache
from app.core.errors import NotFoundError, ValidationError
from app.models import Account, Category, Iou, IouPayment, RecurringTransaction, Transaction
from app.schemas.ledger import ImportRequest, RecurringSave, TransactionSave, TransferSave
from app.utils.dates import parse_date_input
from app.utils.naive import to_naive_utc, utcnow
from app.utils.recurring import calculate_next_recurring_date
from app.services.fx_service import load_fx_table
from app.services.iou_service import derive_iou_status


async def _get_owned_account(session: AsyncSession, user_id: UUID, account_id: UUID) -> Account:
    account = (
        await session.execute(
            select(Account).where(Account.id == account_id, Account.user_id == user_id)
        )
    ).scalar_one_or_none()
    if not account:
        raise NotFoundError("Target account not found or access denied")
    return account


async def _verify_category(
    session: AsyncSession, user_id: UUID, category_id: UUID
) -> "Category":
    """Verify ownership and RETURN the loaded category (callers assign it to
    the transaction relationship so response serialization never lazy-loads
    outside an async context — MissingGreenlet)."""
    category = (
        await session.execute(
            select(Category).where(Category.id == category_id, Category.user_id == user_id)
        )
    ).scalar_one_or_none()
    if not category:
        raise NotFoundError("Category not found or access denied")
    return category


async def _reverse_account_balance(
    session: AsyncSession, account_id: UUID, delta: int
) -> None:
    await session.execute(
        update(Account)
        .where(Account.id == account_id)
        .values(balance=Account.balance - delta, updated_at=utcnow())
    )


# ---------- Transactions ----------

async def save_transaction(
    session: AsyncSession, user_id: UUID, data: TransactionSave
) -> Transaction:
    """Parity port of saveTransaction: create/update with transfer-leg cleanup.

    The ownership pre-checks run INSIDE the transaction block — a SELECT
    autobegins a transaction, so any read before an explicit session.begin()
    would raise InvalidRequestError (nested begin)."""
    async with session.begin():
        account = await _get_owned_account(session, user_id, data.account_id)
        category = (
            await _verify_category(session, user_id, data.category_id)
            if data.category_id
            else None
        )

        signed = data.amount if data.type == "income" else -data.amount
        txn_date = to_naive_utc(parse_date_input(data.date))

        if data.id:
            existing = (
                await session.execute(
                    select(Transaction).where(
                        Transaction.id == data.id, Transaction.user_id == user_id
                    )
                )
            ).scalar_one_or_none()
            if not existing:
                raise NotFoundError("Transaction not found")

            # Converting away from a transfer: remove partner legs and reverse them.
            if existing.transfer_group_id and data.type != "transfer":
                other_legs = (
                    (
                        await session.execute(
                            select(Transaction).where(
                                Transaction.transfer_group_id == existing.transfer_group_id,
                                Transaction.user_id == user_id,
                                Transaction.id != existing.id,
                            )
                        )
                    )
                    .scalars()
                    .all()
                )
                for leg in other_legs:
                    await _reverse_account_balance(session, leg.account_id, leg.amount)
                    await session.delete(leg)

            if existing.account_id == account.id:
                # Same account: apply the delta.
                diff = signed - existing.amount
                await session.execute(
                    update(Account)
                    .where(Account.id == account.id)
                    .values(balance=Account.balance + diff, updated_at=utcnow())
                )
            else:
                # Account changed: reverse old, credit new.
                await _reverse_account_balance(session, existing.account_id, existing.amount)
                await session.execute(
                    update(Account)
                    .where(Account.id == account.id)
                    .values(balance=Account.balance + signed, updated_at=utcnow())
                )

            existing.account = account          # assign objects, not FKs — the
            existing.category = category        # response serializes relationships
            clean_merchant = data.merchant.strip() if data.merchant and data.merchant.strip() else None
            existing.amount = signed
            existing.type = data.type
            existing.merchant = clean_merchant
            existing.date = txn_date
            existing.notes = data.notes
            existing.transfer_group_id = (
                existing.transfer_group_id if data.type == "transfer" else None
            )
            existing.updated_at = utcnow()
            app_cache.invalidate(f"accounts:{user_id}")
            app_cache.invalidate(f"dashboard:{user_id}")
            app_cache.invalidate_prefix(f"forecast:{user_id}")
            return existing

        linked_recurring = None
        if data.recurring_id:
            linked_recurring = (
                await session.execute(
                    select(RecurringTransaction).where(
                        RecurringTransaction.id == data.recurring_id,
                        RecurringTransaction.user_id == user_id,
                    )
                )
            ).scalar_one_or_none()
            if not linked_recurring:
                raise NotFoundError("Recurring transaction not found")

        clean_merchant = data.merchant.strip() if data.merchant and data.merchant.strip() else None
        txn = Transaction(
            user_id=user_id,
            account_id=account.id,
            category_id=data.category_id,
            amount=signed,
            type=data.type,
            merchant=clean_merchant,
            date=txn_date,
            notes=data.notes,
            recurring_id=linked_recurring.id if linked_recurring else None,
            status="completed",
        )
        txn.account = account
        txn.category = category
        session.add(txn)
        if linked_recurring and linked_recurring.status == "active":
            base_dt = linked_recurring.next_date or txn_date
            anchor_dt = linked_recurring.start_date or base_dt
            advanced = calculate_next_recurring_date(
                base_dt.replace(tzinfo=UTC) if base_dt.tzinfo is None else base_dt,
                linked_recurring.frequency,
                anchor_dt.replace(tzinfo=UTC) if anchor_dt.tzinfo is None else anchor_dt,
            )
            linked_recurring.next_date = to_naive_utc(advanced)
            if linked_recurring.end_date and linked_recurring.next_date > linked_recurring.end_date:
                linked_recurring.status = "inactive"
            linked_recurring.updated_at = utcnow()
        await session.execute(
            update(Account)
            .where(Account.id == account.id)
            .values(balance=Account.balance + signed, updated_at=utcnow())
        )
        app_cache.invalidate(f"accounts:{user_id}")
        app_cache.invalidate(f"dashboard:{user_id}")
        app_cache.invalidate_prefix(f"forecast:{user_id}")
        return txn


async def _sync_ious_for_deleted_txns(
    session: AsyncSession, user_id: UUID, deleted_ids: list[UUID]
) -> None:
    """Keep IOU paid status and linked/forgiven pointers consistent when ledger rows are deleted."""
    if not deleted_ids:
        return
    affected_iou_ids = set(
        (
            await session.execute(
                select(IouPayment.iou_id).where(
                    IouPayment.user_id == user_id,
                    IouPayment.transaction_id.in_(deleted_ids),
                )
            )
        )
        .scalars()
        .all()
    )
    if affected_iou_ids:
        await session.execute(
            sa_delete(IouPayment).where(
                IouPayment.user_id == user_id,
                IouPayment.transaction_id.in_(deleted_ids),
            )
        )
        paid_rows = (
            await session.execute(
                select(
                    IouPayment.iou_id,
                    func.coalesce(func.sum(IouPayment.amount_minor), 0),
                )
                .where(IouPayment.iou_id.in_(affected_iou_ids))
                .group_by(IouPayment.iou_id)
            )
        ).all()
        paid_map = {r[0]: int(r[1] or 0) for r in paid_rows}
        ious = (
            (await session.execute(select(Iou).where(Iou.id.in_(affected_iou_ids))))
            .scalars()
            .all()
        )
        for iou in ious:
            iou.status = derive_iou_status(
                iou.principal_minor, paid_map.get(iou.id, 0), iou.status
            )
            iou.updated_at = utcnow()

    await session.execute(
        update(Iou)
        .where(Iou.user_id == user_id, Iou.linked_transaction_id.in_(deleted_ids))
        .values(linked_transaction_id=None, updated_at=utcnow())
    )
    await session.execute(
        update(Iou)
        .where(Iou.user_id == user_id, Iou.forgiven_transaction_id.in_(deleted_ids))
        .values(forgiven_transaction_id=None, forgiven_as_expense=False, updated_at=utcnow())
    )


async def delete_transaction(session: AsyncSession, user_id: UUID, txn_id: UUID) -> None:
    """Parity port of deleteTransaction: removes transfer pairs and syncs IOUs atomically."""
    async with session.begin():
        existing = (
            await session.execute(
                select(Transaction).where(
                    Transaction.id == txn_id, Transaction.user_id == user_id
                )
            )
        ).scalar_one_or_none()
        if not existing:
            raise NotFoundError("Transaction not found")

        if existing.transfer_group_id:
            legs = (
                (
                    await session.execute(
                        select(Transaction).where(
                            Transaction.transfer_group_id == existing.transfer_group_id,
                            Transaction.user_id == user_id,
                        )
                    )
                )
                .scalars()
                .all()
            )
            deleted_ids = [leg.id for leg in legs]
            await _sync_ious_for_deleted_txns(session, user_id, deleted_ids)
            for leg in legs:
                await _reverse_account_balance(session, leg.account_id, leg.amount)
                await session.delete(leg)
        else:
            await _sync_ious_for_deleted_txns(session, user_id, [existing.id])
            await _reverse_account_balance(session, existing.account_id, existing.amount)
            await session.delete(existing)

    app_cache.invalidate(f"accounts:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")
    app_cache.invalidate_prefix(f"forecast:{user_id}")


async def create_transfer(
    session: AsyncSession, user_id: UUID, data: TransferSave
) -> None:
    """Parity port of createTransfer: paired legs under one transferGroupId."""
    if data.source_account_id == data.destination_account_id:
        raise ValidationError("Source and destination accounts must be different")

    async with session.begin():
        source = await _get_owned_account(session, user_id, data.source_account_id)
        destination = await _get_owned_account(session, user_id, data.destination_account_id)
        category = (
            await _verify_category(session, user_id, data.category_id)
            if data.category_id
            else None
        )

        txn_date = to_naive_utc(parse_date_input(data.date))
        group_id = data.transfer_group_id or uuid4()

        # Reverse any existing legs when updating an existing transfer/transaction.
        if data.transfer_group_id or data.id:
            existing = (
                await session.execute(
                    select(Transaction).where(
                        (
                            Transaction.transfer_group_id == data.transfer_group_id
                            if data.transfer_group_id
                            else Transaction.id == data.id
                        ),
                        Transaction.user_id == user_id,
                    )
                )
            ).scalar_one_or_none()

            if existing:
                old_group = existing.transfer_group_id or data.transfer_group_id
                if old_group:
                    old_legs = (
                        (
                            await session.execute(
                                select(Transaction).where(
                                    Transaction.transfer_group_id == old_group,
                                    Transaction.user_id == user_id,
                                )
                            )
                        )
                        .scalars()
                        .all()
                    )
                    for leg in old_legs:
                        await _reverse_account_balance(session, leg.account_id, leg.amount)
                        await session.delete(leg)
                else:
                    await _reverse_account_balance(
                        session, existing.account_id, existing.amount
                    )
                    await session.delete(existing)

        # Re-read balances after any reversal (mirrors the TS "current source/dest" fetch).
        fresh_source = await _get_owned_account(session, user_id, data.source_account_id)
        fresh_destination = await _get_owned_account(session, user_id, data.destination_account_id)

        source_txn = Transaction(
            user_id=user_id,
            account_id=fresh_source.id,
            category_id=data.category_id,
            amount=-data.amount,
            type="transfer",
            merchant=f"Transfer to {destination.name}",
            date=txn_date,
            notes=data.notes,
            status="completed",
            transfer_group_id=group_id,
        )
        source_txn.category = category
        session.add(source_txn)
        await session.execute(
            update(Account)
            .where(Account.id == fresh_source.id)
            .values(balance=Account.balance - data.amount, updated_at=utcnow())
        )

        src_cur = (getattr(fresh_source, "currency", None) or "NPR").strip().upper()
        dst_cur = (getattr(fresh_destination, "currency", None) or "NPR").strip().upper()
        if src_cur != dst_cur:
            fx_table = await load_fx_table(session)
            converted = fx_table.convert_minor(
                data.amount, src_cur, dst_cur, on_date=txn_date.date()
            )
            if converted is None:
                raise ValidationError(f"Missing FX rate for {src_cur} -> {dst_cur}")
            dest_amount = converted
        else:
            dest_amount = data.amount

        dest_txn = Transaction(
            user_id=user_id,
            account_id=fresh_destination.id,
            category_id=data.category_id,
            amount=dest_amount,
            type="transfer",
            merchant=f"Transfer from {source.name}",
            date=txn_date,
            notes=data.notes,
            status="completed",
            transfer_group_id=group_id,
        )
        dest_txn.category = category
        session.add(dest_txn)
        await session.execute(
            update(Account)
            .where(Account.id == fresh_destination.id)
            .values(balance=Account.balance + dest_amount, updated_at=utcnow())
        )

    app_cache.invalidate(f"accounts:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")
    app_cache.invalidate_prefix(f"forecast:{user_id}")


async def list_transactions(
    session: AsyncSession,
    user_id: UUID,
    limit: int = 100,
    account_id: UUID | None = None,
    tx_type: str | None = None,
    search: str | None = None,
) -> list[Transaction]:
    stmt = (
        select(Transaction)
        .where(Transaction.user_id == user_id)
        .order_by(Transaction.date.desc(), Transaction.created_at.desc(), Transaction.id.desc())
        .limit(limit)
    )
    if account_id:
        stmt = stmt.where(Transaction.account_id == account_id)
    if tx_type:
        stmt = stmt.where(Transaction.type == tx_type)
    if search:
        stmt = stmt.where(Transaction.merchant.ilike(f"%{search}%"))
    return list((await session.execute(stmt)).scalars().all())


async def import_transactions(
    session: AsyncSession, user_id: UUID, payload: ImportRequest
) -> dict:
    """Parity port of importTransactions: verify ownership, sanitize, atomic import.

    Ownership reads run INSIDE the transaction block — SELECTs autobegin, so
    an explicit session.begin() after them would raise InvalidRequestError."""
    async with session.begin():
        accounts = (
            (
                await session.execute(
                    select(Account.id).where(Account.user_id == user_id)
                )
            )
            .scalars()
            .all()
        )
        account_ids = set(accounts)
        category_ids = set(
            (
                await session.execute(select(Category.id).where(Category.user_id == user_id))
            )
            .scalars()
            .all()
        )

        valid_rows: list[Transaction] = []
        deltas: dict[UUID, int] = {}

        for record in payload.records:
            if record.account_id not in account_ids:
                continue  # skip unauthorized accounts
            signed = record.amount if record.type == "income" else -record.amount
            try:
                parsed_date = parse_date_input(record.date)
            except ValueError:
                continue  # skip invalid dates

            valid_rows.append(
                Transaction(
                    user_id=user_id,
                    account_id=record.account_id,
                    category_id=(
                        record.category_id if record.category_id in category_ids else None
                    ),
                    amount=signed,
                    type=record.type,
                    merchant=(record.merchant or "").strip()
                    or ("Imported Income" if record.type == "income" else "Imported Expense"),
                    date=to_naive_utc(parsed_date),
                    notes=record.notes or "",
                    status="completed",
                )
            )
            deltas[record.account_id] = deltas.get(record.account_id, 0) + signed

        if not valid_rows:
            # Exiting the block commits an empty transaction — harmless.
            return {"success": False, "count": 0, "error": "No valid transaction rows found in file"}

        session.add_all(valid_rows)
        for account_id, delta in deltas.items():
            await session.execute(
                update(Account)
                .where(Account.id == account_id, Account.user_id == user_id)
                .values(balance=Account.balance + delta, updated_at=utcnow())
            )

    app_cache.invalidate(f"accounts:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")
    app_cache.invalidate_prefix(f"forecast:{user_id}")
    return {"success": True, "count": len(valid_rows), "error": None}


# ---------- Recurring schedules ----------

async def save_recurring(
    session: AsyncSession, user_id: UUID, data: RecurringSave
) -> dict:
    """Parity port of saveRecurringTransaction.

    Ownership pre-checks run INSIDE the transaction block (see save_transaction
    — reads autobegin, so reads before an explicit begin() would raise)."""
    async with session.begin():
        # Ownership check (raises when the account is not owned by this user).
        await _get_owned_account(session, user_id, data.account_id)
        if data.category_id:
            await _verify_category(session, user_id, data.category_id)

        signed = data.amount if data.type == "income" else -data.amount

        if data.id:
            await session.execute(
                update(RecurringTransaction)
                .where(RecurringTransaction.id == data.id, RecurringTransaction.user_id == user_id)
                .values(
                    account_id=data.account_id,
                    category_id=data.category_id,
                    amount=signed,
                    type=data.type,
                    merchant=data.merchant,
                    frequency=data.frequency,
                    start_date=to_naive_utc(parse_date_input(data.start_date)),
                    end_date=(
                        to_naive_utc(parse_date_input(data.end_date)) if data.end_date else None
                    ),
                    next_date=to_naive_utc(parse_date_input(data.next_date)),
                    notes=data.notes,
                    status=data.status,
                    updated_at=utcnow(),
                )
            )
        else:
            session.add(
                RecurringTransaction(
                    user_id=user_id,
                    account_id=data.account_id,
                    category_id=data.category_id,
                    amount=signed,
                    type=data.type,
                    merchant=data.merchant,
                    frequency=data.frequency,
                    start_date=to_naive_utc(parse_date_input(data.start_date)),
                    end_date=(
                        to_naive_utc(parse_date_input(data.end_date)) if data.end_date else None
                    ),
                    next_date=to_naive_utc(parse_date_input(data.next_date)),
                    notes=data.notes or "",
                    status=data.status or "active",
                )
            )
    return {"success": True, "error": None}


async def delete_recurring(session: AsyncSession, user_id: UUID, recurring_id: UUID) -> dict:
    from sqlalchemy import delete as sa_delete

    async with session.begin():
        result = await session.execute(
            sa_delete(RecurringTransaction).where(
                RecurringTransaction.id == recurring_id,
                RecurringTransaction.user_id == user_id,
            )
        )
    if result.rowcount == 0:
        raise NotFoundError("Recurring transaction not found")
    return {"success": True, "error": None}


async def list_recurring(session: AsyncSession, user_id: UUID) -> list[RecurringTransaction]:
    return list(
        (
            await session.execute(
                select(RecurringTransaction)
                .where(RecurringTransaction.user_id == user_id)
                .order_by(RecurringTransaction.next_date.desc())
            )
        )
        .scalars()
        .all()
    )


def dumps(value) -> str:  # small helper reused by exporters
    return json.dumps(value, default=str)
