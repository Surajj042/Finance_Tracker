"""Peer-to-peer IOU & Lending service: people, IOUs, partial repayments,
overpayment guards, forgiveness (with optional expense conversion), and
split-bill conversion.

Cash movements record Transactions with type in:
  - 'iou_lend' (cash out of account when lending)
  - 'iou_borrow' (cash into account when borrowing)
  - 'iou_repayment' (+cash when repaid on lent, -cash when repaying borrowed)
so account balances reflect cash accurately while spending/income analytics
strictly exclude all 'iou_*' transaction types.
"""

from datetime import date, timedelta
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import app_cache
from app.core.errors import NotFoundError, ValidationError
from app.models.ious import Iou, IouPayment, Person
from app.models.ledger import Account, Category, Transaction
from app.schemas.ious import (
    IouCreate,
    IouForgiveRequest,
    IouOut,
    IouPaymentCreate,
    IouPaymentOut,
    IouSplitConvertRequest,
    IouUpdate,
    PersonCreate,
    PersonOut,
    PersonUpdate,
)
from app.utils.dates import parse_date_input, to_local_date
from app.utils.naive import to_naive_utc, utcnow
from app.services.fx_service import load_fx_table

_AVATAR_PALETTE = (
    "#5B8CFF",
    "#38BDF8",
    "#818CF8",
    "#34D399",
    "#F59E0B",
    "#F472B6",
)


def pick_avatar_color(name: str) -> str:
    clean = name.strip()
    if not clean:
        return _AVATAR_PALETTE[0]
    h = 0
    for ch in clean:
        h = (h * 31 + ord(ch)) & 0xFFFFFFFF
    return _AVATAR_PALETTE[h % len(_AVATAR_PALETTE)]


def compute_outstanding(principal_minor: int, paid_minor: int) -> int:
    return max(0, int(principal_minor) - max(0, int(paid_minor)))


def derive_iou_status(
    principal_minor: int, paid_minor: int, current_status: str = "open"
) -> str:
    if current_status == "forgiven":
        return "forgiven"
    outstanding = compute_outstanding(principal_minor, paid_minor)
    if outstanding == 0:
        return "settled"
    if paid_minor > 0:
        return "partial"
    return "open"


def validate_repayment(
    principal_minor: int,
    paid_minor: int,
    current_status: str,
    payment_minor: int,
) -> tuple[int, str]:
    """Validate partial/full repayment and return (new_paid, new_status)."""
    if current_status in ("settled", "forgiven"):
        raise ValidationError("Cannot record payment on a settled or forgiven IOU")
    if payment_minor <= 0:
        raise ValidationError("Payment amount must be greater than zero")
    outstanding = compute_outstanding(principal_minor, paid_minor)
    if payment_minor > outstanding:
        raise ValidationError("Payment exceeds remaining outstanding balance")
    new_paid = paid_minor + payment_minor
    new_status = derive_iou_status(principal_minor, new_paid, current_status)
    return new_paid, new_status


def _invalidate_user_caches(user_id: UUID) -> None:
    app_cache.invalidate(f"accounts:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")
    app_cache.invalidate_prefix(f"forecast:{user_id}")


def split_offsets_subquery(user_id: UUID):
    """Aggregate friend split shares (`source_split_id IS NOT NULL`) per parent transaction."""
    return (
        select(
            Iou.linked_transaction_id.label("tx_id"),
            func.sum(Iou.principal_minor).label("split_minor"),
        )
        .where(
            Iou.user_id == user_id,
            Iou.source_split_id.isnot(None),
            Iou.linked_transaction_id.isnot(None),
        )
        .group_by(Iou.linked_transaction_id)
        .subquery()
    )


async def get_split_offsets_by_tx(session: AsyncSession, user_id: UUID) -> dict[UUID, int]:
    """Return `{parent_transaction_id: friend_split_total_minor}` in the parent tx currency."""
    rows = (
        await session.execute(
            select(
                Iou.linked_transaction_id,
                Iou.principal_minor,
                Iou.currency,
                Account.currency,
                Transaction.date,
            )
            .join(Transaction, Transaction.id == Iou.linked_transaction_id)
            .join(Account, Account.id == Transaction.account_id)
            .where(
                Iou.user_id == user_id,
                Iou.source_split_id.isnot(None),
                Iou.linked_transaction_id.isnot(None),
            )
        )
    ).all()
    if not rows:
        return {}
    needs_fx = any((r[2] or "NPR").upper() != (r[3] or "NPR").upper() for r in rows)
    fx_table = await load_fx_table(session) if needs_fx else None
    out: dict[UUID, int] = {}
    for tx_id, minor, iou_cur, acc_cur, tx_dt in rows:
        if not tx_id:
            continue
        val = int(minor or 0)
        ic = (iou_cur or "NPR").strip().upper()
        ac = (acc_cur or "NPR").strip().upper()
        if fx_table is not None and ic != ac:
            conv = fx_table.convert_minor(val, ic, ac, on_date=tx_dt.date() if tx_dt else None)
            if conv is None:
                continue
            val = conv
        out[tx_id] = out.get(tx_id, 0) + val
    return out


async def _get_owned_account(
    session: AsyncSession, user_id: UUID, account_id: UUID
) -> Account:
    account = (
        await session.execute(
            select(Account).where(Account.id == account_id, Account.user_id == user_id)
        )
    ).scalar_one_or_none()
    if not account:
        raise NotFoundError("Account not found or access denied")
    return account


async def _get_owned_person(
    session: AsyncSession, user_id: UUID, person_id: UUID
) -> Person:
    person = (
        await session.execute(
            select(Person).where(Person.id == person_id, Person.user_id == user_id)
        )
    ).scalar_one_or_none()
    if not person:
        raise NotFoundError("Person not found")
    return person


async def _get_owned_iou(
    session: AsyncSession, user_id: UUID, iou_id: UUID
) -> Iou:
    # Lock only `ious` (nullable joined relations cannot appear in FOR UPDATE).
    iou = (
        await session.execute(
            select(Iou)
            .where(Iou.id == iou_id, Iou.user_id == user_id)
            .with_for_update(of=Iou)
        )
    ).scalar_one_or_none()
    if not iou:
        raise NotFoundError("IOU record not found")
    return iou


def _serialize_iou(iou: Iou) -> dict:
    paid = sum(int(p.amount_minor) for p in (iou.payments or []))
    outstanding = compute_outstanding(iou.principal_minor, paid)
    derived_status = derive_iou_status(iou.principal_minor, paid, iou.status)
    return {
        "id": iou.id,
        "user_id": iou.user_id,
        "person_id": iou.person_id,
        "direction": iou.direction,
        "principal_minor": iou.principal_minor,
        "paid_minor": paid,
        "outstanding_minor": outstanding,
        "currency": iou.currency,
        "date": iou.date,
        "due_date": iou.due_date,
        "note": iou.note,
        "status": derived_status,
        "linked_account_id": iou.linked_account_id,
        "linked_transaction_id": iou.linked_transaction_id,
        "forgiven_as_expense": bool(iou.forgiven_as_expense),
        "forgiven_transaction_id": iou.forgiven_transaction_id,
        "snoozed_until": iou.snoozed_until,
        "source_split_id": iou.source_split_id,
        "created_at": iou.created_at,
        "updated_at": iou.updated_at,
        "person": PersonOut.model_validate(iou.person),
        "payments": [IouPaymentOut.model_validate(p) for p in (iou.payments or [])],
    }


async def list_overview(session: AsyncSession, user_id: UUID) -> dict:
    people = list(
        (
            await session.execute(
                select(Person)
                .where(Person.user_id == user_id)
                .order_by(func.lower(Person.name).asc())
            )
        )
        .scalars()
        .all()
    )
    ious = list(
        (
            await session.execute(
                select(Iou)
                .where(Iou.user_id == user_id)
                .order_by(Iou.date.desc(), Iou.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return {
        "people": [PersonOut.model_validate(p) for p in people],
        "ious": [IouOut.model_validate(_serialize_iou(i)) for i in ious],
    }


async def create_person(
    session: AsyncSession, user_id: UUID, data: PersonCreate
) -> PersonOut:
    name = data.name.strip()
    if not name:
        raise ValidationError("Name is required")
    async with session.begin():
        person = Person(
            user_id=user_id,
            name=name,
            contact=data.contact.strip() if data.contact else None,
            avatar_color=data.avatar_color or pick_avatar_color(name),
        )
        session.add(person)
        await session.flush()
    return PersonOut.model_validate(person)


async def update_person(
    session: AsyncSession, user_id: UUID, person_id: UUID, data: PersonUpdate
) -> PersonOut:
    async with session.begin():
        person = await _get_owned_person(session, user_id, person_id)
        if data.name is not None:
            clean = data.name.strip()
            if not clean:
                raise ValidationError("Name cannot be empty")
            person.name = clean
        if data.contact is not None:
            person.contact = data.contact.strip() or None
        if data.avatar_color is not None:
            person.avatar_color = data.avatar_color
        person.updated_at = utcnow()
    return PersonOut.model_validate(person)


async def _find_or_create_person(
    session: AsyncSession,
    user_id: UUID,
    person_id: UUID | None,
    person_name: str | None,
    contact: str | None = None,
    avatar_color: str | None = None,
) -> Person:
    if person_id:
        return await _get_owned_person(session, user_id, person_id)
    if not person_name or not person_name.strip():
        raise ValidationError("Either person_id or person_name is required")
    clean = person_name.strip()
    existing = (
        await session.execute(
            select(Person).where(
                Person.user_id == user_id,
                func.lower(Person.name) == clean.lower(),
            )
        )
    ).scalar_one_or_none()
    if existing:
        if contact and not existing.contact:
            existing.contact = contact.strip()
        return existing
    person = Person(
        user_id=user_id,
        name=clean,
        contact=contact.strip() if contact else None,
        avatar_color=avatar_color or pick_avatar_color(clean),
    )
    session.add(person)
    await session.flush()
    return person


def _parse_optional_local_date(value: str | None) -> date | None:
    if not value or not value.strip():
        return None
    return to_local_date(value)


async def create_iou(
    session: AsyncSession, user_id: UUID, data: IouCreate
) -> IouOut:
    async with session.begin():
        person = await _find_or_create_person(
            session,
            user_id,
            data.person_id,
            data.person_name,
            data.person_contact,
            data.person_avatar_color,
        )

        iou_date = (
            to_naive_utc(parse_date_input(data.date))
            if data.date
            else utcnow()
        )
        due_dt = _parse_optional_local_date(data.due_date)
        note_clean = data.note.strip() if data.note and data.note.strip() else None

        linked_txn_id: UUID | None = None
        if data.linked_account_id and data.record_cash_movement:
            account = await _get_owned_account(session, user_id, data.linked_account_id)
            acc_cur = (getattr(account, "currency", None) or "NPR").strip().upper()
            iou_cur = (data.currency or "NPR").strip().upper()
            cash_minor = data.principal_minor
            if iou_cur != acc_cur:
                fx_table = await load_fx_table(session)
                converted = fx_table.convert_minor(
                    data.principal_minor, iou_cur, acc_cur, on_date=iou_date.date()
                )
                if converted is None:
                    raise ValidationError(f"Missing FX rate for {iou_cur} -> {acc_cur}")
                cash_minor = converted
            if data.direction == "lent":
                tx_type = "iou_lend"
                signed = -cash_minor
                merchant = f"Lent to {person.name}"
            else:
                tx_type = "iou_borrow"
                signed = cash_minor
                merchant = f"Borrowed from {person.name}"

            txn = Transaction(
                user_id=user_id,
                account_id=account.id,
                category_id=None,
                amount=signed,
                type=tx_type,
                merchant=merchant,
                date=iou_date,
                notes=note_clean,
                status="completed",
            )
            session.add(txn)
            await session.flush()
            linked_txn_id = txn.id

            await session.execute(
                update(Account)
                .where(Account.id == account.id)
                .values(balance=Account.balance + signed, updated_at=utcnow())
            )

        iou = Iou(
            user_id=user_id,
            person_id=person.id,
            direction=data.direction,
            principal_minor=data.principal_minor,
            currency=data.currency,
            date=iou_date,
            due_date=due_dt,
            note=note_clean,
            status="open",
            linked_account_id=data.linked_account_id,
            linked_transaction_id=linked_txn_id,
            source_split_id=data.source_split_id,
        )
        iou.person = person
        iou.payments = []
        session.add(iou)
        await session.flush()

    _invalidate_user_caches(user_id)
    return IouOut.model_validate(_serialize_iou(iou))


async def update_iou(
    session: AsyncSession, user_id: UUID, iou_id: UUID, data: IouUpdate
) -> IouOut:
    async with session.begin():
        iou = await _get_owned_iou(session, user_id, iou_id)
        if data.due_date is not None:
            iou.due_date = _parse_optional_local_date(data.due_date)
        if data.note is not None:
            iou.note = data.note.strip() or None
        if data.snoozed_until is not None:
            iou.snoozed_until = _parse_optional_local_date(data.snoozed_until)
        iou.updated_at = utcnow()
    return IouOut.model_validate(_serialize_iou(iou))


async def snooze_iou(
    session: AsyncSession, user_id: UUID, iou_id: UUID, days: int = 3
) -> IouOut:
    if days < 1 or days > 90:
        raise ValidationError("Snooze days must be between 1 and 90")
    until = utcnow().date() + timedelta(days=days)
    async with session.begin():
        iou = await _get_owned_iou(session, user_id, iou_id)
        iou.snoozed_until = until
        iou.updated_at = utcnow()
    return IouOut.model_validate(_serialize_iou(iou))


async def record_payment(
    session: AsyncSession, user_id: UUID, iou_id: UUID, data: IouPaymentCreate
) -> IouOut:
    async with session.begin():
        iou = await _get_owned_iou(session, user_id, iou_id)
        paid_so_far = sum(int(p.amount_minor) for p in (iou.payments or []))
        _, next_status = validate_repayment(
            iou.principal_minor, paid_so_far, iou.status, data.amount_minor
        )

        pay_date = (
            to_naive_utc(parse_date_input(data.date))
            if data.date
            else utcnow()
        )
        note_clean = data.note.strip() if data.note and data.note.strip() else None

        txn_id: UUID | None = None
        if data.account_id:
            account = await _get_owned_account(session, user_id, data.account_id)
            acc_cur = (getattr(account, "currency", None) or "NPR").strip().upper()
            iou_cur = (getattr(iou, "currency", None) or "NPR").strip().upper()
            cash_minor = data.amount_minor
            if iou_cur != acc_cur:
                fx_table = await load_fx_table(session)
                converted = fx_table.convert_minor(
                    data.amount_minor, iou_cur, acc_cur, on_date=pay_date.date()
                )
                if converted is None:
                    raise ValidationError(f"Missing FX rate for {iou_cur} -> {acc_cur}")
                cash_minor = converted
            if iou.direction == "lent":
                # Receiving loan repayment: cash flows into account
                signed = cash_minor
                merchant = f"Repayment from {iou.person.name}"
            else:
                # Repaying borrowed debt: cash flows out of account
                signed = -cash_minor
                merchant = f"Repaid {iou.person.name}"

            txn = Transaction(
                user_id=user_id,
                account_id=account.id,
                category_id=None,
                amount=signed,
                type="iou_repayment",
                merchant=merchant,
                date=pay_date,
                notes=note_clean,
                status="completed",
            )
            session.add(txn)
            await session.flush()
            txn_id = txn.id

            await session.execute(
                update(Account)
                .where(Account.id == account.id)
                .values(balance=Account.balance + signed, updated_at=utcnow())
            )

        payment = IouPayment(
            user_id=user_id,
            iou_id=iou.id,
            amount_minor=data.amount_minor,
            date=pay_date,
            account_id=data.account_id,
            transaction_id=txn_id,
            note=note_clean,
        )
        session.add(payment)
        iou.payments.append(payment)
        iou.status = next_status
        iou.updated_at = utcnow()
        await session.flush()

    _invalidate_user_caches(user_id)
    return IouOut.model_validate(_serialize_iou(iou))


async def forgive_iou(
    session: AsyncSession, user_id: UUID, iou_id: UUID, data: IouForgiveRequest
) -> IouOut:
    async with session.begin():
        iou = await _get_owned_iou(session, user_id, iou_id)
        if iou.status in ("settled", "forgiven"):
            raise ValidationError("IOU is already settled or forgiven")
        paid_so_far = sum(int(p.amount_minor) for p in (iou.payments or []))
        outstanding = compute_outstanding(iou.principal_minor, paid_so_far)
        if outstanding <= 0:
            raise ValidationError("No remaining balance to forgive")

        forgiven_txn_id: UUID | None = None
        if data.convert_to_expense:
            if iou.direction != "lent":
                raise ValidationError("Only lent IOUs can be converted to an expense")

            account_id = data.account_id or iou.linked_account_id
            if account_id:
                account = await _get_owned_account(session, user_id, account_id)
            else:
                account = (
                    (
                        await session.execute(
                            select(Account)
                            .where(Account.user_id == user_id, Account.is_archived.is_(False))
                            .order_by(Account.created_at.asc())
                        )
                    )
                    .scalars()
                    .first()
                )
            if not account:
                raise ValidationError("Please choose an account to record the converted expense")

            cat_id = data.category_id
            if cat_id:
                cat = (
                    await session.execute(
                        select(Category).where(Category.id == cat_id, Category.user_id == user_id)
                    )
                ).scalar_one_or_none()
                if not cat:
                    raise NotFoundError("Category not found")

            tx_date = (
                to_naive_utc(parse_date_input(data.date))
                if data.date
                else utcnow()
            )
            expense_note = (
                data.note.strip()
                if data.note and data.note.strip()
                else f"Forgiven loan balance ({iou.note})" if iou.note else "Forgiven loan converted to expense"
            )
            acc_cur = (getattr(account, "currency", None) or "NPR").strip().upper()
            iou_cur = (getattr(iou, "currency", None) or "NPR").strip().upper()
            exp_minor = outstanding
            if iou_cur != acc_cur:
                fx_table = await load_fx_table(session)
                conv = fx_table.convert_minor(
                    outstanding, iou_cur, acc_cur, on_date=tx_date.date()
                )
                if conv is None:
                    raise ValidationError(f"Missing FX rate for {iou_cur} -> {acc_cur}")
                exp_minor = conv
            # Reclassifies the remaining unrecovered lent amount into expense analytics;
            # never deducts account.balance a second time if cash movement already occurred.
            exp_txn = Transaction(
                user_id=user_id,
                account_id=account.id,
                category_id=cat_id,
                amount=-exp_minor,
                type="expense",
                merchant=f"Forgiven loan: {iou.person.name}",
                date=tx_date,
                notes=expense_note,
                status="completed",
            )
            session.add(exp_txn)
            await session.flush()
            forgiven_txn_id = exp_txn.id

            # If this IOU never affected an account balance before (no linked cash tx
            # and not created from a split bank payment), adjust cash cleanly? No —
            # writing off an unlinked/historical IOU should not silently mutate current bank cash.

        iou.status = "forgiven"
        iou.forgiven_as_expense = bool(data.convert_to_expense and iou.direction == "lent")
        iou.forgiven_transaction_id = forgiven_txn_id
        iou.updated_at = utcnow()
        await session.flush()

    _invalidate_user_caches(user_id)
    return IouOut.model_validate(_serialize_iou(iou))


async def delete_iou(session: AsyncSession, user_id: UUID, iou_id: UUID) -> None:
    """Delete an IOU and cleanly reverse cash transactions created by this IOU/payments."""
    async with session.begin():
        iou = await _get_owned_iou(session, user_id, iou_id)

        txn_ids_to_reverse: list[UUID] = []
        if iou.linked_transaction_id and not iou.source_split_id:
            txn_ids_to_reverse.append(iou.linked_transaction_id)
        for p in iou.payments or []:
            if p.transaction_id:
                txn_ids_to_reverse.append(p.transaction_id)

        for tid in txn_ids_to_reverse:
            txn = (
                await session.execute(
                    select(Transaction).where(
                        Transaction.id == tid, Transaction.user_id == user_id
                    )
                )
            ).scalar_one_or_none()
            if txn:
                await session.execute(
                    update(Account)
                    .where(Account.id == txn.account_id)
                    .values(balance=Account.balance - txn.amount, updated_at=utcnow())
                )
                await session.delete(txn)

        if iou.forgiven_transaction_id:
            ftxn = (
                await session.execute(
                    select(Transaction).where(
                        Transaction.id == iou.forgiven_transaction_id,
                        Transaction.user_id == user_id,
                    )
                )
            ).scalar_one_or_none()
            if ftxn:
                await session.delete(ftxn)

        await session.delete(iou)

    _invalidate_user_caches(user_id)


async def convert_split_shares(
    session: AsyncSession, user_id: UUID, data: IouSplitConvertRequest
) -> list[IouOut]:
    """Convert shared-bill participant shares into tracked 'lent' IOUs without double-deducting cash."""
    created: list[Iou] = []
    async with session.begin():
        if data.source_transaction_id:
            src = (
                await session.execute(
                    select(Transaction).where(
                        Transaction.id == data.source_transaction_id,
                        Transaction.user_id == user_id,
                    )
                )
            ).scalar_one_or_none()
            if not src:
                raise NotFoundError("Source transaction not found")
            existing_split = int(
                (
                    await session.execute(
                        select(func.coalesce(func.sum(Iou.principal_minor), 0)).where(
                            Iou.user_id == user_id,
                            Iou.source_split_id.isnot(None),
                            Iou.linked_transaction_id == data.source_transaction_id,
                        )
                    )
                ).scalar_one()
                or 0
            )
            incoming_total = sum(int(s.amount_minor) for s in data.shares)
            if existing_split + incoming_total > abs(int(src.amount or 0)):
                raise ValidationError("Split shares exceed parent transaction amount")

        iou_date = (
            to_naive_utc(parse_date_input(data.date))
            if data.date
            else utcnow()
        )
        due_dt = _parse_optional_local_date(data.due_date)
        split_ref = str(data.source_transaction_id) if data.source_transaction_id else "split"

        for share in data.shares:
            person = await _find_or_create_person(
                session, user_id, None, share.person_name, share.person_contact
            )
            note_clean = share.note.strip() if share.note and share.note.strip() else "Shared bill split"
            iou = Iou(
                user_id=user_id,
                person_id=person.id,
                direction="lent",
                principal_minor=share.amount_minor,
                currency=data.currency,
                date=iou_date,
                due_date=due_dt,
                note=note_clean,
                status="open",
                linked_account_id=None,
                linked_transaction_id=data.source_transaction_id,
                source_split_id=split_ref,
            )
            iou.person = person
            iou.payments = []
            session.add(iou)
            created.append(iou)
        await session.flush()

    _invalidate_user_caches(user_id)
    return [IouOut.model_validate(_serialize_iou(i)) for i in created]
