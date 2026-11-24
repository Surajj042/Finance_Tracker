import pytest
from datetime import datetime
from unittest.mock import AsyncMock, patch
from uuid import uuid4

from app.models import Account, Category, Transaction
from app.services import report_service


@pytest.mark.asyncio
async def test_get_report_backward_net_worth_reconstruction():
    user_id = uuid4()

    # Mock accounts: current net worth is $5,528.16 (552816 minor units)
    mock_account = Account(
        id=uuid4(),
        user_id=user_id,
        name="Main Account",
        balance=552816,
        is_archived=False,
    )

    # Mock transactions: only November has transactions:
    # Income: $2,100.00 (210000 minor units)
    # Expense: $8,273.45 (827345 minor units)
    # Net cash flow = -$6,173.45 (-617345 minor units)
    now = datetime.now()
    tx_income = Transaction(
        id=uuid4(),
        user_id=user_id,
        amount=210000,
        type="income",
        date=datetime(now.year, now.month, 15),
        category_id=None,
        transfer_group_id=None,
    )
    tx_expense = Transaction(
        id=uuid4(),
        user_id=user_id,
        amount=-827345,
        type="expense",
        date=datetime(now.year, now.month, 16),
        category_id=None,
        transfer_group_id=None,
    )

    async def mock_read_parallel(tasks):
        # tasks: accounts, transactions, categories
        return [
            [mock_account],
            [tx_income, tx_expense],
            [],
        ]

    with patch("app.services.report_service.read_parallel", side_effect=mock_read_parallel):
        report = await report_service.get_report(user_id)

    yearly_data = report["yearlyData"]
    assert len(yearly_data) == 12

    # Current month (last bucket):
    current_month = yearly_data[-1]
    assert current_month["income"] == 2100.0
    assert current_month["expense"] == 8273.45
    assert current_month["netWorth"] == 5528.16
    assert current_month["netSavings"] == -6173.45

    # Prior month (second to last bucket):
    # Prior net worth MUST be current net worth (5528.16) minus negative cash flow (-6173.45) = 11701.61!
    prior_month = yearly_data[-2]
    assert prior_month["income"] == 0.0
    assert prior_month["expense"] == 0.0
    assert prior_month["netWorth"] == 11701.61

    # Key metrics net worth change
    key_metrics = report["keyMetrics"]
    assert key_metrics["nwChange"] == round(5528.16 - 11701.61, 2)
    assert key_metrics["nwTrend"] < 0
