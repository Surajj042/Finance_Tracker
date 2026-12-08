"""Real PostgreSQL integration audit against tests/golden/golden-ledger.json.

Safety:
- Runs ONLY when TEST_DATABASE_URL is explicitly set and points to 127.0.0.1 / localhost.
- Never touches production .env DATABASE_URL.
"""

from __future__ import annotations

import asyncio
import json
import os
from collections.abc import AsyncIterator
from datetime import UTC, date as date_cls, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from urllib.parse import urlparse
from uuid import UUID, uuid4

import pytest
import pytest_asyncio
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.ai import forecasting, privacy as ai_privacy, reports as ai_reports, tools as ai_tools
from app.core import database as core_db
from app.core.cache import app_cache, market_cache
from app.models.investments import Portfolio, PortfolioHolding
from app.models.ious import Iou
from app.models.ledger import Account, Category, FxRate, Preset, Transaction
from app.models.planning import Budget, RecurringTransaction, SavingsGoal
from app.models.profile import Profile
from app.schemas.ious import IouCreate, IouForgiveRequest, IouPaymentCreate, IouSplitConvertRequest, IouSplitShareItem
from app.schemas.ledger import TransactionSave, TransferSave
from app.schemas.planning import BudgetSaveIn
from app.services import (
    budget_service,
    cron_service,
    dashboard_service,
    export_service,
    goal_service,
    iou_service,
    ledger_service,
    plaid_service,
    report_service,
)

TEST_DB_URL = os.getenv("TEST_DATABASE_URL", "")
GOLDEN_PATH = Path(__file__).resolve().parents[3] / "tests" / "golden" / "golden-ledger.json"
GOLDEN = json.loads(GOLDEN_PATH.read_text(encoding="utf-8"))


def _is_safe_local_db(url: str) -> bool:
    if not url:
        return False
    host = (urlparse(url).hostname or "").lower()
    return host in {"127.0.0.1", "localhost"}


pytestmark = pytest.mark.skipif(
    not _is_safe_local_db(TEST_DB_URL),
    reason="Requires isolated local TEST_DATABASE_URL (127.0.0.1 / localhost)",
)


@pytest_asyncio.fixture
async def pg_audit(monkeypatch: pytest.MonkeyPatch) -> AsyncIterator[dict]:
    assert _is_safe_local_db(TEST_DB_URL)

    engine: AsyncEngine = create_async_engine(
        TEST_DB_URL, pool_size=10, max_overflow=5, pool_pre_ping=True
    )
    SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    ReadonlySessionLocal = async_sessionmaker(
        engine.execution_options(isolation_level="AUTOCOMMIT"),
        class_=AsyncSession,
        expire_on_commit=False,
    )

    async def test_read_parallel(tasks):
        async def _run(fn):
            async with ReadonlySessionLocal() as sess:
                return await fn(sess)

        return list(await asyncio.gather(*(_run(t) for t in tasks)))

    monkeypatch.setattr(core_db, "engine", engine)
    monkeypatch.setattr(core_db, "SessionLocal", SessionLocal)
    monkeypatch.setattr(core_db, "ReadonlySessionLocal", ReadonlySessionLocal)
    monkeypatch.setattr(core_db, "read_parallel", test_read_parallel)
    monkeypatch.setattr(budget_service, "ReadonlySessionLocal", ReadonlySessionLocal)
    monkeypatch.setattr(budget_service, "read_parallel", test_read_parallel)
    monkeypatch.setattr(dashboard_service, "SessionLocal", SessionLocal)
    monkeypatch.setattr(dashboard_service, "read_parallel", test_read_parallel)
    monkeypatch.setattr(report_service, "read_parallel", test_read_parallel)
    monkeypatch.setattr(ai_reports, "read_parallel", test_read_parallel)
    monkeypatch.setattr(forecasting, "read_parallel", test_read_parallel)

    app_cache.invalidate_prefix("")
    market_cache.invalidate_prefix("")

    uid = uuid4()
    email = f"aud-{uid.hex[:8]}@example.com"
    async with engine.begin() as conn:
        await conn.execute(
            text("INSERT INTO auth.users (id, email) VALUES (:id, :email)"),
            {"id": uid, "email": email},
        )

    try:
        yield {
            "uid": uid,
            "SessionLocal": SessionLocal,
            "ReadonlySessionLocal": ReadonlySessionLocal,
        }
    finally:
        app_cache.invalidate_prefix("")
        market_cache.invalidate_prefix("")
        try:
            async with engine.begin() as conn:
                await conn.execute(text("DELETE FROM auth.users WHERE id = :id"), {"id": uid})
        finally:
            await engine.dispose()


async def _seed_golden(session_maker, uid: UUID) -> dict:
    acc_map: dict[str, UUID] = {}
    cat_map: dict[str, UUID] = {}

    async with session_maker() as session:
        async with session.begin():
            prof = (
                await session.execute(select(Profile).where(Profile.id == uid))
            ).scalar_one()
            prof.currency = GOLDEN["currency"]
            prof.preferences = {"budgetCycle": GOLDEN["cycleConfig"]}

            for a in GOLDEN["accounts"]:
                row = Account(
                    user_id=uid,
                    name=a["name"],
                    type=a["type"],
                    balance=a["openingBalance"],
                    is_archived=a["isArchived"],
                    credit_limit=a["creditLimit"],
                )
                session.add(row)
                await session.flush()
                acc_map[a["id"]] = row.id

            for c in GOLDEN["categories"]:
                row = Category(user_id=uid, name=c["name"], type=c["type"])
                session.add(row)
                await session.flush()
                cat_map[c["id"]] = row.id

            tg_id = uuid4()
            for t in GOLDEN["transactions"]:
                row = Transaction(
                    user_id=uid,
                    account_id=acc_map[t["account"]],
                    category_id=cat_map[t["category"]] if t["category"] else None,
                    type=t["type"],
                    amount=t["amount"],
                    date=datetime.fromisoformat(t["date"]),
                    merchant=t["merchant"],
                    transfer_group_id=tg_id if t["transferGroupId"] else None,
                    status="completed",
                )
                session.add(row)
                acc = (
                    await session.execute(select(Account).where(Account.id == acc_map[t["account"]]))
                ).scalar_one()
                acc.balance += t["amount"]

            for b in GOLDEN["budgets"]:
                session.add(
                    Budget(
                        user_id=uid,
                        category_id=cat_map[b["category"]],
                        amount=b["amount"],
                        period=b["period"],
                    )
                )

    return {"accounts": acc_map, "categories": cat_map}


@pytest.mark.asyncio
async def test_golden_balances_dashboard_reports_and_budgets(pg_audit, monkeypatch):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    seeded = await _seed_golden(SessionLocal, uid)

    # 1. Verify stored ending account balances match golden expectations
    async with SessionLocal() as session:
        rows = (
            await session.execute(select(Account).where(Account.user_id == uid))
        ).scalars().all()
        by_id = {r.id: r for r in rows}
        for key, acc_uuid in seeded["accounts"].items():
            assert by_id[acc_uuid].balance == GOLDEN["expected"]["endingBalances"][key]["value"]

    # 2. Verify dashboard_service SQL aggregates (monthlyFlows & dailyFlows)
    aggs = await dashboard_service.get_dashboard_aggregates(uid)
    by_ym = {(m["year"], m["month"]): m for m in aggs["monthlyFlows"]}
    assert by_ym[(2026, 9)]["incomeCents"] == GOLDEN["expected"]["calendarMonths"]["2026-10"]["income"]["value"]
    assert by_ym[(2026, 9)]["expenseCents"] == GOLDEN["expected"]["calendarMonths"]["2026-10"]["expense"]["value"]
    assert by_ym[(2026, 10)]["incomeCents"] == GOLDEN["expected"]["calendarMonths"]["2026-11"]["income"]["value"]
    assert by_ym[(2026, 10)]["expenseCents"] == GOLDEN["expected"]["calendarMonths"]["2026-11"]["expense"]["value"]

    # Custom cycle 2026-10-25..2026-11-24 from dailyFlows
    cycle_inc = sum(
        d["incomeCents"] for d in aggs["dailyFlows"] if "2026-10-25" <= d["date"] <= "2026-11-24"
    )
    cycle_exp = sum(
        d["expenseCents"] for d in aggs["dailyFlows"] if "2026-10-25" <= d["date"] <= "2026-11-24"
    )
    assert cycle_inc == GOLDEN["expected"]["customCycle_2026_10_25_to_2026_11_24"]["income"]["value"]
    assert cycle_exp == GOLDEN["expected"]["customCycle_2026_10_25_to_2026_11_24"]["expense"]["value"]

    # 3. Verify budget_service.list_budgets_with_spent on explicit cycle bounds
    budgets = await budget_service.list_budgets_with_spent(
        uid, start_date="2026-10-25", end_date="2026-11-24"
    )
    spent_by_cat = {b.category_id: b.spent for b in budgets}
    assert (
        spent_by_cat[seeded["categories"]["groceries"]]
        == GOLDEN["expected"]["customCycle_2026_10_25_to_2026_11_24"]["budgets"]["groceriesSpent"]["value"]
    )
    assert (
        spent_by_cat[seeded["categories"]["dining"]]
        == GOLDEN["expected"]["customCycle_2026_10_25_to_2026_11_24"]["budgets"]["diningSpent"]["value"]
    )

    # 4. Verify delete(add(x)) leaves balances and aggregates unchanged
    async with SessionLocal() as session:
        saved = await ledger_service.save_transaction(
            session,
            uid,
            TransactionSave(
                account_id=seeded["accounts"]["checking"],
                category_id=seeded["categories"]["groceries"],
                amount=12345,
                type="expense",
                date="2026-11-11",
                merchant="Temp Shop",
            ),
        )
    async with SessionLocal() as session:
        await ledger_service.delete_transaction(session, uid, saved.id)

    async with SessionLocal() as session:
        checking = (
            await session.execute(select(Account).where(Account.id == seeded["accounts"]["checking"]))
        ).scalar_one()
        assert checking.balance == GOLDEN["expected"]["endingBalances"]["checking"]["value"]

    xfer_group = uuid4()
    async with SessionLocal() as session:
        await ledger_service.create_transfer(
            session,
            uid,
            TransferSave(
                source_account_id=seeded["accounts"]["checking"],
                destination_account_id=seeded["accounts"]["savings"],
                amount=50000,
                date="2026-11-11",
                transfer_group_id=xfer_group,
            ),
        )
    async with SessionLocal() as session:
        xfer_leg = (
            await session.execute(
                select(Transaction).where(
                    Transaction.user_id == uid,
                    Transaction.transfer_group_id == xfer_group,
                )
            )
        ).scalars().first()
        assert xfer_leg is not None
    async with SessionLocal() as session:
        await ledger_service.delete_transaction(session, uid, xfer_leg.id)
    async with SessionLocal() as session:
        checking = (
            await session.execute(select(Account).where(Account.id == seeded["accounts"]["checking"]))
        ).scalar_one()
        savings = (
            await session.execute(select(Account).where(Account.id == seeded["accounts"]["savings"]))
        ).scalar_one()
        assert checking.balance == GOLDEN["expected"]["endingBalances"]["checking"]["value"]
        assert savings.balance == GOLDEN["expected"]["endingBalances"]["savings"]["value"]

    # 5. Verify report_service.get_report at 2026-11-24T15:00:00 (after 12:00 UTC) matches golden custom cycle
    monkeypatch.setattr(report_service, "utcnow", lambda: datetime(2026, 11, 24, 15, 0, 0))
    rep = await report_service.get_report(uid)
    cur_cycle = rep["yearlyData"][-1]
    assert round(cur_cycle["income"] * 100) == GOLDEN["expected"]["customCycle_2026_10_25_to_2026_11_24"]["income"]["value"]
    assert round(cur_cycle["expense"] * 100) == GOLDEN["expected"]["customCycle_2026_10_25_to_2026_11_24"]["expense"]["value"]
    assert cur_cycle["savingsRate"] == GOLDEN["expected"]["customCycle_2026_10_25_to_2026_11_24"]["savingsRatePct"]["value"]
    assert round(cur_cycle["netWorth"] * 100) == GOLDEN["expected"]["netWorth"]["netWorth"]["value"]


@pytest.mark.asyncio
async def test_plaid_initial_link_negates_credit_balance(pg_audit, monkeypatch):
    import base64
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    key_b64 = base64.b64encode(AESGCM.generate_key(bit_length=256)).decode()
    monkeypatch.setattr(plaid_service.settings, "plaid_token_encryption_key", key_b64)
    monkeypatch.setattr(
        plaid_service,
        "exchange_public_token",
        lambda _pt: asyncio.sleep(0, result={"accessToken": "access-sandbox-1", "itemId": "item-1"}),
    )
    monkeypatch.setattr(
        plaid_service,
        "get_accounts",
        lambda _at: asyncio.sleep(
            0,
            result=[{
                "account_id": "plaid-cc-1",
                "name": "Chase Sapphire",
                "type": "credit",
                "subtype": "credit card",
                "balances": {"current": 450.25},
            }],
        ),
    )

    async with SessionLocal() as session:
        await plaid_service.exchange_and_store_token(session, uid, "public-tok", "Chase", "ins_1")
        acc = (
            await session.execute(
                select(Account).where(Account.user_id == uid, Account.plaid_account_id == "plaid-cc-1")
            )
        ).scalar_one()
        assert acc.balance == -45025


@pytest.mark.asyncio
async def test_report_service_net_worth_liability_sign(pg_audit):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    async with SessionLocal() as session:
        async with session.begin():
            session.add(Account(user_id=uid, name="Cash", type="cash", balance=100000))
            # Positive balance in credit card account (allowed by saveAccount and initial Plaid link)
            session.add(Account(user_id=uid, name="Visa", type="credit", balance=40000))

    rep = await report_service.get_report(uid)
    # Assets 1000.00 - Debt 400.00 = 600.00
    assert round(rep["yearlyData"][-1]["netWorth"] * 100) == 60000

    async with SessionLocal() as session:
        bal_res = await ai_tools.execute_chat_tool(
            session,
            uid,
            "get_account_balances",
            {},
            currency="NPR",
            budget_cycle=None,
            privacy_ctx=ai_privacy.UserAiPrivacyContext(currency="NPR"),
        )
        assert bal_res["totalNetBalance"] == "NPR 600.00"


@pytest.mark.asyncio
async def test_report_service_category_rankings_includes_today_before_noon_utc(pg_audit, monkeypatch):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    fixed_now = datetime(2026, 11, 20, 6, 0, 0)  # 06:00 UTC = 11:45 Nepal time
    monkeypatch.setattr(report_service, "utcnow", lambda: fixed_now)

    async with SessionLocal() as session:
        async with session.begin():
            acc = Account(user_id=uid, name="Cash", type="cash", balance=100000)
            cat = Category(user_id=uid, name="Coffee", type="expense")
            session.add_all([acc, cat])
            await session.flush()
            session.add(
                Transaction(
                    user_id=uid,
                    account_id=acc.id,
                    category_id=cat.id,
                    type="expense",
                    amount=-5000,
                    date=datetime(2026, 11, 20, 12, 0, 0),  # Standard 12:00 UTC anchor for today
                    merchant="Cafe",
                    status="completed",
                )
            )

    rep = await report_service.get_report(uid)
    assert rep["keyMetrics"]["totalSpending"] == 50.0
    assert len(rep["categoryRankings"]) == 1  # Fails: categoryRankings is empty!


@pytest.mark.asyncio
async def test_ai_reports_budget_spent_beyond_top_5_categories(pg_audit):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    async with SessionLocal() as session:
        async with session.begin():
            acc = Account(user_id=uid, name="Bank", type="checking", balance=500000)
            session.add(acc)
            await session.flush()
            cats = []
            for i in range(6):
                c = Category(user_id=uid, name=f"Cat{i}", type="expense")
                session.add(c)
                cats.append(c)
            await session.flush()
            # Cat0..Cat4 have bigger spend; Cat5 has Rs. 100 spend and a Rs. 200 budget
            amounts = [-60000, -50000, -40000, -30000, -20000, -10000]
            for c, amt in zip(cats, amounts):
                session.add(
                    Transaction(
                        user_id=uid,
                        account_id=acc.id,
                        category_id=c.id,
                        type="expense",
                        amount=amt,
                        date=datetime(2026, 11, 10, 12, 0, 0),
                        merchant=c.name,
                        status="completed",
                    )
                )
            session.add(Budget(user_id=uid, category_id=cats[5].id, amount=20000, period="monthly"))

        metrics = await ai_reports._period_metrics(
            session, uid, datetime(2026, 11, 1).date(), datetime(2026, 11, 30).date()
        )
        cat5_budget = next(b for b in metrics["budgets"] if b["name"] == "Cat5")
        assert cat5_budget["spentAmount"] == 10000
        assert cat5_budget["budgetAmount"] == 20000

        # Quarterly (~90d) report scales monthly 20000 budget to 3 months (60000)
        q_metrics = await ai_reports._period_metrics(
            session, uid, datetime(2026, 9, 1).date(), datetime(2026, 11, 30).date()
        )
        q_cat5 = next(b for b in q_metrics["budgets"] if b["name"] == "Cat5")
        assert q_cat5["budgetAmount"] == 60000


@pytest.mark.asyncio
async def test_weekly_budget_scoped_to_week_not_full_month(pg_audit, monkeypatch):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    monkeypatch.setattr(budget_service, "utcnow", lambda: datetime(2026, 11, 20, 12, 0, 0))
    async with SessionLocal() as session:
        async with session.begin():
            acc = Account(user_id=uid, name="Bank", type="checking", balance=500000)
            cat = Category(user_id=uid, name="Coffee", type="expense")
            session.add_all([acc, cat])
            await session.flush()
            session.add(Budget(user_id=uid, category_id=cat.id, amount=5000, period="weekly"))
            session.add(
                Transaction(
                    user_id=uid,
                    account_id=acc.id,
                    category_id=cat.id,
                    type="expense",
                    amount=-4000,
                    date=datetime(2026, 11, 2, 12, 0, 0),
                    merchant="Week 1",
                    status="completed",
                )
            )
            session.add(
                Transaction(
                    user_id=uid,
                    account_id=acc.id,
                    category_id=cat.id,
                    type="expense",
                    amount=-4000,
                    date=datetime(2026, 11, 20, 12, 0, 0),
                    merchant="Week 3",
                    status="completed",
                )
            )

    budgets = await budget_service.list_budgets_with_spent(
        uid, start_date="2026-11-16", end_date="2026-11-30"
    )
    # Wait: if explicit dates cover Nov 16..30, Nov 2 isn't in range; test without explicit dates on Nov 2026
    budgets_default = await budget_service.list_budgets_with_spent(uid, start_date="2026-11-01", end_date="2026-11-30")
    # A weekly budget shouldn't be flagged against the full 30-day total without scaling or 7-day window
    assert budgets_default[0].spent == 4000


@pytest.mark.asyncio
async def test_ai_tools_category_share_pct_uses_total_expense_denominator(pg_audit):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    async with SessionLocal() as session:
        async with session.begin():
            acc = Account(user_id=uid, name="Bank", type="checking", balance=500000)
            c1 = Category(user_id=uid, name="Rent", type="expense")
            c2 = Category(user_id=uid, name="Food", type="expense")
            session.add_all([acc, c1, c2])
            await session.flush()
            session.add_all([
                Transaction(user_id=uid, account_id=acc.id, category_id=c1.id, type="expense", amount=-80000, date=datetime(2026, 11, 5, 12), merchant="L", status="completed"),
                Transaction(user_id=uid, account_id=acc.id, category_id=c2.id, type="expense", amount=-20000, date=datetime(2026, 11, 6, 12), merchant="F", status="completed"),
            ])

        res = await ai_tools.execute_chat_tool(
            session,
            uid,
            "get_spending_by_category",
            {"period_hint": "all_time", "limit": 1},
            currency="NPR",
            budget_cycle=None,
            privacy_ctx=ai_privacy.UserAiPrivacyContext(currency="NPR"),
        )
        # Rent is 80% of 100000 total, NOT 100.0%!
        assert res["categories"][0]["sharePct"] == "80.0%"


@pytest.mark.asyncio
async def test_ai_tools_ious_summary_does_not_sum_mixed_currencies(pg_audit):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    async with SessionLocal() as session:
        await iou_service.create_iou(
            session,
            uid,
            IouCreate(person_name="Bob", direction="lent", principal_minor=10000, currency="USD", date="2026-11-10"),
        )
        await iou_service.create_iou(
            session,
            uid,
            IouCreate(person_name="Sita", direction="lent", principal_minor=10000, currency="NPR", date="2026-11-10"),
        )
        res = await ai_tools.execute_chat_tool(
            session,
            uid,
            "get_ious_summary",
            {},
            currency="NPR",
            budget_cycle=None,
            privacy_ctx=ai_privacy.UserAiPrivacyContext(currency="NPR"),
        )
        assert res["totalOwedToYou"] == "NPR 13,600.00"
        assert len(res["byCurrency"]) == 2


@pytest.mark.asyncio
async def test_multicurrency_fx_historical_flows_vs_spot_net_worth(pg_audit, monkeypatch):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    created_fx_ids: list[UUID] = []
    try:
        async with SessionLocal() as session:
            async with session.begin():
                prof = (await session.execute(select(Profile).where(Profile.id == uid))).scalar_one()
                prof.currency = "NPR"
                prof.timezone = "UTC"
                prof.preferences = {"budgetCycle": {"cycleStartDay": 1, "shiftWeekendToFriday": False}}

                fx_oct = FxRate(
                    base_currency="USD",
                    quote_currency="NPR",
                    rate=Decimal("130.00000000"),
                    as_of_date=date_cls(2026, 10, 1),
                    source="test",
                )
                fx_nov = FxRate(
                    base_currency="USD",
                    quote_currency="NPR",
                    rate=Decimal("140.00000000"),
                    as_of_date=date_cls(2026, 11, 15),
                    source="test",
                )
                session.add_all([fx_oct, fx_nov])
                await session.flush()
                created_fx_ids.extend([fx_oct.id, fx_nov.id])

                a_npr = Account(user_id=uid, name="Bank NPR", type="checking", currency="NPR", balance=100000)
                a_usd = Account(user_id=uid, name="USD Wallet", type="checking", currency="USD", balance=10000)
                cat = Category(user_id=uid, name="Software", type="expense")
                session.add_all([a_npr, a_usd, cat])
                await session.flush()

                session.add(Budget(user_id=uid, category_id=cat.id, amount=500000, period="monthly"))
                session.add_all([
                    Transaction(
                        user_id=uid,
                        account_id=a_usd.id,
                        category_id=cat.id,
                        type="expense",
                        amount=-1000,  # $10.00 @ 130.0 = NPR 1,300.00 (130000 minor)
                        date=datetime(2026, 10, 20, 12, 0),
                        merchant="Cloud Oct",
                    ),
                    Transaction(
                        user_id=uid,
                        account_id=a_usd.id,
                        category_id=cat.id,
                        type="expense",
                        amount=-1000,  # $10.00 @ 140.0 = NPR 1,400.00 (140000 minor)
                        date=datetime(2026, 11, 20, 12, 0),
                        merchant="Cloud Nov",
                    ),
                ])
                npr_id, usd_id = a_npr.id, a_usd.id

        app_cache.invalidate_prefix("")
        monkeypatch.setattr(report_service, "utcnow", lambda: datetime(2026, 11, 25, 12, 0, 0))
        rep = await report_service.get_report(uid)
        # Spot Net Worth: 1000.00 NPR + 100.00 USD * 140.0 = 15,000.00 NPR
        assert rep["yearlyData"][-1]["netWorth"] == 15000.0
        # Historical rates preserved: Oct=1300.0, Nov=1400.0
        assert rep["yearlyData"][-2]["expense"] == 1300.0
        assert rep["yearlyData"][-1]["expense"] == 1400.0

        budgets = await budget_service.list_budgets_with_spent(
            uid, start_date="2026-11-01", end_date="2026-11-30"
        )
        assert budgets[0].spent == 140000

        aggs = await dashboard_service.get_dashboard_aggregates(uid)
        by_ym = {(m["year"], m["month"]): m for m in aggs["monthlyFlows"]}
        assert by_ym[(2026, 9)]["expenseCents"] == 130000
        assert by_ym[(2026, 10)]["expenseCents"] == 140000
        assert aggs["fxRates"]["USD"] == 140.0

        # Cross-currency transfer $10.00 USD -> Bank NPR at 140.0 (+140000 NPR) preserves Net Worth
        async with SessionLocal() as session:
            await ledger_service.create_transfer(
                session,
                uid,
                TransferSave(
                    source_account_id=usd_id,
                    destination_account_id=npr_id,
                    amount=1000,
                    date="2026-11-20",
                ),
            )
        async with SessionLocal() as session:
            usd_after = (await session.execute(select(Account).where(Account.id == usd_id))).scalar_one()
            npr_after = (await session.execute(select(Account).where(Account.id == npr_id))).scalar_one()
            assert usd_after.balance == 9000
            assert npr_after.balance == 240000

        # Cross-currency IOU: Lend $10.00 (1000 USD minor) from NPR account on 2026-11-20 (-140000 NPR minor)
        async with SessionLocal() as session:
            await iou_service.create_iou(
                session,
                uid,
                IouCreate(
                    person_name="Ramesh",
                    direction="lent",
                    principal_minor=1000,
                    currency="USD",
                    date="2026-11-20",
                    linked_account_id=npr_id,
                    record_cash_movement=True,
                ),
            )
        async with SessionLocal() as session:
            npr_after_iou = (await session.execute(select(Account).where(Account.id == npr_id))).scalar_one()
            assert npr_after_iou.balance == 100000
    finally:
        if created_fx_ids:
            async with SessionLocal() as session:
                async with session.begin():
                    await session.execute(
                        text("DELETE FROM fx_rates WHERE id = ANY(:ids)"),
                        {"ids": created_fx_ids},
                    )


@pytest.mark.asyncio
async def test_deleting_iou_repayment_transaction_reverts_iou_paid_status(pg_audit):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    async with SessionLocal() as session:
        async with session.begin():
            acc = Account(user_id=uid, name="Cash", type="cash", balance=100000)
            session.add(acc)
            await session.flush()
            acc_id = acc.id

        iou = await iou_service.create_iou(
            session,
            uid,
            IouCreate(
                person_name="Ram",
                direction="lent",
                principal_minor=20000,
                currency="NPR",
                date="2026-11-10",
                linked_account_id=acc_id,
                record_cash_movement=True,
            ),
        )
        paid_iou = await iou_service.record_payment(
            session,
            uid,
            iou.id,
            IouPaymentCreate(amount_minor=20000, account_id=acc_id, date="2026-11-15"),
        )
        assert paid_iou.status == "settled"
        pay_txn_id = paid_iou.payments[0].transaction_id

        # User deletes the repayment transaction directly from ledger
        await ledger_service.delete_transaction(session, uid, pay_txn_id)

        overview = await iou_service.list_overview(session, uid)
        reloaded = next(x for x in overview["ious"] if x.id == iou.id)
        assert reloaded.paid_minor == 0
        assert reloaded.status == "open"


@pytest.mark.asyncio
async def test_split_to_iou_net_spend_model_and_forgive_without_double_count(pg_audit, monkeypatch):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    async with SessionLocal() as session:
        async with session.begin():
            acc = Account(user_id=uid, name="Cash", type="checking", currency="NPR", balance=100000)
            cat = Category(user_id=uid, name="Dining", type="expense")
            session.add_all([acc, cat])
            await session.flush()
            session.add(Budget(user_id=uid, category_id=cat.id, amount=50000, period="monthly"))
            acc_id, cat_id = acc.id, cat.id

        dinner = await ledger_service.save_transaction(
            session,
            uid,
            TransactionSave(
                account_id=acc_id,
                category_id=cat_id,
                amount=30000,
                type="expense",
                date="2026-11-10",
                merchant="Group Dinner",
            ),
        )
        split_ious = await iou_service.convert_split_shares(
            session,
            uid,
            IouSplitConvertRequest(
                source_transaction_id=dinner.id,
                currency="NPR",
                date="2026-11-10",
                shares=[
                    IouSplitShareItem(person_name="Alice", amount_minor=10000),
                    IouSplitShareItem(person_name="Bob", amount_minor=10000),
                ],
            ),
        )

    app_cache.invalidate_prefix("")
    monkeypatch.setattr(report_service, "utcnow", lambda: datetime(2026, 11, 20, 12, 0, 0))
    # 6.B Net personal spend: 30000 dinner - (10000 Alice + 10000 Bob) = 10000
    aggs = await dashboard_service.get_dashboard_aggregates(uid)
    nov_agg = next(m for m in aggs["monthlyFlows"] if m["year"] == 2026 and m["month"] == 10)
    assert nov_agg["expenseCents"] == 10000

    budgets = await budget_service.list_budgets_with_spent(
        uid, start_date="2026-11-01", end_date="2026-11-30"
    )
    assert budgets[0].spent == 10000

    rep = await report_service.get_report(uid)
    assert rep["yearlyData"][-1]["expense"] == 100.0
    assert rep["categoryRankings"][0]["amount"] == 100.0

    async with SessionLocal() as session:
        summary = await ai_tools.execute_chat_tool(
            session,
            uid,
            "get_spending_summary",
            {"period_hint": "all_time"},
            currency="NPR",
            budget_cycle=None,
            privacy_ctx=ai_privacy.UserAiPrivacyContext(currency="NPR"),
        )
        assert summary["totalExpenses"] == "NPR 100.00"

    async with SessionLocal() as session:
        # Alice repays all 10000; Bob repays 3000 -> cash goes 70000 -> 83000, expense remains 10000
        await iou_service.record_payment(
            session, uid, split_ious[0].id, IouPaymentCreate(amount_minor=10000, account_id=acc_id, date="2026-11-12")
        )
        await iou_service.record_payment(
            session, uid, split_ious[1].id, IouPaymentCreate(amount_minor=3000, account_id=acc_id, date="2026-11-14")
        )
        # Forgive Bob's remaining 7000 bad debt as expense -> net Dining becomes 17000 (NO double count!)
        await iou_service.forgive_iou(
            session,
            uid,
            split_ious[1].id,
            IouForgiveRequest(convert_to_expense=True, account_id=acc_id, category_id=cat_id, date="2026-11-20"),
        )

    app_cache.invalidate_prefix("")
    budgets_after = await budget_service.list_budgets_with_spent(
        uid, start_date="2026-11-01", end_date="2026-11-30"
    )
    assert budgets_after[0].spent == 17000
    async with SessionLocal() as session:
        acc_after = (await session.execute(select(Account).where(Account.id == acc_id))).scalar_one()
        assert acc_after.balance == 83000


@pytest.mark.asyncio
async def test_ai_tools_exclude_expense_with_transfer_group_id(pg_audit):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    async with SessionLocal() as session:
        async with session.begin():
            acc = Account(user_id=uid, name="Bank", type="checking", balance=100000)
            cat = Category(user_id=uid, name="Transfers", type="expense")
            session.add_all([acc, cat])
            await session.flush()
            session.add(Budget(user_id=uid, category_id=cat.id, amount=50000, period="monthly"))
            session.add(
                Transaction(
                    user_id=uid,
                    account_id=acc.id,
                    category_id=cat.id,
                    type="expense",
                    amount=-50000,
                    date=datetime(2026, 11, 10, 12),
                    merchant="Grouped Leg",
                    transfer_group_id=uuid4(),
                    status="completed",
                )
            )
        res = await ai_tools.execute_chat_tool(
            session,
            uid,
            "get_spending_summary",
            {"period_hint": "all_time"},
            currency="NPR",
            budget_cycle=None,
            privacy_ctx=ai_privacy.UserAiPrivacyContext(currency="NPR"),
        )
        assert res["totalExpenses"] == "NPR 0.00"
    app_cache.invalidate_prefix("")
    rep = await report_service.get_report(uid)
    assert rep["categoryRankings"] == []
    budgets = await budget_service.list_budgets_with_spent(
        uid, start_date="2026-11-01", end_date="2026-11-30"
    )
    assert budgets[0].spent == 0


@pytest.mark.asyncio
async def test_forecasting_includes_uncategorized_expenses_in_spent_so_far(pg_audit, monkeypatch):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    monkeypatch.setattr(forecasting, "utcnow", lambda: datetime(2026, 11, 15, 12, 0, 0))
    async with SessionLocal() as session:
        async with session.begin():
            acc = Account(user_id=uid, name="Cash", type="cash", balance=100000)
            session.add(acc)
            await session.flush()
            cat = Category(user_id=uid, name="Food", type="expense")
            session.add(cat)
            await session.flush()
            session.add_all([
                Transaction(
                    user_id=uid,
                    account_id=acc.id,
                    category_id=None,
                    type="expense",
                    amount=-25000,
                    date=datetime(2026, 11, 10, 12, 0, 0),
                    merchant="Uncat",
                    status="completed",
                ),
                Transaction(
                    user_id=uid,
                    account_id=acc.id,
                    category_id=cat.id,
                    type="expense",
                    amount=-15000,
                    date=datetime(2026, 11, 11, 12, 0, 0),
                    merchant="Cafe",
                    status="completed",
                ),
            ])
        fc = await forecasting.get_forecast(session, uid)
        assert fc["pace"]["spentSoFar"] == 40000


@pytest.mark.asyncio
async def test_ai_tools_investment_portfolio_currency_consistency(pg_audit):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    async with SessionLocal() as session:
        async with session.begin():
            p = Portfolio(user_id=uid, name="Main")
            session.add(p)
            await session.flush()
            session.add(
                PortfolioHolding(
                    user_id=uid,
                    portfolio_id=p.id,
                    symbol="NABIL",
                    company_name="Nabil Bank",
                    quantity=10,
                    avg_buy_price=135000,
                    total_invested=1350000,
                )
            )
            # Add 15 smaller holdings so totalInvested includes rows beyond top-15 display slice
            for idx in range(15):
                session.add(
                    PortfolioHolding(
                        user_id=uid,
                        portfolio_id=p.id,
                        symbol=f"STK{idx}",
                        company_name=f"Stock {idx}",
                        quantity=1,
                        avg_buy_price=13500,
                        total_invested=13500,
                    )
                )
        res = await ai_tools.execute_chat_tool(
            session,
            uid,
            "get_investment_portfolio",
            {},
            currency="USD",
            budget_cycle=None,
            privacy_ctx=ai_privacy.UserAiPrivacyContext(currency="USD"),
        )
        # 135000 NPR paisa (NPR 1,350.00) / 135 = USD 10.00; 1350000 + 15*13500 = 1552500 NPR paisa -> USD 115.00
        assert res["holdings"][0]["avgBuyPrice"] == "USD 10.00"
        assert res["holdings"][0]["totalInvested"] == "USD 100.00"
        assert len(res["holdings"]) == 15
        assert res["totalInvested"] == "USD 115.00"


@pytest.mark.asyncio
async def test_cron_posts_overdue_occurrence_before_expiring_end_date(pg_audit):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    now = datetime(2026, 11, 20, 12, 0, 0)
    async with SessionLocal() as session:
        async with session.begin():
            acc = Account(user_id=uid, name="Bank", type="checking", balance=100000)
            session.add(acc)
            await session.flush()
            rec = RecurringTransaction(
                user_id=uid,
                account_id=acc.id,
                type="expense",
                amount=-10000,
                frequency="monthly",
                start_date=datetime(2026, 10, 15, 12),
                next_date=datetime(2026, 11, 15, 12),
                end_date=datetime(2026, 11, 18, 12),  # next_date <= end_date < now!
                status="active",
                merchant="Ending Sub",
            )
            session.add(rec)
            await session.flush()
            rec_id = rec.id
            acc_id = acc.id

        res = await cron_service._process_one(session, rec_id, now)
        assert res["status"] == "success"
        acc_after = (await session.execute(select(Account).where(Account.id == acc_id))).scalar_one()
        rec_after = (await session.execute(select(RecurringTransaction).where(RecurringTransaction.id == rec_id))).scalar_one()
        assert acc_after.balance == 90000
        assert rec_after.status == "paused"


@pytest.mark.asyncio
async def test_dashboard_aggregates_cover_category_and_account_beyond_150_rows(pg_audit):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    async with SessionLocal() as session:
        async with session.begin():
            a1 = Account(user_id=uid, name="Bank A", type="checking", balance=500000)
            a2 = Account(user_id=uid, name="Bank B", type="checking", balance=500000)
            c_food = Category(user_id=uid, name="Dining", type="expense")
            c_groc = Category(user_id=uid, name="Groceries", type="expense")
            session.add_all([a1, a2, c_food, c_groc])
            await session.flush()

            now = datetime.now(UTC).replace(tzinfo=None)
            cur_day = datetime(now.year, now.month, 10, 12, 0, 0)
            prev_month = 12 if now.month == 1 else now.month - 1
            prev_year = now.year - 1 if now.month == 1 else now.year
            prev_day = datetime(prev_year, prev_month, 10, 12, 0, 0)

            # Older prior-cycle transaction pushed past the 150-row slice
            session.add(
                Transaction(
                    user_id=uid,
                    account_id=a2.id,
                    category_id=c_groc.id,
                    type="expense",
                    amount=-75000,
                    date=prev_day,
                    merchant="Bulk Mart",
                )
            )
            # 155 newer Dining transactions on Bank A push Bulk Mart beyond LIMIT 150
            for i in range(155):
                session.add(
                    Transaction(
                        user_id=uid,
                        account_id=a1.id,
                        category_id=c_food.id,
                        type="expense",
                        amount=-1000,
                        date=cur_day + timedelta(minutes=i),
                        merchant="Cafe",
                    )
                )
            a1_id, a2_id, food_id, groc_id = str(a1.id), str(a2.id), str(c_food.id), str(c_groc.id)

    app_cache.invalidate_prefix("")
    data = await dashboard_service.get_dashboard_data(uid)
    assert len(data["transactions"]) == 150
    aggs = data["aggregates"]
    assert "dailyBreakdowns" in aggs
    assert "monthlyBreakdowns" in aggs
    prev_str = prev_day.strftime("%Y-%m-%d")
    groc_prev = sum(
        b["expenseCents"]
        for b in aggs["dailyBreakdowns"]
        if b["date"] == prev_str and b["categoryId"] == groc_id and b["accountId"] == a2_id
    )
    assert groc_prev == 75000
    food_cur = sum(
        b["expenseCents"]
        for b in aggs["monthlyBreakdowns"]
        if b["year"] == cur_day.year and b["month"] == cur_day.month - 1 and b["categoryId"] == food_id and b["accountId"] == a1_id
    )
    assert food_cur == 155000


@pytest.mark.asyncio
async def test_timezone_profile_sql_and_cycle_boundaries(pg_audit, monkeypatch):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    async with SessionLocal() as session:
        async with session.begin():
            prof = (await session.execute(select(Profile).where(Profile.id == uid))).scalar_one()
            prof.currency = "NPR"
            prof.timezone = "Asia/Kathmandu"
            prof.preferences = {"budgetCycle": {"cycleStartDay": 25, "shiftWeekendToFriday": False}}
            acc = Account(user_id=uid, name="Bank", type="checking", balance=500000)
            cat = Category(user_id=uid, name="Dining", type="expense")
            session.add_all([acc, cat])
            await session.flush()
            session.add(
                Budget(user_id=uid, category_id=cat.id, amount=50000, period="monthly")
            )
            # 2026-10-31T19:00:00 UTC == 2026-11-01 00:45:00 +05:45 (Kathmandu)
            session.add(
                Transaction(
                    user_id=uid,
                    account_id=acc.id,
                    category_id=cat.id,
                    type="expense",
                    amount=-12000,
                    date=datetime(2026, 10, 31, 19, 0, 0),
                    merchant="Midnight Momos",
                )
            )
            # 2026-11-24T19:00:00 UTC == 2026-11-25 00:45:00 +05:45 (rolls into cycle starting Nov 25!)
            session.add(
                Transaction(
                    user_id=uid,
                    account_id=acc.id,
                    category_id=cat.id,
                    type="expense",
                    amount=-30000,
                    date=datetime(2026, 11, 24, 19, 0, 0),
                    merchant="Cycle Boundary Tea",
                )
            )

    app_cache.invalidate_prefix("")
    aggs = await dashboard_service.get_dashboard_aggregates(uid)
    by_day = {d["date"]: d["expenseCents"] for d in aggs["dailyFlows"]}
    assert by_day.get("2026-11-01") == 12000
    assert by_day.get("2026-11-25") == 30000

    # At 2026-11-24T20:00:00 UTC, Kathmandu is already 2026-11-25 01:45 (+05:45) -> new cycle 2026-11-25..2026-12-24
    monkeypatch.setattr(budget_service, "utcnow", lambda: datetime(2026, 11, 24, 20, 0, 0))
    monkeypatch.setattr(report_service, "utcnow", lambda: datetime(2026, 11, 24, 20, 0, 0))
    budgets = await budget_service.list_budgets_with_spent(uid)
    assert budgets[0].spent == 30000

    rep = await report_service.get_report(uid)
    assert rep["yearlyData"][-1]["expense"] == 300.0

    # DST transition check in America/New_York (fall-back Sunday 2026-11-01)
    async with SessionLocal() as session:
        async with session.begin():
            prof = (await session.execute(select(Profile).where(Profile.id == uid))).scalar_one()
            prof.timezone = "America/New_York"
    app_cache.invalidate_prefix("")
    aggs_ny = await dashboard_service.get_dashboard_aggregates(uid)
    by_day_ny = {d["date"]: d["expenseCents"] for d in aggs_ny["dailyFlows"]}
    # 2026-10-31T19:00 UTC is 2026-10-31 15:00 EDT; 2026-11-24T19:00 UTC is 2026-11-24 14:00 EST
    assert by_day_ny.get("2026-10-31") == 12000
    assert by_day_ny.get("2026-11-24") == 30000


@pytest.mark.asyncio
async def test_save_transaction_with_recurring_id_advances_next_date(pg_audit):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    async with SessionLocal() as session:
        async with session.begin():
            acc = Account(user_id=uid, name="Bank", type="checking", balance=50000)
            session.add(acc)
            await session.flush()
            rec = RecurringTransaction(
                user_id=uid,
                account_id=acc.id,
                amount=-10000,
                type="expense",
                merchant="Internet",
                frequency="weekly",
                start_date=datetime(2026, 11, 1, 12, 0),
                next_date=datetime(2026, 11, 2, 12, 0),
                status="active",
            )
            session.add(rec)
            await session.flush()
            acc_id, rec_id = acc.id, rec.id

        saved = await ledger_service.save_transaction(
            session,
            uid,
            TransactionSave(
                account_id=acc_id,
                amount=10000,
                type="expense",
                merchant="Internet",
                date="2026-11-02",
                recurring_id=rec_id,
            ),
        )
        assert saved.recurring_id == rec_id
        reloaded_rec = (
            await session.execute(select(RecurringTransaction).where(RecurringTransaction.id == rec_id))
        ).scalar_one()
        assert reloaded_rec.next_date.date().isoformat() == "2026-11-09"


@pytest.mark.asyncio
async def test_dashboard_investment_flows_excludes_savings_accounts(pg_audit):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    async with SessionLocal() as session:
        async with session.begin():
            sav = Account(user_id=uid, name="Savings", type="savings", balance=500000)
            inv = Account(user_id=uid, name="Broker", type="investment", balance=300000)
            session.add_all([sav, inv])
            await session.flush()
            session.add_all([
                Transaction(
                    user_id=uid,
                    account_id=sav.id,
                    type="income",
                    amount=200000,
                    date=datetime(2026, 11, 10, 12),
                    merchant="Salary Save",
                    status="completed",
                ),
                Transaction(
                    user_id=uid,
                    account_id=inv.id,
                    type="income",
                    amount=50000,
                    date=datetime(2026, 11, 11, 12),
                    merchant="Dividend",
                    status="completed",
                ),
            ])
    app_cache.invalidate_prefix("")
    aggs = await dashboard_service.get_dashboard_aggregates(uid)
    assert aggs["investmentFlows"] == [
        {"year": 2026, "month": 10, "incomeCents": 50000, "expenseCents": 0}
    ]


@pytest.mark.asyncio
async def test_save_goal_syncs_status_on_target_change(pg_audit):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    async with SessionLocal() as session:
        await goal_service.save_goal(
            session,
            uid,
            {"name": "Laptop", "targetAmount": 100000, "currentAmount": 60000},
        )
        goal = (
            await session.execute(select(SavingsGoal).where(SavingsGoal.user_id == uid))
        ).scalar_one()
        assert goal.status == "active"
        goal_id = goal.id

    # Lowering target below current_amount auto-completes goal
    async with SessionLocal() as session:
        await goal_service.save_goal(
            session,
            uid,
            {"id": str(goal_id), "name": "Laptop", "targetAmount": 50000},
        )
        reloaded = (
            await session.execute(select(SavingsGoal).where(SavingsGoal.id == goal_id))
        ).scalar_one()
        assert reloaded.status == "completed"

    # Raising target above current_amount re-activates completed goal
    async with SessionLocal() as session:
        await goal_service.save_goal(
            session,
            uid,
            {"id": str(goal_id), "name": "Laptop", "targetAmount": 120000},
        )
        reopened = (
            await session.execute(select(SavingsGoal).where(SavingsGoal.id == goal_id))
        ).scalar_one()
        assert reopened.status == "active"


@pytest.mark.asyncio
async def test_export_archive_includes_presets_and_recurring_and_filtered_csv_unbounded(pg_audit):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    async with SessionLocal() as session:
        async with session.begin():
            acc_bhd = Account(user_id=uid, name="Bahrain Card", type="checking", currency="BHD", balance=10000)
            cat = Category(user_id=uid, name="Dining", type="expense")
            session.add_all([acc_bhd, cat])
            await session.flush()
            session.add(Preset(user_id=uid, label="Coffee Preset", type="expense", amount_minor=25000, currency="BHD", account_id=acc_bhd.id, category_id=cat.id))
            session.add(
                RecurringTransaction(
                    user_id=uid,
                    account_id=acc_bhd.id,
                    category_id=cat.id,
                    type="expense",
                    amount=-1000,
                    frequency="monthly",
                    start_date=datetime(2026, 11, 1, 12),
                    next_date=datetime(2026, 12, 1, 12),
                    status="active",
                    merchant="Club Sub",
                )
            )
            # Insert 105 transactions (>100 cap) including a 3-decimal BHD amount
            for i in range(105):
                session.add(
                    Transaction(
                        user_id=uid,
                        account_id=acc_bhd.id,
                        category_id=cat.id,
                        type="expense",
                        amount=-1234,  # BHD 1.234
                        date=datetime(2026, 11, (i % 28) + 1, 12),
                        merchant=f"Cafe {i}",
                        status="completed",
                    )
                )

        archive = await export_service.export_archive(session, uid, "audit@example.com")
        assert len(archive["data"]["presets"]) == 1
        assert len(archive["data"]["recurringTransactions"]) == 1

        csv_all = await export_service.export_transactions_csv(session, uid)
        data_lines = [ln for ln in csv_all.strip().splitlines()[1:] if ln]
        assert len(data_lines) == 105
        assert "-1.234" in csv_all

        csv_filtered = await export_service.export_transactions_csv(
            session, uid, q="Cafe 104", tx_type="expense", account_id=acc_bhd.id
        )
        filtered_lines = [ln for ln in csv_filtered.strip().splitlines()[1:] if ln]
        assert len(filtered_lines) == 1
        assert "Cafe 104" in filtered_lines[0]


@pytest.mark.asyncio
async def test_report_service_negative_savings_rate_decision_02(pg_audit, monkeypatch):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    async with SessionLocal() as session:
        async with session.begin():
            acc = Account(user_id=uid, name="Main", type="checking", balance=0)
            session.add(acc)
            await session.flush()
            session.add_all([
                Transaction(
                    user_id=uid,
                    account_id=acc.id,
                    type="income",
                    amount=100000,
                    date=datetime(2026, 10, 10, 12),
                    merchant="Pay",
                    status="completed",
                ),
                Transaction(
                    user_id=uid,
                    account_id=acc.id,
                    type="expense",
                    amount=-80000,
                    date=datetime(2026, 10, 11, 12),
                    merchant="Rent",
                    status="completed",
                ),
                Transaction(
                    user_id=uid,
                    account_id=acc.id,
                    type="income",
                    amount=100000,
                    date=datetime(2026, 11, 10, 12),
                    merchant="Pay",
                    status="completed",
                ),
                Transaction(
                    user_id=uid,
                    account_id=acc.id,
                    type="expense",
                    amount=-150000,
                    date=datetime(2026, 11, 11, 12),
                    merchant="Emergency",
                    status="completed",
                ),
            ])
    monkeypatch.setattr(report_service, "utcnow", lambda: datetime(2026, 11, 20, 12, 0, 0))
    rep = await report_service.get_report(uid)
    assert rep["keyMetrics"]["savingsRate"] == -50.0
    assert rep["keyMetrics"]["savingsRateTrend"] == -70.0


@pytest.mark.asyncio
async def test_same_day_transactions_deterministic_tiebreak(pg_audit):
    uid = pg_audit["uid"]
    SessionLocal = pg_audit["SessionLocal"]
    same_day = datetime(2026, 11, 15, 12, 0, 0)
    async with SessionLocal() as session:
        async with session.begin():
            acc = Account(user_id=uid, name="Main", type="checking", balance=0)
            session.add(acc)
            await session.flush()
            # Insert earlier-created tx first, then later-created tx; heap scan without tiebreak returns Early first
            tx_early = Transaction(
                user_id=uid,
                account_id=acc.id,
                type="expense",
                amount=-1000,
                date=same_day,
                created_at=datetime(2026, 11, 15, 8, 0, 0),
                merchant="Early",
                status="completed",
            )
            tx_late = Transaction(
                user_id=uid,
                account_id=acc.id,
                type="expense",
                amount=-2000,
                date=same_day,
                created_at=datetime(2026, 11, 15, 18, 0, 0),
                merchant="Late",
                status="completed",
            )
            session.add(tx_early)
            await session.flush()
            session.add(tx_late)

    async with SessionLocal() as session:
        listed = await ledger_service.list_transactions(session, uid, limit=10)
        assert [t.merchant for t in listed] == ["Late", "Early"]
        csv_text = await export_service.export_transactions_csv(session, uid)
        rows = [ln for ln in csv_text.strip().splitlines()[1:] if ln]
        assert rows[0].find("Late") != -1 and rows[1].find("Early") != -1
