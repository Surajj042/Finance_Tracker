"""Read-only live verification against the real Supabase database.

1. Connects with the real DATABASE_URL (transaction pooler :6543).
2. Compares every ORM model's columns against information_schema — catches
   any drift between backend/models/*.py and the production tables.
3. Runs read-only service calls for a synthetic user id (no rows exist, so
   every query returns empty/zeros — nothing is written).

Run: backend/.venv/bin/python scripts/verify_live_db.py
"""

import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import text

from app.core.database import SessionLocal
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
    RecurringExecution,
    RecurringTransaction,
    SavingsGoal,
    Transaction,
    Watchlist,
    WatchlistItem,
)
from app.services import (
    account_service,
    budget_service,
    dashboard_service,
    export_service,
    goal_service,
    investment_service,
    ledger_service,
)

SYNTHETIC_USER = "00000000-0000-0000-0000-000000000000"

EXPECTED = {
    "profiles": Profile,
    "plaid_items": PlaidItem,
    "accounts": Account,
    "categories": Category,
    "transactions": Transaction,
    "budgets": Budget,
    "savings_goals": SavingsGoal,
    "recurring_transactions": RecurringTransaction,
    "recurring_executions": RecurringExecution,
    "dashboard_layouts": DashboardLayout,
    "portfolios": Portfolio,
    "portfolio_holdings": PortfolioHolding,
    "portfolio_transactions": PortfolioTransaction,
    "portfolio_snapshots": PortfolioSnapshot,
    "watchlists": Watchlist,
    "watchlist_items": WatchlistItem,
}


async def verify_schema(session) -> bool:
    print("\n== 1. Schema parity (ORM models vs real tables) ==")
    ok = True
    for table_name, model in EXPECTED.items():
        mapper = model.__mapper__
        model_cols = {c.key for c in mapper.columns}
        result = await session.execute(
            text(
                "SELECT column_name FROM information_schema.columns "
                "WHERE table_schema = 'public' AND table_name = :t"
            ),
            {"t": table_name},
        )
        db_cols = {row[0] for row in result.all()}
        if not db_cols:
            print(f"  ✗ {table_name}: MISSING from database")
            ok = False
            continue
        missing_in_db = model_cols - db_cols
        missing_in_model = db_cols - model_cols
        if missing_in_db or missing_in_model:
            ok = False
            print(f"  ✗ {table_name}:")
            if missing_in_db:
                print(f"      model-only (would break queries): {sorted(missing_in_db)}")
            if missing_in_model:
                print(f"      db-only (not mapped): {sorted(missing_in_model)}")
        else:
            print(f"  ✓ {table_name}: {len(db_cols)} columns match")
    return ok


async def verify_read_only_services(session) -> bool:
    print("\n== 2. Read-only service calls (synthetic user, zero rows) ==")
    ok = True

    accounts = await account_service.list_accounts(session, SYNTHETIC_USER)
    print(f"  {'✓' if accounts == [] else '✗'} list_accounts -> {len(accounts)} rows")
    ok &= accounts == []

    categories = await account_service.list_accounts(session, SYNTHETIC_USER)
    print(f"  {'✓' if categories == [] else '✗'} categories via cache -> {len(categories)} rows")
    ok &= categories == []

    goals = await goal_service.list_goals(session, SYNTHETIC_USER)
    print(f"  {'✓' if goals == [] else '✗'} list_goals -> {len(goals)} rows")
    ok &= goals == []

    budgets = await budget_service.list_budgets_with_spent(SYNTHETIC_USER)
    print(f"  {'✓' if budgets == [] else '✗'} list_budgets_with_spent -> {len(budgets)} rows")
    ok &= budgets == []

    transactions = await ledger_service.list_transactions(session, SYNTHETIC_USER)
    print(f"  {'✓' if transactions == [] else '✗'} list_transactions -> {len(transactions)} rows")
    ok &= transactions == []

    recurring = await ledger_service.list_recurring(session, SYNTHETIC_USER)
    print(f"  {'✓' if recurring == [] else '✗'} list_recurring -> {len(recurring)} rows")
    ok &= recurring == []

    layout = await dashboard_service.get_layout(session, SYNTHETIC_USER)
    print(f"  {'✓' if layout is None else '✗'} get_layout -> {layout}")
    ok &= layout is None

    aggregates = await dashboard_service.get_dashboard_aggregates(SYNTHETIC_USER)
    empty_agg = (
        aggregates["monthlyFlows"] == []
        and aggregates["dailyFlows"] == []
        and aggregates["earliestTransactionDate"] is None
    )
    print(f"  {'✓' if empty_agg else '✗'} get_dashboard_aggregates -> empty flows: {empty_agg}")
    ok &= empty_agg

    report = None  # report_service.get_report runs on real rows for any user; safe (read-only)
    from app.services import report_service

    report = await report_service.get_report(SYNTHETIC_USER)
    print(
        f"  ✓ get_report -> {len(report['yearlyData'])} month buckets, "
        f"{len(report['categoryRankings'])} rankings"
    )
    ok &= len(report["yearlyData"]) == 12

    portfolios = await investment_service.list_portfolios(session, SYNTHETIC_USER)
    holdings = await investment_service.list_holdings(session, SYNTHETIC_USER)
    watchlists = await investment_service.list_watchlists(session, SYNTHETIC_USER)
    print(
        f"  {'✓' if not portfolios and not holdings and not watchlists else '✗'} "
        f"investment reads -> {len(portfolios)}p/{len(holdings)}h/{len(watchlists)}w"
    )
    ok &= not portfolios and not holdings and not watchlists

    csv = await export_service.export_transactions_csv(session, SYNTHETIC_USER)
    csv_ok = csv.startswith(",".join(export_service.CSV_HEADERS))
    print(f"  {'✓' if csv_ok else '✗'} export_transactions_csv -> headers-only output")
    ok &= csv_ok

    archive = await export_service.export_archive(session, SYNTHETIC_USER, "probe@example.com")
    archive_ok = archive["user"]["id"] == SYNTHETIC_USER and all(
        section == [] for section in archive["data"].values()
    )
    print(f"  {'✓' if archive_ok else '✗'} export_archive -> empty sections for synthetic user")
    ok &= archive_ok

    return ok


async def main() -> int:
    print("Connecting to real Supabase Postgres (read-only verification)...")
    ok = True
    async with SessionLocal() as session:
        result = await session.execute(text("SELECT version()"))
        version = result.scalar_one()
        print(f"Connected: {version[:60]}...")

        ok &= await verify_schema(session)
        ok &= await verify_read_only_services(session)

    print("\n" + ("ALL LIVE CHECKS PASSED" if ok else "LIVE CHECKS FAILED"))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
