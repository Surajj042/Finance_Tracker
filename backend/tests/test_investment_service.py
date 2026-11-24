"""Tests for investment_service (transaction validation, UUID parsing, session handling)."""

from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest

from app.core.errors import NotFoundError, ValidationError
from app.models import Portfolio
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
