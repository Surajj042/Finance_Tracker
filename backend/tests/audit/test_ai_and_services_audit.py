"""Unit audit tests for AI numeric logic, anomaly detection, reports formatting, and chat heuristics."""

from datetime import datetime, timedelta
from io import BytesIO
from unittest.mock import AsyncMock, patch
from uuid import uuid4

import pypdf
import pytest

from app.ai import anomaly, chat, client, forecasting, ocr, privacy as ai_privacy, reports
from app.core.cache import app_cache
from app.schemas.ai import FinancialReport, LineItemRaw, ReceiptExtraction, ScanReceiptResponse


def test_anomaly_frequency_spike_baseline_amount_is_not_count_times_100():
    now = datetime.utcnow()
    cat_id = uuid4()
    txns = []
    # 11 prior transactions spread across prior weeks -> usual_weekly = 1.0
    for i in range(11):
        txns.append({
            "id": uuid4(),
            "category_id": cat_id,
            "type": "expense",
            "amount": 50000,  # Rs. 500.00
            "date": now - timedelta(days=10 + i * 5),
        })
    # 5 recent transactions in last 7 days -> spike (> 2 * 1.0)
    for i in range(5):
        txns.append({
            "id": uuid4(),
            "category_id": cat_id,
            "type": "expense",
            "amount": 50000,
            "date": now - timedelta(days=i),
        })

    flags = anomaly.detect_frequency_spikes(txns)
    assert len(flags) == 1
    # Bug stores round(1.0 * 100) == 100 (Rs. 1.00) in baseline_amount instead of monetary baseline or None
    assert flags[0]["baseline_amount"] is None or flags[0]["baseline_amount"] == 50000


def test_anomaly_zero_mean_does_not_raise_zero_division():
    cat_id = uuid4()
    now = datetime.utcnow()
    txns = [
        {"id": uuid4(), "category_id": cat_id, "type": "expense", "amount": 0, "date": now - timedelta(days=i)}
        for i in range(5)
    ]
    txns.append({"id": uuid4(), "category_id": cat_id, "type": "expense", "amount": 5000, "date": now})
    flags = anomaly.detect_amount_outliers(txns)
    assert len(flags) >= 1
    assert "significantly exceeds" in flags[0]["explanation"]


def test_chat_heuristic_intent_top_zero_safe():
    intent = chat._heuristic_intent("show top 0 expenses", ["Food"])
    assert intent.top_n >= 1


def test_ai_reports_negative_money_sign_placement():
    assert reports._money(-50000, "NPR") == "-NPR 500.00"
    assert reports._money(-1500, "BHD") == "-BHD 1.500"


def test_ai_reports_pdf_preserves_unicode_currency():
    pdf_bytes = reports.report_to_pdf("Summary", "Total spent: ₹500.00 and €20.00")
    reader = pypdf.PdfReader(BytesIO(pdf_bytes))
    extracted = "\n".join(page.extract_text() or "" for page in reader.pages)
    assert "₹500.00" in extracted
    assert "€20.00" in extracted


@pytest.mark.asyncio
async def test_ocr_reconciles_line_items_and_warns_on_mismatch():
    app_cache._store.clear()
    sess = AsyncMock()

    bad_extraction = ReceiptExtraction(
        is_receipt=True,
        merchant_name="Cafe Test",
        date="2026-11-21",
        total_amount=500.0,
        tax_amount=0.0,
        currency="NPR",
        line_items=[
            LineItemRaw(name="Coffee", qty=1, price=150.0),
            LineItemRaw(name="Muffin", qty=1, price=200.0),
        ],
        confidence_score=0.92,
    )
    with (
        patch("app.ai.ocr.get_user_ai_context", AsyncMock(return_value=ai_privacy.UserAiPrivacyContext())),
        patch("app.ai.ocr.load_categories", AsyncMock(return_value=[])),
        patch("app.ai.ocr._extract", AsyncMock(return_value=bad_extraction)),
    ):
        draft_bad = await ocr.scan_receipt(sess, uuid4(), "image/png", b"bad-receipt")

    assert draft_bad["reconciliationWarning"] is not None
    assert "350" in draft_bad["reconciliationWarning"]
    assert "500" in draft_bad["reconciliationWarning"]
    wire = ScanReceiptResponse.model_validate(draft_bad).model_dump(by_alias=True)
    assert wire["reconciliationWarning"] == draft_bad["reconciliationWarning"]

    good_extraction = ReceiptExtraction(
        is_receipt=True,
        merchant_name="Cafe Test",
        date="2026-11-21",
        total_amount=500.0,
        tax_amount=0.0,
        currency="NPR",
        line_items=[
            LineItemRaw(name="Coffee", qty=1, price=200.0),
            LineItemRaw(name="Muffin", qty=1, price=300.0),
        ],
        confidence_score=0.95,
    )
    with (
        patch("app.ai.ocr.get_user_ai_context", AsyncMock(return_value=ai_privacy.UserAiPrivacyContext())),
        patch("app.ai.ocr.load_categories", AsyncMock(return_value=[])),
        patch("app.ai.ocr._extract", AsyncMock(return_value=good_extraction)),
    ):
        draft_good = await ocr.scan_receipt(sess, uuid4(), "image/png", b"good-receipt")

    assert draft_good["reconciliationWarning"] is None


@pytest.mark.asyncio
async def test_ai_reports_and_forecasting_reject_hallucinated_llm_numbers(monkeypatch):
    app_cache._store.clear()
    metrics = {
        "periodStart": "2026-11-01",
        "periodEnd": "2026-11-30",
        "totalIncome": 500_000,
        "totalExpenses": 200_000,
        "netSavings": 300_000,
        "savingsRate": 60.0,
        "transactionCount": 4,
        "momIncomeChangePct": None,
        "momExpenseChangePct": 10.0,
        "topCategories": [{"name": "Dining", "amount": 200_000}],
        "topMerchants": [{"name": "Bistro", "amount": 200_000, "count": 4}],
        "budgets": [],
    }
    hallucinated = FinancialReport(
        title="Nov Report",
        executive_summary="You earned NPR 99,999.00 with an 88.8% savings rate.",
        key_wins=["Saved 88.8%"],
        spending_drivers=["Dining: NPR 2,000.00"],
        budget_adherence="No budgets set.",
        recommendations=["Keep tracking expenses."],
    )
    monkeypatch.setattr(client, "is_ai_allowed", lambda _ctx=None: True)
    monkeypatch.setattr(client, "chat_structured", AsyncMock(return_value=hallucinated))

    rejected = await reports._ai_sections(metrics, "NPR")
    assert rejected is None

    grounded = FinancialReport(
        title="Nov Report",
        executive_summary="You earned NPR 5,000.00 with a 60% savings rate and NPR 2,000 spent.",
        key_wins=["Net savings of NPR 3,000.00"],
        spending_drivers=["Dining: NPR 2,000.00"],
        budget_adherence="No budgets set.",
        recommendations=["Keep tracking expenses."],
    )
    monkeypatch.setattr(client, "chat_structured", AsyncMock(return_value=grounded))
    accepted = await reports._ai_sections(metrics, "NPR")
    assert accepted == grounded

    monkeypatch.setattr(
        client,
        "chat_text",
        AsyncMock(return_value="Your projected total is NPR 88,888.00 (+75.0%)."),
    )
    out = await forecasting._narrative(
        history=[{"month": "2026-10", "expense": 200_000}],
        forecast_amount=220_000,
        method="wma",
        projected_total=250_000,
        spent_so_far=100_000,
        budget_alerts=[],
        per_category=[{"name": "Dining", "forecast": 120_000, "trend": "up"}],
    )
    assert "88,888" not in out
    assert "NPR 2,200" in out
