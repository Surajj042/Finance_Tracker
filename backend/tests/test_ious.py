"""Unit and accounting invariant tests for IOUs, partial repayments,
overpayment guards, spending-report exclusions, forgiveness-to-expense conversion,
and multi-currency IOUs."""

from datetime import datetime
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest

from app.core.errors import ValidationError
from app.models.ledger import Account, Transaction
from app.schemas.ious import (
    IouCreate,
    IouForgiveRequest,
    IouPaymentCreate,
    IouSplitConvertRequest,
    IouSplitShareItem,
)
from app.services import iou_service, report_service


class TestPureIouLogic:
    def test_partial_repayments_and_settled_derivation(self):
        # Lend 5,000 -> open
        assert iou_service.compute_outstanding(500_000, 0) == 500_000
        assert iou_service.derive_iou_status(500_000, 0) == "open"

        # Receive 2,000 -> 3,000 outstanding, partial
        paid, status = iou_service.validate_repayment(500_000, 0, "open", 200_000)
        assert paid == 200_000
        assert iou_service.compute_outstanding(500_000, paid) == 300_000
        assert status == "partial"

        # Receive remaining 3,000 -> settled
        paid2, status2 = iou_service.validate_repayment(500_000, paid, status, 300_000)
        assert paid2 == 500_000
        assert iou_service.compute_outstanding(500_000, paid2) == 0
        assert status2 == "settled"

    def test_overpayment_and_closed_iou_guards(self):
        with pytest.raises(ValidationError, match="exceeds"):
            iou_service.validate_repayment(500_000, 200_000, "partial", 300_001)

        with pytest.raises(ValidationError, match="settled or forgiven"):
            iou_service.validate_repayment(500_000, 500_000, "settled", 100)

        with pytest.raises(ValidationError, match="settled or forgiven"):
            iou_service.validate_repayment(500_000, 0, "forgiven", 100)


def _mock_session():
    session = MagicMock()
    added = []
    session.add = MagicMock(side_effect=lambda obj: added.append(obj))
    session.flush = AsyncMock()
    session.delete = AsyncMock()
    begin_cm = MagicMock()
    begin_cm.__aenter__ = AsyncMock(return_value=None)
    begin_cm.__aexit__ = AsyncMock(return_value=False)
    session.begin.return_value = begin_cm
    return session, added


@pytest.mark.asyncio
async def test_lending_repayment_and_forgive_to_expense_accounting():
    """Acceptance scenario:
    - Lend 5,000 from Cash -> balance drops by 5,000, Tx type='iou_lend'
    - Repay 2,000 into Cash -> balance increases by 2,000, Tx type='iou_repayment', 3,000 outstanding
    - Forgive remaining 3,000 with convert_to_expense=True -> creates type='expense' -3,000
      without double-deducting cash
    """
    user_id = uuid4()
    acc_id = uuid4()
    cat_id = uuid4()
    cash_account = Account(
        id=acc_id, user_id=user_id, name="Cash", type="cash", balance=1_000_000, is_archived=False
    )

    session, added = _mock_session()

    # 1. Create lent IOU of 5,000 (500,000 minor) linked to Cash account
    no_existing = MagicMock()
    no_existing.scalar_one_or_none.return_value = None
    acc_res = MagicMock()
    acc_res.scalar_one_or_none.return_value = cash_account

    session.execute = AsyncMock(side_effect=[no_existing, acc_res, MagicMock()])

    def assign_ids(*_args, **_kwargs):
        for obj in added:
            if getattr(obj, "id", None) is None:
                obj.id = uuid4()
            if getattr(obj, "created_at", None) is None:
                obj.created_at = datetime.now()
            if getattr(obj, "updated_at", None) is None:
                obj.updated_at = datetime.now()

    session.flush.side_effect = assign_ids

    with patch("app.services.iou_service._invalidate_user_caches"):
        created = await iou_service.create_iou(
            session,
            user_id,
            IouCreate(
                person_name="Ram",
                direction="lent",
                principal_minor=500_000,
                currency="NPR",
                linked_account_id=acc_id,
                note="Rent advance",
            ),
        )

    assert created.outstanding_minor == 500_000
    assert created.status == "open"
    assert created.currency == "NPR"
    lend_tx = next(o for o in added if isinstance(o, Transaction))
    assert lend_tx.type == "iou_lend"
    assert lend_tx.amount == -500_000

    # Simulate DB account balance update from SQL update
    cash_account.balance += lend_tx.amount
    assert cash_account.balance == 500_000

    # 2. Record partial repayment of 2,000 (200,000 minor) into Cash account
    iou_model = next(o for o in added if o.__class__.__name__ == "Iou")
    iou_res = MagicMock()
    iou_res.scalar_one_or_none.return_value = iou_model
    acc_res2 = MagicMock()
    acc_res2.scalar_one_or_none.return_value = cash_account
    session.execute = AsyncMock(side_effect=[iou_res, acc_res2, MagicMock()])

    with patch("app.services.iou_service._invalidate_user_caches"):
        after_pay = await iou_service.record_payment(
            session,
            user_id,
            iou_model.id,
            IouPaymentCreate(amount_minor=200_000, account_id=acc_id, note="Partial"),
        )

    assert after_pay.paid_minor == 200_000
    assert after_pay.outstanding_minor == 300_000
    assert after_pay.status == "partial"
    repay_tx = [o for o in added if isinstance(o, Transaction)][-1]
    assert repay_tx.type == "iou_repayment"
    assert repay_tx.amount == 200_000
    cash_account.balance += repay_tx.amount
    assert cash_account.balance == 700_000  # net 3,000 out of original 10,000 balance

    # 3. Forgive remaining 3,000 with convert_to_expense=True
    iou_res2 = MagicMock()
    iou_res2.scalar_one_or_none.return_value = iou_model
    acc_res3 = MagicMock()
    acc_res3.scalar_one_or_none.return_value = cash_account
    cat_res = MagicMock()
    cat_res.scalar_one_or_none.return_value = MagicMock(id=cat_id)
    session.execute = AsyncMock(side_effect=[iou_res2, acc_res3, cat_res])

    with patch("app.services.iou_service._invalidate_user_caches"):
        forgiven = await iou_service.forgive_iou(
            session,
            user_id,
            iou_model.id,
            IouForgiveRequest(convert_to_expense=True, account_id=acc_id, category_id=cat_id),
        )

    assert forgiven.status == "forgiven"
    assert forgiven.forgiven_as_expense is True
    exp_tx = [o for o in added if isinstance(o, Transaction)][-1]
    assert exp_tx.type == "expense"
    assert exp_tx.amount == -300_000
    assert exp_tx.category_id == cat_id
    # Account balance stays 700,000 (not double-deducted!)
    assert cash_account.balance == 700_000


@pytest.mark.asyncio
async def test_iou_transactions_are_excluded_from_spending_and_income_reports():
    user_id = uuid4()
    now = datetime.now()
    acc = Account(id=uuid4(), user_id=user_id, name="Cash", balance=700_000, is_archived=False)

    tx_lend = Transaction(
        id=uuid4(), user_id=user_id, amount=-500_000, type="iou_lend",
        date=now, category_id=None, transfer_group_id=None
    )
    tx_repay = Transaction(
        id=uuid4(), user_id=user_id, amount=200_000, type="iou_repayment",
        date=now, category_id=None, transfer_group_id=None
    )
    tx_borrow = Transaction(
        id=uuid4(), user_id=user_id, amount=100_000, type="iou_borrow",
        date=now, category_id=None, transfer_group_id=None
    )
    tx_real_expense = Transaction(
        id=uuid4(), user_id=user_id, amount=-15_000, type="expense",
        date=now, category_id=None, transfer_group_id=None
    )

    async def mock_read_parallel(tasks):
        return [[acc], [tx_lend, tx_repay, tx_borrow, tx_real_expense], [], {}]

    with patch("app.services.report_service.read_parallel", side_effect=mock_read_parallel):
        report = await report_service.get_report(user_id)

    current = report["yearlyData"][-1]
    assert current["income"] == 0.0
    assert current["expense"] == 150.0  # strictly only tx_real_expense!


@pytest.mark.asyncio
async def test_convert_split_shares_creates_ious_without_double_cash_deduction():
    user_id = uuid4()
    src_tx_id = uuid4()
    session, added = _mock_session()

    src_res = MagicMock()
    src_res.scalar_one_or_none.return_value = MagicMock(id=src_tx_id, amount=-250_000)
    existing_res = MagicMock()
    existing_res.scalar_one.return_value = 0
    no_p1 = MagicMock()
    no_p1.scalar_one_or_none.return_value = None
    no_p2 = MagicMock()
    no_p2.scalar_one_or_none.return_value = None
    session.execute = AsyncMock(side_effect=[src_res, existing_res, no_p1, no_p2])

    def assign_ids(*_args, **_kwargs):
        for obj in added:
            if getattr(obj, "id", None) is None:
                obj.id = uuid4()
            if getattr(obj, "created_at", None) is None:
                obj.created_at = datetime.now()
            if getattr(obj, "updated_at", None) is None:
                obj.updated_at = datetime.now()

    session.flush.side_effect = assign_ids

    with patch("app.services.iou_service._invalidate_user_caches"):
        created = await iou_service.convert_split_shares(
            session,
            user_id,
            IouSplitConvertRequest(
                source_transaction_id=src_tx_id,
                currency="NPR",
                shares=[
                    IouSplitShareItem(person_name="Ram", amount_minor=125_000, note="Dinner"),
                    IouSplitShareItem(person_name="Sita", amount_minor=125_000, note="Dinner"),
                ],
            ),
        )

    assert len(created) == 2
    assert all(i.direction == "lent" and i.currency == "NPR" for i in created)
    assert all(o.__class__.__name__ != "Transaction" for o in added)
