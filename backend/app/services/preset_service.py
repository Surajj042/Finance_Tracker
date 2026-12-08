"""One-tap presets service + pure suggestion/validation logic."""

from collections import defaultdict
from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import app_cache
from app.core.errors import NotFoundError, ValidationError
from app.models import Account, Category, Preset, Profile, Transaction
from app.schemas.ledger import (
    PresetLogRequest,
    PresetReorderRequest,
    PresetSave,
    PresetUndoRequest,
)
from app.services.ledger_service import (
    _get_owned_account,
    _reverse_account_balance,
    _verify_category,
)
from app.utils.dates import parse_date_input
from app.utils.naive import to_naive_utc, utcnow

MAX_PINNED_PRESETS = 5
SUGGESTION_WINDOW_DAYS = 30
SUGGESTION_MIN_COUNT = 4

CATEGORY_PALETTE = (
    "#EF4444",
    "#F97316",
    "#F59E0B",
    "#10B981",
    "#06B6D4",
    "#3B82F6",
    "#8B5CF6",
    "#EC4899",
)


def enforce_pinned_limit(
    existing_pinned_count: int,
    target_pinned: bool,
    was_already_pinned: bool = False,
) -> None:
    """Enforce the maximum of 5 pinned presets on the dashboard strip."""
    if target_pinned and not was_already_pinned and existing_pinned_count >= MAX_PINNED_PRESETS:
        raise ValidationError(
            f"You can pin up to {MAX_PINNED_PRESETS} presets on your dashboard. "
            "Unpin an existing preset first or view all presets in Manage Presets."
        )


def normalize_tags(tags: list[str] | None) -> list[str]:
    seen: set[str] = set()
    cleaned: list[str] = []
    for raw in tags or []:
        t = raw.strip().lstrip("#")[:24]
        if t and t.lower() not in seen:
            seen.add(t.lower())
            cleaned.append(t)
    return cleaned


def suggestion_key(merchant: str, amount_minor: int, category_id: UUID | str | None) -> str:
    return f"{merchant.strip().lower()}|{abs(amount_minor)}|{category_id or ''}"


def compute_preset_suggestions(
    transactions: list[dict],
    presets: list[dict],
    dismissed_keys: set[str] | None = None,
    *,
    default_currency: str = "NPR",
    window_days: int = SUGGESTION_WINDOW_DAYS,
    min_occurrences: int = SUGGESTION_MIN_COUNT,
    now: datetime | None = None,
) -> list[dict]:
    """Pure heuristic: detect identical (merchant, amount, category) patterns logged >=4x in 30 days."""
    ref_now = to_naive_utc(now) if now else utcnow()
    cutoff = ref_now - timedelta(days=window_days)
    dismissed = dismissed_keys or set()

    existing_keys: set[str] = set()
    for p in presets:
        m = (p.get("merchant") or p.get("label") or "").strip().lower()
        amt = abs(int(p.get("amount_minor") or 0))
        cat = str(p.get("category_id") or "")
        if m and amt > 0:
            existing_keys.add(f"{m}|{amt}|{cat}")

    buckets: dict[tuple[str, int, str, str], list[dict]] = defaultdict(list)
    for tx in transactions:
        tx_type = tx.get("type")
        if tx_type not in ("expense", "income") or tx.get("transfer_group_id"):
            continue
        raw_merchant = (tx.get("merchant") or "").strip()
        if not raw_merchant:
            continue
        amt_minor = abs(int(tx.get("amount") or 0))
        if amt_minor <= 0:
            continue
        tx_dt = tx.get("date")
        if not isinstance(tx_dt, datetime):
            continue
        tx_naive = to_naive_utc(tx_dt)
        if tx_naive < cutoff:
            continue
        cat_str = str(tx.get("category_id") or "")
        buckets[(raw_merchant.lower(), amt_minor, cat_str, tx_type)].append(tx)

    suggestions: list[dict] = []
    for (norm_m, amt_minor, cat_str, tx_type), rows in buckets.items():
        if len(rows) < min_occurrences:
            continue
        key = f"{norm_m}|{amt_minor}|{cat_str}"
        if key in existing_keys or key in dismissed:
            continue
        rows_sorted = sorted(rows, key=lambda r: to_naive_utc(r["date"]), reverse=True)
        latest = rows_sorted[0]
        suggestions.append(
            {
                "key": key,
                "label": latest["merchant"].strip()[:60],
                "merchant": latest["merchant"].strip(),
                "amount_minor": amt_minor,
                "currency": default_currency,
                "type": tx_type,
                "category_id": latest.get("category_id"),
                "category_name": latest.get("category_name"),
                "account_id": latest["account_id"],
                "account_name": latest.get("account_name"),
                "icon": latest.get("category_icon"),
                "color": latest.get("category_color"),
                "occurrence_count": len(rows),
            }
        )

    suggestions.sort(key=lambda s: s["occurrence_count"], reverse=True)
    return suggestions[:5]


def _invalidate_user_caches(user_id: UUID) -> None:
    app_cache.invalidate(f"presets:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")
    app_cache.invalidate(f"accounts:{user_id}")


def _to_preset_out_dict(preset: Preset, today_count: int = 0) -> dict:
    return {
        "id": preset.id,
        "user_id": preset.user_id,
        "label": preset.label,
        "amount_minor": preset.amount_minor,
        "currency": preset.currency,
        "type": preset.type,
        "category_id": preset.category_id,
        "account_id": preset.account_id,
        "merchant": preset.merchant,
        "notes": preset.notes,
        "tags": list(preset.tags or []),
        "icon": preset.icon,
        "color": preset.color,
        "sort_order": preset.sort_order,
        "pinned": preset.pinned,
        "use_count": preset.use_count,
        "today_count": today_count,
        "last_used_at": preset.last_used_at,
        "created_at": preset.created_at,
        "updated_at": preset.updated_at,
        "account": (
            {"id": preset.account.id, "name": preset.account.name, "type": preset.account.type}
            if preset.account
            else None
        ),
        "category": (
            {
                "id": preset.category.id,
                "name": preset.category.name,
                "type": preset.category.type,
                "icon": preset.category.icon,
                "color": preset.category.color,
            }
            if preset.category
            else None
        ),
    }


async def _today_counts_map(
    session: AsyncSession, user_id: UUID, day_start: datetime | None = None
) -> dict[UUID, int]:
    start = day_start or datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0, tzinfo=None)
    rows = (
        await session.execute(
            select(Transaction.preset_id, func.count(Transaction.id))
            .where(
                Transaction.user_id == user_id,
                Transaction.preset_id.isnot(None),
                Transaction.date >= start,
            )
            .group_by(Transaction.preset_id)
        )
    ).all()
    return {r[0]: int(r[1]) for r in rows if r[0] is not None}


async def list_presets(
    session: AsyncSession, user_id: UUID, day_start: datetime | None = None
) -> list[dict]:
    presets = list(
        (
            await session.execute(
                select(Preset)
                .where(Preset.user_id == user_id)
                .order_by(Preset.pinned.desc(), Preset.sort_order.asc(), Preset.created_at.asc())
            )
        )
        .scalars()
        .all()
    )
    today_map = await _today_counts_map(session, user_id, day_start)
    return [_to_preset_out_dict(p, today_map.get(p.id, 0)) for p in presets]


async def save_preset(session: AsyncSession, user_id: UUID, data: PresetSave) -> dict:
    async with session.begin():
        account = await _get_owned_account(session, user_id, data.account_id)
        category: Category | None = None
        if data.category_id:
            category = await _verify_category(session, user_id, data.category_id)
            if category.type == "transfer":
                raise ValidationError(
                    "Presets support single income or expense categories only (not transfers or splits)."
                )

        pinned_count = int(
            (
                await session.execute(
                    select(func.count(Preset.id)).where(
                        Preset.user_id == user_id, Preset.pinned.is_(True)
                    )
                )
            ).scalar_one()
            or 0
        )

        clean_tags = normalize_tags(data.tags)
        resolved_color = data.color or (category.color if category and category.color else None)
        resolved_icon = data.icon or (category.icon if category and category.icon else None)
        resolved_currency = data.currency.strip().upper()
        clean_merchant = data.merchant.strip() if data.merchant and data.merchant.strip() else None

        if data.id:
            existing = (
                await session.execute(
                    select(Preset).where(Preset.id == data.id, Preset.user_id == user_id)
                )
            ).scalar_one_or_none()
            if not existing:
                raise NotFoundError("Preset not found")

            enforce_pinned_limit(pinned_count, data.pinned, was_already_pinned=existing.pinned)
            existing.label = data.label.strip()
            existing.amount_minor = data.amount_minor
            existing.currency = resolved_currency
            existing.type = data.type
            existing.category_id = data.category_id
            existing.account_id = data.account_id
            existing.merchant = clean_merchant
            existing.notes = data.notes.strip() if data.notes and data.notes.strip() else None
            existing.tags = clean_tags
            existing.icon = resolved_icon
            existing.color = resolved_color
            existing.sort_order = data.sort_order
            existing.pinned = data.pinned
            existing.updated_at = utcnow()
            existing.account = account
            existing.category = category
            today_map = await _today_counts_map(session, user_id)
            result = _to_preset_out_dict(existing, today_map.get(existing.id, 0))
        else:
            enforce_pinned_limit(pinned_count, data.pinned, was_already_pinned=False)
            max_order = int(
                (
                    await session.execute(
                        select(func.coalesce(func.max(Preset.sort_order), -1)).where(
                            Preset.user_id == user_id
                        )
                    )
                ).scalar_one()
            )
            preset = Preset(
                user_id=user_id,
                label=data.label.strip(),
                amount_minor=data.amount_minor,
                currency=resolved_currency,
                type=data.type,
                category_id=data.category_id,
                account_id=data.account_id,
                merchant=clean_merchant,
                notes=data.notes.strip() if data.notes and data.notes.strip() else None,
                tags=clean_tags,
                icon=resolved_icon,
                color=resolved_color,
                sort_order=data.sort_order if data.sort_order > 0 else max_order + 1,
                pinned=data.pinned,
            )
            preset.account = account
            preset.category = category
            session.add(preset)
            await session.flush()
            result = _to_preset_out_dict(preset, 0)

    _invalidate_user_caches(user_id)
    return result


async def delete_preset(session: AsyncSession, user_id: UUID, preset_id: UUID) -> None:
    async with session.begin():
        existing = (
            await session.execute(
                select(Preset).where(Preset.id == preset_id, Preset.user_id == user_id)
            )
        ).scalar_one_or_none()
        if not existing:
            raise NotFoundError("Preset not found")
        await session.delete(existing)
    _invalidate_user_caches(user_id)


async def reorder_presets(
    session: AsyncSession, user_id: UUID, data: PresetReorderRequest
) -> list[dict]:
    async with session.begin():
        rows = list(
            (
                await session.execute(
                    select(Preset).where(Preset.user_id == user_id)
                )
            )
            .scalars()
            .all()
        )
        by_id = {p.id: p for p in rows}
        now = utcnow()
        order = 0
        for pid in data.ordered_ids:
            if pid in by_id:
                by_id[pid].sort_order = order
                by_id[pid].updated_at = now
                order += 1
        for p in rows:
            if p.id not in set(data.ordered_ids):
                p.sort_order = order
                p.updated_at = now
                order += 1

    _invalidate_user_caches(user_id)
    return await list_presets(session, user_id)


async def log_preset(
    session: AsyncSession, user_id: UUID, preset_id: UUID, data: PresetLogRequest
) -> dict:
    async with session.begin():
        # Lock only `presets` (category is a nullable joined relation) so concurrent
        # taps serialize use_count updates.
        preset = (
            await session.execute(
                select(Preset)
                .where(Preset.id == preset_id, Preset.user_id == user_id)
                .with_for_update(of=Preset)
            )
        ).scalar_one_or_none()
        if not preset:
            raise NotFoundError("Preset not found")

        account = await _get_owned_account(session, user_id, preset.account_id)
        category = (
            await _verify_category(session, user_id, preset.category_id)
            if preset.category_id
            else None
        )

        previous_use_count = preset.use_count
        previous_last_used_at = preset.last_used_at

        amt_minor = data.amount_minor if data.amount_minor is not None else preset.amount_minor
        signed = amt_minor if preset.type == "income" else -amt_minor
        txn_date = to_naive_utc(parse_date_input(data.date)) if data.date else utcnow()

        notes = data.notes if data.notes is not None else preset.notes
        if preset.tags:
            tag_str = " ".join(f"#{t}" for t in preset.tags)
            notes = f"{notes} {tag_str}".strip() if notes else tag_str

        txn = Transaction(
            user_id=user_id,
            account_id=account.id,
            category_id=preset.category_id,
            preset_id=preset.id,
            amount=signed,
            type=preset.type,
            merchant=(preset.merchant or preset.label).strip(),
            date=txn_date,
            notes=notes,
            status="completed",
        )
        txn.account = account
        txn.category = category
        session.add(txn)

        await session.execute(
            update(Account)
            .where(Account.id == account.id)
            .values(balance=Account.balance + signed, updated_at=utcnow())
        )

        preset.use_count = previous_use_count + 1
        preset.last_used_at = utcnow()
        preset.updated_at = utcnow()
        await session.flush()

        today_map = await _today_counts_map(session, user_id)
        preset_out = _to_preset_out_dict(preset, today_map.get(preset.id, 0))

    _invalidate_user_caches(user_id)
    return {
        "transaction": txn,
        "preset": preset_out,
        "previous_use_count": previous_use_count,
        "previous_last_used_at": previous_last_used_at,
    }


async def undo_preset_log(
    session: AsyncSession, user_id: UUID, preset_id: UUID, data: PresetUndoRequest
) -> dict:
    async with session.begin():
        txn = (
            await session.execute(
                select(Transaction).where(
                    Transaction.id == data.transaction_id, Transaction.user_id == user_id
                )
            )
        ).scalar_one_or_none()
        if txn:
            await _reverse_account_balance(session, txn.account_id, txn.amount)
            await session.delete(txn)

        # Lock only `presets` (category is a nullable joined relation) so concurrent
        # taps serialize use_count updates.
        preset = (
            await session.execute(
                select(Preset)
                .where(Preset.id == preset_id, Preset.user_id == user_id)
                .with_for_update(of=Preset)
            )
        ).scalar_one_or_none()
        if not preset:
            raise NotFoundError("Preset not found")

        preset.use_count = max(0, data.previous_use_count)
        preset.last_used_at = (
            to_naive_utc(data.previous_last_used_at)
            if data.previous_last_used_at is not None
            else None
        )
        preset.updated_at = utcnow()
        await session.flush()

        today_map = await _today_counts_map(session, user_id)
        preset_out = _to_preset_out_dict(preset, today_map.get(preset.id, 0))

    _invalidate_user_caches(user_id)
    return preset_out


async def get_preset_suggestions(
    session: AsyncSession,
    user_id: UUID,
    *,
    dismissed_keys: set[str] | None = None,
) -> list[dict]:
    cutoff = utcnow() - timedelta(days=SUGGESTION_WINDOW_DAYS)
    profile = (
        await session.execute(select(Profile).where(Profile.id == user_id))
    ).scalar_one_or_none()
    prefs = (profile.preferences or {}) if profile and isinstance(profile.preferences, dict) else {}
    default_currency = (profile.currency if profile and profile.currency else None) or "NPR"

    persisted_dismissed = set(prefs.get("dismissedPresetSuggestions", []) or [])
    all_dismissed = persisted_dismissed | (dismissed_keys or set())

    tx_rows = list(
        (
            await session.execute(
                select(Transaction)
                .where(
                    Transaction.user_id == user_id,
                    Transaction.date >= cutoff,
                    Transaction.type.in_(["income", "expense"]),
                    Transaction.transfer_group_id.is_(None),
                )
                .order_by(Transaction.date.desc(), Transaction.created_at.desc(), Transaction.id.desc())
                .limit(500)
            )
        )
        .scalars()
        .all()
    )
    presets = await list_presets(session, user_id)

    tx_dicts = [
        {
            "id": t.id,
            "merchant": t.merchant,
            "amount": t.amount,
            "type": t.type,
            "date": t.date,
            "category_id": t.category_id,
            "category_name": t.category.name if t.category else None,
            "category_icon": t.category.icon if t.category else None,
            "category_color": t.category.color if t.category else None,
            "account_id": t.account_id,
            "account_name": t.account.name if t.account else None,
            "transfer_group_id": t.transfer_group_id,
        }
        for t in tx_rows
    ]
    return compute_preset_suggestions(
        tx_dicts,
        presets,
        all_dismissed,
        default_currency=default_currency,
    )


async def dismiss_preset_suggestion(session: AsyncSession, user_id: UUID, key: str) -> None:
    async with session.begin():
        profile = (
            await session.execute(select(Profile).where(Profile.id == user_id))
        ).scalar_one_or_none()
        if not profile:
            raise NotFoundError("Profile not found")
        prefs = dict(profile.preferences or {})
        existing = list(prefs.get("dismissedPresetSuggestions", []) or [])
        if key not in existing:
            existing.append(key)
        prefs["dismissedPresetSuggestions"] = existing[-100:]
        profile.preferences = prefs
        profile.updated_at = utcnow()
    _invalidate_user_caches(user_id)
