"""Feature 3: unusual spending / anomaly detection.

Deterministic statistics first, computed in Python on integer minor units,
strictly per user: per-category mean/std/IQR over the last 90 days
(z-score > 2.5 or amount above the Q3 + 3·IQR fence), category frequency
spikes, and duplicate charges (same merchant + amount within 24h). The LLM
only rewrites the grounded alert copy — every number it receives comes from
these calculations, and a deterministic explanation is always the fallback.
"""

import statistics
from datetime import datetime, timedelta
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import client
from app.ai.client import AIResponseError, AIUnavailableError
from app.core.database import SessionLocal
from app.models import AiAnomaly, Category, Profile, Transaction
from app.schemas.ai import AnomalyExplanations
from app.utils.naive import utcnow

WINDOW_DAYS = 90
Z_THRESHOLD = 2.5
IQR_FENCE_K = 3.0
MIN_SAMPLES = 5
SPIKE_MULTIPLIER = 2.0  # this week's count vs usual weekly count
SPIKE_MIN_COUNT = 4
DUPLICATE_WINDOW_HOURS = 24

# Normalized-merchant SQL expression shared by duplicate detection.
_NORM_MERCHANT = func.lower(func.trim(func.coalesce(Transaction.merchant, "")))


def _norm(merchant: str | None) -> str:
    return (merchant or "").strip().lower()


def _fmt(minor: int) -> str:
    return f"{minor / 100:,.2f}"


def _load_expense_rows(rows) -> list[dict]:
    """Normalize transaction rows for the detectors (absolute minor-unit amounts)."""
    return [
        {
            "id": r[0],
            "merchant": r[1],
            "amount": abs(r[2]),
            "category_id": r[3],
            "date": r[4],
            "type": r[5] if len(r) > 5 else "expense",
        }
        for r in rows
    ]


async def load_expense_rows(session: AsyncSession, user_id: UUID) -> list[dict]:
    since = utcnow() - timedelta(days=WINDOW_DAYS)
    rows = (
        await session.execute(
            select(
                Transaction.id,
                Transaction.merchant,
                Transaction.amount,
                Transaction.category_id,
                Transaction.date,
                Transaction.type,
            )
            .where(
                Transaction.user_id == user_id,
                Transaction.type.in_(["expense", "income"]),
                Transaction.date >= since,
            )
            .order_by(Transaction.date.asc())
        )
    ).all()
    return _load_expense_rows(rows)


# ---------- Detectors (pure functions — unit-testable without a DB) ----------

def _effective_stdev(stdev: float, mean: float) -> float:
    """Floor the spread at 15% of the mean so perfectly-stable categories
    (fixed rent) don't flag every deviation, and stdev=0 can't divide by zero."""
    return max(stdev, mean * 0.15, 1.0)


def detect_amount_outliers(txns: list[dict]) -> list[dict]:
    """Per-category leave-one-out z-score + IQR-fence flags over the 90-day
    window. Leave-one-out stops the flagged transaction from dampening the
    statistics it is judged against."""
    by_category: dict[tuple[UUID | None, str], list[dict]] = {}
    for t in txns:
        by_category.setdefault((t["category_id"], t.get("type", "expense")), []).append(t)

    flags: list[dict] = []
    for (category_id, _tx_type), group in by_category.items():
        if category_id is None or len(group) < MIN_SAMPLES + 1:
            continue
        for t in group:
            others = [o["amount"] for o in group if o["id"] != t["id"]]
            mean = statistics.fmean(others)
            stdev = _effective_stdev(
                statistics.stdev(others) if len(others) > 1 else 0.0, mean
            )
            z = (t["amount"] - mean) / stdev
            # IQR fence (leave-one-out) — catches skewed distributions the
            # mean/std model under-flags.
            q1, q3 = statistics.quantiles(others, n=4)[0], statistics.quantiles(others, n=4)[2]
            iqr_outlier = q3 > q1 and t["amount"] > q3 + IQR_FENCE_K * (q3 - q1)
            if z <= Z_THRESHOLD and not iqr_outlier:
                continue
            flags.append(
                {
                    "transaction_id": t["id"],
                    "category_id": category_id,
                    "anomaly_type": "amount_outlier",
                    "severity": "high" if z > 4 else ("medium" if z > 3 else "low"),
                    "amount": t["amount"],
                    "baseline_amount": round(mean),
                    "z_score": round(z, 2),
                    "explanation": (
                            f"{_fmt(t['amount'])} is {t['amount'] / mean:.1f}x the "
                            f"category average of {_fmt(round(mean))} across the last "
                            f"{WINDOW_DAYS} days (z-score {z:.1f})."
                        ),
                    }
                )
    return flags


def detect_frequency_spikes(txns: list[dict]) -> list[dict]:
    """Categories whose transaction count this week far exceeds the weekly norm."""
    now = utcnow()
    week_ago = now - timedelta(days=7)
    by_category: dict[UUID, list[datetime]] = {}
    for t in txns:
        if t["category_id"] is not None:
            by_category.setdefault(t["category_id"], []).append(t["date"])

    flags: list[dict] = []
    for category_id, dates in by_category.items():
        recent = [d for d in dates if d >= week_ago]
        if len(recent) < SPIKE_MIN_COUNT or len(dates) < SPIKE_MIN_COUNT:
            continue
        weeks = max(1, WINDOW_DAYS // 7 - 1)
        usual_weekly = (len(dates) - len(recent)) / weeks
        if usual_weekly > 0 and len(recent) > usual_weekly * SPIKE_MULTIPLIER:
            latest = max(
                (t for t in txns if t["category_id"] == category_id), key=lambda t: t["date"]
            )
            flags.append(
                {
                    "transaction_id": latest["id"],
                    "category_id": category_id,
                    "anomaly_type": "category_spike",
                    "severity": "medium",
                    "amount": latest["amount"],
                    "baseline_amount": round(usual_weekly * 100),  # weekly count proxy
                    "z_score": None,
                    "explanation": (
                        f"Frequency spike: {len(recent)} transactions in this "
                        f"category in the last 7 days vs {usual_weekly:.1f} per "
                        "week usually."
                    ),
                }
            )
    return flags


def detect_duplicate_charges(txns: list[dict], window_hours: int = DUPLICATE_WINDOW_HOURS) -> list[dict]:
    """Same merchant + same amount within the window → flag the later charge or deposit."""
    flags: list[dict] = []
    window = timedelta(hours=window_hours)
    ordered = sorted(txns, key=lambda t: t["date"])
    for i, later in enumerate(ordered):
        for earlier in ordered[:i]:
            if (
                _norm(later["merchant"])
                and _norm(later["merchant"]) == _norm(earlier["merchant"])
                and later["amount"] == earlier["amount"]
                and later.get("type", "expense") == earlier.get("type", "expense")
                and (later["date"] - earlier["date"]) <= window
            ):
                is_income = later.get("type") == "income"
                term = "deposit" if is_income else "charge"
                verb = "credited" if is_income else "billed"
                flags.append(
                    {
                        "transaction_id": later["id"],
                        "category_id": later["category_id"],
                        "anomaly_type": "duplicate_charge",
                        "severity": "high",
                        "amount": later["amount"],
                        "baseline_amount": earlier["amount"],
                        "z_score": None,
                        "explanation": (
                            f"Possible duplicate {term}: {_fmt(later['amount'])} at "
                            f"{later['merchant']} {verb} twice within {window_hours} hours."
                        ),
                    }
                )
                break
    return flags


# ---------- Persistence + AI explanation layer ----------

async def _currency(session: AsyncSession, user_id: UUID) -> str:
    row = (
        await session.execute(select(Profile.currency, Profile.preferences).where(Profile.id == user_id))
    ).first()
    if not row:
        return "NPR"
    prof_currency, prefs = row
    return prof_currency or ((prefs or {}).get("currency") if isinstance(prefs, dict) else None) or "NPR"


async def _ai_rewrite(
    flags: list[dict], currency: str, category_names: dict[UUID | None, str]
) -> dict[int, str]:
    """One batched LLM call rewriting the grounded alert copy. Returns
    {index: explanation}; falls back to empty on any failure."""
    if not client.ai_enabled() or not flags:
        return {}
    lines = "\n".join(
        f"{i}. [{f['anomaly_type']}] {currency} {_fmt(f['amount'])} at "
        f"{category_names.get(f['category_id']) or 'Uncategorized'} — computed fact: {f['explanation']}"
        for i, f in enumerate(flags)
    )
    prompt = (
        "Rewrite each computed spending anomaly below as ONE concise, human-readable "
        "alert (max 2 sentences). Use the exact numbers given — do NOT compute or "
        "change any figure. Keep a neutral, helpful tone.\n\n"
        f"{lines}\n\n"
        'Respond with JSON: {"items": [{"index": <same index>, "explanation": "<text>"}]}'
    )
    try:
        result = await client.chat_structured(
            [{"role": "user", "content": prompt}], AnomalyExplanations, max_tokens=800
        )
    except (AIUnavailableError, AIResponseError):
        return {}
    return {item.index: item.explanation for item in result.items if 0 <= item.index < len(flags)}


async def _persist_flags(session: AsyncSession, user_id: UUID, flags: list[dict]) -> int:
    """Insert flags; existing (user, txn, type) rows are left untouched so
    dismissed anomalies are never resurrected. Returns newly inserted count."""
    inserted = 0
    for flag in flags:
        stmt = pg_insert(AiAnomaly).values(
            user_id=user_id,
            transaction_id=flag["transaction_id"],
            category_id=flag["category_id"],
            anomaly_type=flag["anomaly_type"],
            severity=flag["severity"],
            amount=flag["amount"],
            baseline_amount=flag.get("baseline_amount"),
            z_score=flag.get("z_score"),
            explanation=flag["explanation"],
        )
        stmt = stmt.on_conflict_do_nothing(
            index_elements=["user_id", "transaction_id", "anomaly_type"]
        )
        result = await session.execute(stmt)
        inserted += result.rowcount or 0
    await session.commit()
    return inserted


async def scan_user_anomalies(session: AsyncSession, user_id: UUID) -> dict:
    """Full 90-day scan: detect → persist → AI-rewrite new explanations."""
    txns = await load_expense_rows(session, user_id)
    if not txns:
        return {"detected": 0, "inserted": 0}

    flags = (
        detect_amount_outliers(txns)
        + detect_frequency_spikes(txns)
        + detect_duplicate_charges(txns)
    )
    if not flags:
        return {"detected": 0, "inserted": 0}

    currency = await _currency(session, user_id)
    category_names = {
        r[0]: r[1]
        for r in (
            await session.execute(select(Category.id, Category.name).where(Category.user_id == user_id))
        ).all()
    }
    rewrites = await _ai_rewrite(flags, currency, category_names)
    if rewrites:
        for i, text in rewrites.items():
            flags[i]["explanation"] = text

    inserted = await _persist_flags(session, user_id, flags)
    return {"detected": len(flags), "inserted": inserted}


async def check_single_transaction(session: AsyncSession, transaction: Transaction) -> None:
    """Background hook for a newly saved transaction: cheap deterministic
    checks only (no LLM on the create path)."""
    if transaction.type not in ("expense", "income"):
        return
    user_id = transaction.user_id
    flags: list[dict] = []

    # Amount outlier vs this category's recent history.
    if transaction.category_id is not None:
        amounts = [
            abs(r[0])
            for r in (
                await session.execute(
                    select(Transaction.amount)
                    .where(
                        Transaction.user_id == user_id,
                        Transaction.category_id == transaction.category_id,
                        Transaction.type == transaction.type,
                        Transaction.id != transaction.id,
                        Transaction.date >= utcnow() - timedelta(days=WINDOW_DAYS),
                    )
                )
            ).all()
        ]
        if len(amounts) >= MIN_SAMPLES:
            mean = statistics.fmean(amounts)
            stdev = statistics.stdev(amounts)
            z = (abs(transaction.amount) - mean) / stdev if stdev > 0 else 0
            if z > Z_THRESHOLD:
                flags.append(
                    {
                        "transaction_id": transaction.id,
                        "category_id": transaction.category_id,
                        "anomaly_type": "amount_outlier",
                        "severity": "high" if z > 4 else ("medium" if z > 3 else "low"),
                        "amount": abs(transaction.amount),
                        "baseline_amount": round(mean),
                        "z_score": round(z, 2),
                        "explanation": (
                            f"{_fmt(abs(transaction.amount))} is {abs(transaction.amount) / mean:.1f}x "
                            f"the category average of {_fmt(round(mean))} across the last "
                            f"{WINDOW_DAYS} days (z-score {z:.1f})."
                        ),
                    }
                )

    # Duplicate charge within 24h.
    window_start = transaction.date - timedelta(hours=DUPLICATE_WINDOW_HOURS)
    duplicate = (
        await session.execute(
            select(Transaction.id, Transaction.merchant, Transaction.amount)
            .where(
                Transaction.user_id == user_id,
                Transaction.type == transaction.type,
                Transaction.amount == transaction.amount,
                _NORM_MERCHANT == _norm(transaction.merchant),
                Transaction.id != transaction.id,
                Transaction.date >= window_start,
                Transaction.date <= transaction.date,
            )
            .limit(1)
        )
    ).first()
    if duplicate and transaction.merchant:
        is_income = transaction.type == "income"
        term = "deposit" if is_income else "charge"
        verb = "credited" if is_income else "billed"
        flags.append(
            {
                "transaction_id": transaction.id,
                "category_id": transaction.category_id,
                "anomaly_type": "duplicate_charge",
                "severity": "high",
                "amount": abs(transaction.amount),
                "baseline_amount": abs(duplicate[2]),
                "z_score": None,
                "explanation": (
                    f"Possible duplicate {term}: {_fmt(abs(transaction.amount))} at "
                    f"{transaction.merchant} {verb} twice within {DUPLICATE_WINDOW_HOURS} hours."
                ),
            }
        )

    if flags:
        await _persist_flags(session, user_id, flags)


async def list_open_anomalies(session: AsyncSession, user_id: UUID, limit: int = 20) -> list[dict]:
    rows = (
        await session.execute(
            select(
                AiAnomaly.id,
                AiAnomaly.transaction_id,
                AiAnomaly.category_id,
                AiAnomaly.anomaly_type,
                AiAnomaly.severity,
                AiAnomaly.amount,
                AiAnomaly.baseline_amount,
                AiAnomaly.z_score,
                AiAnomaly.explanation,
                AiAnomaly.is_dismissed,
                AiAnomaly.created_at,
                Transaction.merchant,
                Transaction.date,
                Category.name,
            )
            .join(Transaction, Transaction.id == AiAnomaly.transaction_id)
            .join(Category, Category.id == AiAnomaly.category_id, isouter=True)
            .where(AiAnomaly.user_id == user_id, AiAnomaly.is_dismissed.is_(False))
            .order_by(AiAnomaly.created_at.desc())
            .limit(limit)
        )
    ).all()
    return [
        {
            "id": str(r[0]),
            "transactionId": str(r[1]),
            "categoryId": str(r[2]) if r[2] else None,
            "anomalyType": r[3],
            "severity": r[4],
            "amount": r[5],
            "baselineAmount": r[6],
            "zScore": r[7],
            "explanation": r[8],
            "isDismissed": r[9],
            "createdAt": r[10].isoformat() if r[10] else None,
            "merchant": r[11],
            "date": r[12].isoformat() if r[12] else None,
            "categoryName": r[13],
        }
        for r in rows
    ]


async def dismiss_anomaly(session: AsyncSession, user_id: UUID, anomaly_id: UUID) -> bool:
    result = await session.execute(
        update(AiAnomaly)
        .where(AiAnomaly.id == anomaly_id, AiAnomaly.user_id == user_id)
        .values(is_dismissed=True)
    )
    await session.commit()
    return bool(result.rowcount)


async def dismiss_all_anomalies(session: AsyncSession, user_id: UUID) -> int:
    result = await session.execute(
        update(AiAnomaly)
        .where(AiAnomaly.user_id == user_id, AiAnomaly.is_dismissed.is_(False))
        .values(is_dismissed=True)
    )
    await session.commit()
    return result.rowcount or 0


async def delete_all_anomaly_transactions(session: AsyncSession, user_id: UUID) -> int:
    """Delete all transactions linked to active (open) anomalies for the user."""
    from app.core.cache import app_cache
    from app.services.ledger_service import _reverse_account_balance

    res = await session.execute(
        select(AiAnomaly.transaction_id)
        .where(AiAnomaly.user_id == user_id, AiAnomaly.is_dismissed.is_(False))
    )
    txn_ids = list({row for row in res.scalars().all() if row})
    if not txn_ids:
        await dismiss_all_anomalies(session, user_id)
        return 0

    txns = (
        await session.execute(
            select(Transaction).where(
                Transaction.id.in_(txn_ids), Transaction.user_id == user_id
            )
        )
    ).scalars().all()

    for txn in txns:
        if txn.transfer_group_id:
            legs = (
                await session.execute(
                    select(Transaction).where(
                        Transaction.transfer_group_id == txn.transfer_group_id,
                        Transaction.user_id == user_id,
                    )
                )
            ).scalars().all()
            for leg in legs:
                await _reverse_account_balance(session, leg.account_id, leg.amount)
                await session.delete(leg)
        else:
            await _reverse_account_balance(session, txn.account_id, txn.amount)
            await session.delete(txn)

    await session.execute(
        update(AiAnomaly)
        .where(AiAnomaly.user_id == user_id, AiAnomaly.is_dismissed.is_(False))
        .values(is_dismissed=True)
    )

    await session.commit()
    app_cache.invalidate(f"accounts:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")
    return len(txns)


async def background_anomaly_check(transaction_id: UUID, user_id: UUID) -> None:
    """Post-response anomaly check for a newly created transaction."""
    async with SessionLocal() as session:
        try:
            txn = (
                await session.execute(
                    select(Transaction).where(
                        Transaction.id == transaction_id, Transaction.user_id == user_id
                    )
                )
            ).scalar_one_or_none()
            if txn:
                await check_single_transaction(session, txn)
        except Exception:
            await session.rollback()
