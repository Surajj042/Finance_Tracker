"""Tests for investment_service (transaction validation, UUID parsing, session handling)."""

from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest

from app.core.errors import NotFoundError, ValidationError
from app.models import Account, Portfolio, PortfolioHolding, PortfolioTransaction, Transaction
from app.services import investment_service


def _make_mock_session():
    session = AsyncMock()
    session.add = MagicMock()
    session.begin = MagicMock()
    session.begin.return_value.__aenter__.return_value = None
    session.begin.return_value.__aexit__.return_value = False
    return session


@pytest.mark.asyncio
async def test_record_stock_transaction_invalid_uuid():
    session = _make_mock_session()
    user_id = uuid4()
    with pytest.raises(ValidationError, match="Invalid portfolio ID"):
        await investment_service.record_stock_transaction(
            session,
            user_id,
            {
                "portfolio_id": "not-a-valid-uuid",
                "symbol": "NABIL",
                "type": "buy",
                "quantity": 10,
                "price": 50000,
            },
        )


@pytest.mark.asyncio
async def test_record_stock_transaction_invalid_quantity_price():
    session = _make_mock_session()
    user_id = uuid4()
    portfolio_id = str(uuid4())

    with pytest.raises(ValidationError, match="greater than zero"):
        await investment_service.record_stock_transaction(
            session,
            user_id,
            {
                "portfolio_id": portfolio_id,
                "symbol": "NABIL",
                "type": "buy",
                "quantity": 0,
                "price": 50000,
            },
        )


@pytest.mark.asyncio
async def test_record_stock_transaction_not_found_portfolio():
    session = _make_mock_session()

    # Return None for portfolio select
    mock_result = MagicMock()
    mock_result.scalar_one_or_none.return_value = None
    session.execute.return_value = mock_result

    user_id = uuid4()
    portfolio_id = str(uuid4())

    with pytest.raises(NotFoundError, match="Portfolio not found or access denied"):
        await investment_service.record_stock_transaction(
            session,
            user_id,
            {
                "portfolio_id": portfolio_id,
                "symbol": "NABIL",
                "type": "buy",
                "quantity": 10,
                "price": 50000,
            },
        )


@pytest.mark.asyncio
async def test_record_stock_transaction_buy_success():
    session = _make_mock_session()

    user_id = uuid4()
    portfolio_id = uuid4()
    fake_portfolio = Portfolio(id=portfolio_id, user_id=user_id, name="Test")

    # Mock execute return values: 1st call for portfolio, 2nd call for holding
    port_result = MagicMock()
    port_result.scalar_one_or_none.return_value = fake_portfolio

    holding_result = MagicMock()
    holding_result.scalar_one_or_none.return_value = None

    session.execute.side_effect = [port_result, holding_result]

    result = await investment_service.record_stock_transaction(
        session,
        user_id,
        {
            "portfolio_id": str(portfolio_id),
            "symbol": "NABIL",
            "type": "buy",
            "quantity": 10,
            "price": 50000,
            "fees": 1200,
        },
    )

    assert result == {"success": True}
    assert session.add.call_count == 2  # new holding + transaction


@pytest.mark.asyncio
async def test_ensure_default_portfolio_creates_when_missing():
    session = _make_mock_session()
    mock_result = MagicMock()
    mock_result.scalar_one_or_none.return_value = None
    session.execute.return_value = mock_result

    user_id = uuid4()
    portfolio = await investment_service.ensure_default_portfolio(session, user_id)

    assert portfolio.user_id == user_id
    assert portfolio.name == "Main Portfolio"
    assert portfolio.is_default is True
    session.add.assert_called_once()
    session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_record_stock_transaction_buy_deducts_account_and_logs_ledger():
    session = _make_mock_session()
    user_id = uuid4()
    portfolio_id = uuid4()
    account_id = uuid4()

    fake_portfolio = Portfolio(id=portfolio_id, user_id=user_id, name="Main")
    fake_account = Account(
        id=account_id,
        user_id=user_id,
        name="eSewa",
        type="cash",
        balance=1_000_000,
        is_archived=False,
    )

    port_result = MagicMock()
    port_result.scalar_one_or_none.return_value = fake_portfolio
    acc_result = MagicMock()
    acc_result.scalar_one_or_none.return_value = fake_account
    holding_result = MagicMock()
    holding_result.scalar_one_or_none.return_value = None
    update_result = MagicMock()

    session.execute.side_effect = [port_result, acc_result, holding_result, update_result]

    result = await investment_service.record_stock_transaction(
        session,
        user_id,
        {
            "portfolio_id": str(portfolio_id),
            "account_id": str(account_id),
            "symbol": "NABIL",
            "type": "buy",
            "quantity": 10,
            "price": 50000,
            "fees": 2500,
        },
    )

    assert result == {"success": True}
    added = [call.args[0] for call in session.add.call_args_list]
    ledger_tx = next(obj for obj in added if isinstance(obj, Transaction))
    assert ledger_tx.type == "investment_buy"
    assert ledger_tx.amount == -(10 * 50000 + 2500)
    assert ledger_tx.account_id == account_id
    assert ledger_tx.merchant == "Bought 10 NABIL"


@pytest.mark.asyncio
async def test_record_stock_transaction_sell_credits_account_and_logs_ledger():
    session = _make_mock_session()
    user_id = uuid4()
    portfolio_id = uuid4()
    account_id = uuid4()

    fake_portfolio = Portfolio(id=portfolio_id, user_id=user_id, name="Main")
    fake_account = Account(
        id=account_id,
        user_id=user_id,
        name="NIC Asia",
        type="checking",
        balance=500_000,
        is_archived=False,
    )
    fake_holding = PortfolioHolding(
        id=uuid4(),
        portfolio_id=portfolio_id,
        user_id=user_id,
        symbol="NABIL",
        company_name="Nabil Bank",
        quantity=20,
        avg_buy_price=40000,
        total_invested=800_000,
    )

    port_result = MagicMock()
    port_result.scalar_one_or_none.return_value = fake_portfolio
    acc_result = MagicMock()
    acc_result.scalar_one_or_none.return_value = fake_account
    holding_result = MagicMock()
    holding_result.scalar_one_or_none.return_value = fake_holding
    update_result = MagicMock()

    session.execute.side_effect = [port_result, acc_result, holding_result, update_result]

    result = await investment_service.record_stock_transaction(
        session,
        user_id,
        {
            "portfolio_id": str(portfolio_id),
            "account_id": str(account_id),
            "symbol": "NABIL",
            "type": "sell",
            "quantity": 10,
            "price": 50000,
            "fees": 2500,
        },
    )

    assert result == {"success": True}
    assert fake_holding.quantity == 10
    added = [call.args[0] for call in session.add.call_args_list]
    ledger_tx = next(obj for obj in added if isinstance(obj, Transaction))
    assert ledger_tx.type == "investment_sell"
    assert ledger_tx.amount == (10 * 50000 - 2500)
    assert ledger_tx.merchant == "Sold 10 NABIL"


@pytest.mark.asyncio
async def test_record_stock_transaction_add_existing_skips_account_and_fees():
    session = _make_mock_session()
    user_id = uuid4()
    portfolio_id = uuid4()
    fake_portfolio = Portfolio(id=portfolio_id, user_id=user_id, name="Main")

    port_result = MagicMock()
    port_result.scalar_one_or_none.return_value = fake_portfolio
    holding_result = MagicMock()
    holding_result.scalar_one_or_none.return_value = None

    session.execute.side_effect = [port_result, holding_result]

    result = await investment_service.record_stock_transaction(
        session,
        user_id,
        {
            "portfolio_id": str(portfolio_id),
            "symbol": "HDL",
            "type": "add",
            "quantity": 25,
            "price": 120000,
        },
    )

    assert result == {"success": True}
    added = [call.args[0] for call in session.add.call_args_list]
    assert not any(isinstance(obj, Transaction) for obj in added)
    ptx = next(obj for obj in added if isinstance(obj, PortfolioTransaction))
    assert ptx.type == "add"
    assert ptx.fees == 0
    assert ptx.total_amount == 25 * 120000


@pytest.mark.asyncio
async def test_record_stock_transaction_buy_rejects_negative_balance():
    session = _make_mock_session()
    user_id = uuid4()
    portfolio_id = uuid4()
    account_id = uuid4()

    fake_portfolio = Portfolio(id=portfolio_id, user_id=user_id, name="Main")
    fake_account = Account(
        id=account_id,
        user_id=user_id,
        name="eSewa",
        type="cash",
        balance=100_000,  # Rs. 1,000
        is_archived=False,
    )

    port_result = MagicMock()
    port_result.scalar_one_or_none.return_value = fake_portfolio
    acc_result = MagicMock()
    acc_result.scalar_one_or_none.return_value = fake_account
    holding_result = MagicMock()
    holding_result.scalar_one_or_none.return_value = None

    session.execute.side_effect = [port_result, acc_result, holding_result]

    with pytest.raises(ValidationError, match="Insufficient balance in eSewa"):
        await investment_service.record_stock_transaction(
            session,
            user_id,
            {
                "portfolio_id": str(portfolio_id),
                "account_id": str(account_id),
                "symbol": "NABIL",
                "type": "buy",
                "quantity": 10,
                "price": 50000,  # Rs. 5,000 > Rs. 1,000
                "fees": 2500,
            },
        )


@pytest.mark.asyncio
async def test_sync_nepse_snapshots_half_away_and_invested_consistency(monkeypatch):
    session = _make_mock_session()
    user_id = uuid4()
    portfolio_id = uuid4()

    fake_portfolio = Portfolio(id=portfolio_id, user_id=user_id, name="Main")
    # Intentional stale total_invested to ensure snapshot uses quantity * avg_buy_price = 10 * 5000 = 50000
    fake_holding = PortfolioHolding(
        id=uuid4(),
        portfolio_id=portfolio_id,
        user_id=user_id,
        symbol="NABIL",
        company_name="Nabil Bank",
        quantity=10,
        avg_buy_price=5000,
        total_invested=49000,
    )

    p_res = MagicMock()
    p_res.scalars.return_value.all.return_value = [fake_portfolio]
    h_res = MagicMock()
    h_res.scalars.return_value.all.return_value = [fake_holding]
    ex_res = MagicMock()
    ex_res.scalar_one_or_none.return_value = None
    session.execute.side_effect = [p_res, h_res, ex_res]

    monkeypatch.setattr(
        investment_service.sharehub_service,
        "get_all_stock_prices",
        AsyncMock(return_value=[{"symbol": "NABIL", "ltp": 100.005}]),  # 100.005 * 100 = 10001 (half-away)
    )
    out = await investment_service.sync_nepse_snapshots(session)

    assert out == {"success": True, "snapshotsRecorded": 1}
    snap = session.add.call_args_list[0].args[0]
    assert snap.total_invested == 50000
    assert snap.current_value == 100010
    assert snap.unrealized_pnl == 50010
