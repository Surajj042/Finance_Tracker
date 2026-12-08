"""Feature 3: unusual spending / anomaly detection.

Phase 2 upgrades:
- `check_single_transaction` uses `_effective_stdev` (15% floor), matching
  `detect_amount_outliers` so stable recurring categories (rent) don't trigger
  false-positive z-score spikes (audit F-12).
- `scan_user_anomalies` filters out `(transaction_id, anomaly_type)` pairs that
  already exist in `ai_anomalies` BEFORE calling `_ai_rewrite`, saving 100% of
  wasted LLM tokens on repeat scans (audit F-10).
- `bootstrap_if_empty` runs a fast deterministic-only 90-day scan on first read
  when a user has historical transactions and 0 anomaly rows.
- System-role prompt separation, `<untrusted_data>` delimiters, PII redaction,
  and server-side Privacy Mode enforcement (`privacy.py`).
"""

import statistics
from datetime import datetime, timedelta
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import client
from app.ai.client import AIResponseError, AIUnavailableError
from app.ai.privacy import (
    SYSTEM_INJECTION_GUARD,
    UserAiPrivacyContext,
    get_user_ai_context,
    wrap_untrusted,
)
from app.ai.router import ai_execution_scope
from app.core.database import SessionLocal
from app.models import AiAnomaly, Category, Transaction
from app.schemas.ai import AnomalyExplanations
from app.utils.naive import utcnow

WINDOW_DAYS = 90
Z_THRESHOLD = 2.5
IQR_FENCE_K = 3.0
MIN_SAMPLES = 5
SPIKE_MULTIPLIER = 2.0
SPIKE_MIN_COUNT = 4
DUPLICATE_WINDOW_HOURS = 24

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
                Transaction.transfer_group_id.is_(None),
                Transaction.date >= since,
            )
            .order_by(Transaction.date.asc(), Transaction.created_at.asc(), Transaction.id.asc())
        )
    ).all()
    return _load_expense_rows(rows)


# ---------- Detectors (pure functions — unit-testable without a DB) ----------

def _effective_stdev(stdev: float, mean: float) -> float:
    """Floor the spread at 15% of the mean so perfectly-stable categories
    (fixed rent) don't flag every deviation, and stdev=0 can't divide by zero."""
    return max(stdev, mean * 0.15, 1.0)


def _outlier_explanation(amount_minor: int, mean: float, z: float) -> str:
    if mean > 0:
        return (
            f"{_fmt(amount_minor)} is {amount_minor / mean:.1f}x the "
            f"category average of {_fmt(round(mean))} across the last "
            f"{WINDOW_DAYS} days (z-score {z:.1f})."
        )
    return (
        f"{_fmt(amount_minor)} significantly exceeds the "
        f"category average of {_fmt(round(mean))} across the last "
        f"{WINDOW_DAYS} days (z-score {z:.1f})."
    )


def detect_amount_outliers(txns: list[dict]) -> list[dict]:
    """Per-category leave-one-out z-score + IQR-fence flags over the 90-day window."""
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
                    "explanation": _outlier_explanation(t["amount"], mean, z),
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
                    "baseline_amount": None,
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
    """Same merchant + same amount within the window -> flag the later charge or deposit."""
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

async def _existing_flag_keys(session: AsyncSession, user_id: UUID) -> set[tuple[UUID, str]]:
    rows = (
        await session.execute(
            select(AiAnomaly.transaction_id, AiAnomaly.anomaly_type).where(
                AiAnomaly.user_id == user_id
            )
        )
    ).all()
    return {(r[0], r[1]) for r in rows}


async def _ai_rewrite(
    flags: list[dict],
    currency: str,
    category_names: dict[UUID | None, str],
    privacy_ctx: UserAiPrivacyContext,
) -> dict[int, str]:
    """One batched LLM call rewriting ONLY newly discovered flags."""
    if not flags or not client.is_ai_allowed(privacy_ctx):
        return {}
    redact = privacy_ctx.redact_pii
    def _flag_line(i: int, f: dict) -> str:
        cname = category_names.get(f["category_id"]) or "Uncategorized"
        cat_tag = wrap_untrusted("category", cname, redact=redact, max_len=80)
        fact_tag = wrap_untrusted("fact", f["explanation"], redact=redact, max_len=300)
        return (
            f"{i}. [{f['anomaly_type']}] {currency} {_fmt(f['amount'])} "
            f"in {cat_tag} — computed fact: {fact_tag}"
        )

    lines = "\n".join(_flag_line(i, f) for i, f in enumerate(flags))
    system_prompt = (
        "Rewrite each computed spending anomaly into ONE concise, neutral alert "
        f"(max 2 sentences). {SYSTEM_INJECTION_GUARD}\n"
        "Use the exact numbers given — do NOT compute, convert, or alter any figure."
    )
    try:
        result = await client.chat_structured(
            [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": lines},
            ],
            AnomalyExplanations,
            max_tokens=800,
            timeout=20.0,
        )
    except (AIUnavailableError, AIResponseError):
        return {}
    return {item.index: item.explanation for item in result.items if 0 <= item.index < len(flags)}


async def _persist_flags(session: AsyncSession, user_id: UUID, flags: list[dict]) -> int:
    """Insert flags; existing (user, txn, type) rows stay untouched so dismissed
    anomalies are never resurrected."""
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


async def scan_user_anomalies(
    session: AsyncSession, user_id: UUID, *, use_ai_rewrite: bool = True
) -> dict:
    """Full 90-day scan: detect -> filter already-saved -> AI-rewrite ONLY new flags -> persist."""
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

    existing_keys = await _existing_flag_keys(session, user_id)
    new_flags = [
        f for f in flags if (f["transaction_id"], f["anomaly_type"]) not in existing_keys
    ]
    if not new_flags:
        return {"detected": len(flags), "inserted": 0}

    if use_ai_rewrite:
        privacy_ctx = await get_user_ai_context(session, user_id)
        category_names = {
            r[0]: r[1]
            for r in (
                await session.execute(
                    select(Category.id, Category.name).where(Category.user_id == user_id)
                )
            ).all()
        }
        with ai_execution_scope(user_id, "insights"):
            rewrites = await _ai_rewrite(
                new_flags, privacy_ctx.currency, category_names, privacy_ctx
            )
        for i, text in rewrites.items():
            new_flags[i]["explanation"] = text

    inserted = await _persist_flags(session, user_id, new_flags)
    return {"detected": len(flags), "inserted": inserted}


async def bootstrap_anomalies_if_empty(session: AsyncSession, user_id: UUID) -> None:
    """Fast deterministic-only bootstrap scan when the user has 0 persisted anomaly rows."""
    has_any = (
        await session.execute(
            select(AiAnomaly.id).where(AiAnomaly.user_id == user_id).limit(1)
        )
    ).scalar_one_or_none()
    if has_any is not None:
        return
    await scan_user_anomalies(session, user_id, use_ai_rewrite=False)


async def check_single_transaction(session: AsyncSession, transaction: Transaction) -> None:
    """Background hook for a newly saved transaction: cheap deterministic checks only."""
    if transaction.type not in ("expense", "income"):
        return
    user_id = transaction.user_id
    flags: list[dict] = []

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
                        Transaction.transfer_group_id.is_(None),
                        Transaction.id != transaction.id,
                        Transaction.date >= utcnow() - timedelta(days=WINDOW_DAYS),
                    )
                )
            ).all()
        ]
        if len(amounts) >= MIN_SAMPLES:
            mean = statistics.fmean(amounts)
            raw_stdev = statistics.stdev(amounts) if len(amounts) > 1 else 0.0
            stdev = _effective_stdev(raw_stdev, mean)
            z = (abs(transaction.amount) - mean) / stdev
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
                        "explanation": _outlier_explanation(abs(transaction.amount), mean, z),
                    }
                )

    window_start = transaction.date - timedelta(hours=DUPLICATE_WINDOW_HOURS)
    duplicate = (
        await session.execute(
            select(Transaction.id, Transaction.merchant, Transaction.amount)
            .where(
                Transaction.user_id == user_id,
                Transaction.type == transaction.type,
                Transaction.transfer_group_id.is_(None),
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
    app_cache.invalidate_prefix(f"forecast:{user_id}")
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
