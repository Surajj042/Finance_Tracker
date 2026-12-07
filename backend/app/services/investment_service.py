"""Investment service — parity port of investments/actions.ts (portfolios CRUD,
WAC buy/sell engine, holdings, watchlists) and the cron snapshot sync."""

from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import app_cache
from app.core.errors import NotFoundError, ValidationError
from app.models import (
    Account,
    Portfolio,
    PortfolioHolding,
    PortfolioSnapshot,
    PortfolioTransaction,
    Transaction,
    Watchlist,
    WatchlistItem,
)
from app.services.market import sharehub_service
from app.utils.jscompat import js_round
from app.utils.naive import utcnow
from app.utils.nepse_wac import (
    calculate_holding_after_sell,
    calculate_new_wac,
    calculate_realized_pnl,
    calculate_total_transaction_fees_paisa,
)


async def ensure_default_portfolio(session: AsyncSession, user_id: UUID) -> Portfolio:
    """Lazy-create the user's default portfolio (parity with ensureDefaultPortfolio)."""
    existing = (
        await session.execute(
            select(Portfolio).where(Portfolio.user_id == user_id).limit(1)
        )
    ).scalar_one_or_none()
    if existing:
        return existing

    created = Portfolio(
        user_id=user_id,
        name="Main Portfolio",
        description="Primary equity holdings on the Nepal Stock Exchange",
        is_default=True,
    )
    session.add(created)
    await session.commit()
    return created


async def list_portfolios(session: AsyncSession, user_id: UUID) -> list[Portfolio]:
    return list(
        (
            await session.execute(
                select(Portfolio)
                .where(Portfolio.user_id == user_id)
                .order_by(Portfolio.is_default.desc(), Portfolio.created_at.desc())
            )
        )
        .scalars()
        .all()
    )


async def save_portfolio(
    session: AsyncSession, user_id: UUID, data: dict
) -> Portfolio | None:
    """Upsert — mirrors createPortfolio/updatePortfolio (isDefault exclusive)."""
    name = (data.get("name") or "").strip()
    if not name:
        raise ValidationError("Portfolio name is required")
    is_default = bool(data.get("is_default"))
    raw_id = data.get("id")
    target_id: UUID | None = None
    if raw_id:
        try:
            target_id = UUID(str(raw_id))
        except (ValueError, AttributeError) as exc:
            raise ValidationError("Invalid portfolio ID") from exc

    async with session.begin():
        if is_default:
            await session.execute(
                update(Portfolio)
                .where(Portfolio.user_id == user_id)
                .values(is_default=False)
            )
        if target_id:
            result = await session.execute(
                update(Portfolio)
                .where(Portfolio.id == target_id, Portfolio.user_id == user_id)
                .values(
                    name=name,
                    description=(data.get("description") or "").strip() or None,
                    is_default=is_default,
                    updated_at=utcnow(),
                )
            )
            if result.rowcount == 0:
                raise NotFoundError("Portfolio not found or access denied")
            return None
        portfolio = Portfolio(
            user_id=user_id,
            name=name,
            description=(data.get("description") or "").strip() or None,
            is_default=is_default,
        )
        session.add(portfolio)
        await session.flush()
        return portfolio


async def delete_portfolio(session: AsyncSession, user_id: UUID, portfolio_id: UUID) -> None:
    from sqlalchemy import delete as sa_delete

    async with session.begin():
        result = await session.execute(
            sa_delete(Portfolio).where(
                Portfolio.id == portfolio_id, Portfolio.user_id == user_id
            )
        )
        if result.rowcount == 0:
            raise NotFoundError("Portfolio not found or access denied")


async def list_holdings(session: AsyncSession, user_id: UUID) -> list[PortfolioHolding]:
    return list(
        (
            await session.execute(
                select(PortfolioHolding).where(PortfolioHolding.user_id == user_id)
            )
        )
        .scalars()
        .all()
    )


def _is_liability_account(account_type: str | None) -> bool:
    t = (account_type or "").lower()
    return "credit" in t or "loan" in t or "liab" in t


async def record_stock_transaction(
    session: AsyncSession, user_id: UUID, data: dict
) -> dict:
    """Record buy, sell, or existing-share ('add') stock entries.

    Amounts arrive in paisa (minor units); SEBON fees are auto-calculated for
    buy/sell when omitted, while 'add' defaults fees to 0 and skips cash
    movement. When `account_id` is supplied on buy/sell, Account.balance and a
    linked ledger Transaction (type='investment_buy'|'investment_sell') update
    atomically in the same DB transaction.
    """
    raw_portfolio_id = data.get("portfolio_id")
    try:
        portfolio_id = UUID(str(raw_portfolio_id))
    except (ValueError, AttributeError) as exc:
        raise ValidationError("Invalid portfolio ID") from exc

    symbol = (data.get("symbol") or "").strip().upper()
    if not symbol:
        raise ValidationError("Stock symbol is required")
    tx_type = (data.get("type") or "").strip().lower()
    if tx_type not in ("buy", "sell", "add"):
        raise ValidationError("Transaction type must be 'buy', 'sell', or 'add'")
    quantity = int(data["quantity"])
    price_paisa = int(data["price"])
    fees_paisa = data.get("fees")
    broker = data.get("broker")
    notes = data.get("notes")

    account_id: UUID | None = None
    raw_account_id = data.get("account_id")
    if tx_type in ("buy", "sell") and raw_account_id:
        try:
            account_id = UUID(str(raw_account_id))
        except (ValueError, AttributeError) as exc:
            raise ValidationError("Invalid account ID") from exc

    if quantity <= 0 or price_paisa <= 0:
        raise ValidationError("Quantity and price must be greater than zero")

    gross_amount = quantity * price_paisa
    if fees_paisa is None:
        fees_paisa = 0 if tx_type == "add" else calculate_total_transaction_fees_paisa(gross_amount)

    stock_info = await sharehub_service.get_stock_by_symbol(symbol)
    company_name = stock_info["companyName"] if stock_info else f"{symbol} Limited"
    sector = stock_info["sector"] if stock_info else "General"

    async with session.begin():
        portfolio = (
            await session.execute(
                select(Portfolio).where(
                    Portfolio.id == portfolio_id, Portfolio.user_id == user_id
                )
            )
        ).scalar_one_or_none()
        if not portfolio:
            raise NotFoundError("Portfolio not found or access denied")

        account: Account | None = None
        if account_id is not None:
            account = (
                await session.execute(
                    select(Account)
                    .where(Account.id == account_id, Account.user_id == user_id)
                    .with_for_update()
                )
            ).scalar_one_or_none()
            if not account:
                raise NotFoundError("Account not found or access denied")
            if account.is_archived:
                raise ValidationError("Cannot use an archived account")

        holding = (
            await session.execute(
                select(PortfolioHolding)
                .where(
                    PortfolioHolding.portfolio_id == portfolio_id,
                    PortfolioHolding.symbol == symbol,
                    PortfolioHolding.user_id == user_id,
                )
                .with_for_update()
            )
        ).scalar_one_or_none()

        cash_delta = 0
        if tx_type in ("buy", "add"):
            total_cost = gross_amount + fees_paisa
            if tx_type == "buy":
                cash_delta = -total_cost
            if holding:
                holding_id = holding.id
                new_wac = calculate_new_wac(
                    holding.quantity, holding.avg_buy_price, quantity, price_paisa
                )
                new_quantity = holding.quantity + quantity
                holding.quantity = new_quantity
                holding.avg_buy_price = new_wac
                holding.total_invested = new_quantity * new_wac
                holding.broker = broker or holding.broker
                holding.notes = notes or holding.notes
                holding.updated_at = utcnow()
            else:
                new_holding = PortfolioHolding(
                    portfolio_id=portfolio_id,
                    user_id=user_id,
                    symbol=symbol,
                    company_name=company_name,
                    sector=sector,
                    quantity=quantity,
                    avg_buy_price=price_paisa,
                    total_invested=quantity * price_paisa,
                    broker=broker,
                    notes=notes,
                )
                session.add(new_holding)
                await session.flush()
                holding_id = new_holding.id

            session.add(
                PortfolioTransaction(
                    holding_id=holding_id,
                    portfolio_id=portfolio_id,
                    user_id=user_id,
                    type=tx_type,
                    symbol=symbol,
                    quantity=quantity,
                    price=price_paisa,
                    fees=fees_paisa,
                    total_amount=total_cost,
                    realized_pnl=0,
                    notes=notes,
                )
            )
        else:  # sell
            if not holding or holding.quantity < quantity:
                available = holding.quantity if holding else 0
                raise ValidationError(
                    f"Insufficient shares to execute sell. Available: {available}"
                )

            net_proceeds = gross_amount - fees_paisa
            cash_delta = net_proceeds
            realized = calculate_realized_pnl(
                quantity, price_paisa, holding.avg_buy_price, fees_paisa
            )
            after = calculate_holding_after_sell(
                holding.quantity, holding.avg_buy_price, quantity
            )

            if after.remaining_qty == 0:
                holding_id = None
                await session.delete(holding)
            else:
                holding_id = holding.id
                holding.quantity = after.remaining_qty
                holding.total_invested = after.remaining_qty * after.wac_paisa
                holding.updated_at = utcnow()

            session.add(
                PortfolioTransaction(
                    holding_id=holding_id,
                    portfolio_id=portfolio_id,
                    user_id=user_id,
                    type="sell",
                    symbol=symbol,
                    quantity=quantity,
                    price=price_paisa,
                    fees=fees_paisa,
                    total_amount=net_proceeds,
                    realized_pnl=realized,
                    notes=notes,
                )
            )

        if account is not None and cash_delta != 0:
            projected_balance = account.balance + cash_delta
            if cash_delta < 0:
                if not _is_liability_account(account.type) and projected_balance < 0:
                    raise ValidationError(f"Insufficient balance in {account.name}")
                if (
                    _is_liability_account(account.type)
                    and account.credit_limit is not None
                    and abs(projected_balance) > account.credit_limit
                ):
                    raise ValidationError(f"Credit limit exceeded on {account.name}")

            await session.execute(
                update(Account)
                .where(Account.id == account.id)
                .values(balance=Account.balance + cash_delta, updated_at=utcnow())
            )
            ledger_type = "investment_buy" if tx_type == "buy" else "investment_sell"
            action_word = "Bought" if tx_type == "buy" else "Sold"
            session.add(
                Transaction(
                    user_id=user_id,
                    account_id=account.id,
                    category_id=None,
                    amount=cash_delta,
                    type=ledger_type,
                    merchant=f"{action_word} {quantity} {symbol}",
                    date=utcnow(),
                    notes=notes,
                    status="completed",
                )
            )

    if account_id is not None:
        app_cache.invalidate(f"accounts:{user_id}")
    app_cache.invalidate(f"dashboard:{user_id}")
    return {"success": True}


async def delete_holding(session: AsyncSession, user_id: UUID, holding_id: UUID) -> None:
    from sqlalchemy import delete as sa_delete

    async with session.begin():
        result = await session.execute(
            sa_delete(PortfolioHolding).where(
                PortfolioHolding.id == holding_id, PortfolioHolding.user_id == user_id
            )
        )
        if result.rowcount == 0:
            raise NotFoundError("Holding not found or access denied")

    app_cache.invalidate(f"dashboard:{user_id}")


# ---------- Watchlists ----------

async def list_watchlists(session: AsyncSession, user_id: UUID) -> list[Watchlist]:
    return list(
        (
            await session.execute(
                select(Watchlist)
                .where(Watchlist.user_id == user_id)
                .order_by(Watchlist.created_at)
            )
        )
        .scalars()
        .all()
    )


async def list_watchlist_items(session: AsyncSession, user_id: UUID) -> list[WatchlistItem]:
    return list(
        (
            await session.execute(
                select(WatchlistItem)
                .where(WatchlistItem.user_id == user_id)
                .order_by(WatchlistItem.added_at)
            )
        )
        .scalars()
        .all()
    )


async def create_watchlist(session: AsyncSession, user_id: UUID, data: dict) -> Watchlist:
    name = (data.get("name") or "").strip()
    if not name:
        raise ValidationError("Watchlist name is required")

    async with session.begin():
        watchlist = Watchlist(
            user_id=user_id,
            name=name,
            description=(data.get("description") or "").strip() or None,
        )
        session.add(watchlist)
        await session.flush()
    return watchlist


async def delete_watchlist(session: AsyncSession, user_id: UUID, watchlist_id: UUID) -> None:
    from sqlalchemy import delete as sa_delete

    async with session.begin():
        result = await session.execute(
            sa_delete(Watchlist).where(
                Watchlist.id == watchlist_id, Watchlist.user_id == user_id
            )
        )
        if result.rowcount == 0:
            raise NotFoundError("Watchlist not found or access denied")


async def add_watchlist_item(
    session: AsyncSession, user_id: UUID, watchlist_id: UUID, symbol: str
) -> dict:
    clean = (symbol or "").strip().upper()
    if not clean:
        raise ValidationError("Symbol is required")

    stock_info = await sharehub_service.get_stock_by_symbol(clean)

    async with session.begin():
        watchlist = (
            await session.execute(
                select(Watchlist).where(
                    Watchlist.id == watchlist_id, Watchlist.user_id == user_id
                )
            )
        ).scalar_one_or_none()
        if not watchlist:
            raise NotFoundError("Watchlist not found")

        existing = (
            await session.execute(
                select(WatchlistItem).where(
                    WatchlistItem.watchlist_id == watchlist_id,
                    WatchlistItem.symbol == clean,
                    WatchlistItem.user_id == user_id,
                )
            )
        ).scalar_one_or_none()

        if not existing:
            session.add(
                WatchlistItem(
                    watchlist_id=watchlist_id,
                    user_id=user_id,
                    symbol=clean,
                    company_name=stock_info["companyName"] if stock_info else clean,
                    sector=stock_info["sector"] if stock_info else "General",
                )
            )
    return {"success": True}


async def remove_watchlist_item(session: AsyncSession, user_id: UUID, item_id: UUID) -> None:
    from sqlalchemy import delete as sa_delete

    async with session.begin():
        result = await session.execute(
            sa_delete(WatchlistItem).where(
                WatchlistItem.id == item_id, WatchlistItem.user_id == user_id
            )
        )
        if result.rowcount == 0:
            raise NotFoundError("Watchlist item not found or access denied")


# ---------- Cron: daily snapshot sync (parity port of /api/cron/sync-nepse) ----------

async def sync_nepse_snapshots(session: AsyncSession) -> dict:
    stocks = await sharehub_service.get_all_stock_prices()
    price_map = {s["symbol"].upper(): js_round(s["ltp"] * 100) for s in stocks}  # paisa

    now = utcnow()
    snapshot_date = datetime(now.year, now.month, now.day)  # one per portfolio per UTC day
    recorded = 0

    async with session.begin():
        portfolios = (
            (await session.execute(select(Portfolio))).scalars().all()
        )
        for portfolio in portfolios:
            holdings = (
                (
                    await session.execute(
                        select(PortfolioHolding).where(
                            PortfolioHolding.portfolio_id == portfolio.id
                        )
                    )
                )
                .scalars()
                .all()
            )
            total_invested = sum(h.quantity * h.avg_buy_price for h in holdings)
            current_value = sum(
                h.quantity * price_map.get(h.symbol.upper(), h.avg_buy_price)
                for h in holdings
            )
            unrealized = current_value - total_invested

            existing = (
                await session.execute(
                    select(PortfolioSnapshot).where(
                        PortfolioSnapshot.portfolio_id == portfolio.id,
                        PortfolioSnapshot.date == snapshot_date,
                    )
                )
            ).scalar_one_or_none()

            if not existing:
                session.add(
                    PortfolioSnapshot(
                        portfolio_id=portfolio.id,
                        user_id=portfolio.user_id,
                        date=snapshot_date,
                        total_invested=total_invested,
                        current_value=current_value,
                        unrealized_pnl=unrealized,
                        realized_pnl=0,
                    )
                )
                recorded += 1

    return {"success": True, "snapshotsRecorded": recorded}


def utc_today() -> datetime:
    now = datetime.now(UTC)
    return datetime(now.year, now.month, now.day)
