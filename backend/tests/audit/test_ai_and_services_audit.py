"""Unit audit tests for AI numeric logic, anomaly detection, reports formatting, and chat heuristics."""

from datetime import datetime, timedelta
from io import BytesIO
from uuid import uuid4

import pypdf
import pytest

from app.ai import anomaly, chat, reports


@pytest.mark.xfail(strict=True, reason="AUD-005: detect_frequency_spikes stores count*100 in monetary baseline_amount")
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


@pytest.mark.xfail(strict=True, reason="AUD-020: detect_amount_outliers divides by zero when historical mean == 0")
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


@pytest.mark.xfail(strict=True, reason="AUD-030: _heuristic_intent('top 0 expenses') raises ValidationError for top_n=0")
def test_chat_heuristic_intent_top_zero_safe():
    intent = chat._heuristic_intent("show top 0 expenses", ["Food"])
    assert intent.top_n >= 1


@pytest.mark.xfail(strict=True, reason="AUD-031: reports._money puts minus after currency ('NPR -500.00')")
def test_ai_reports_negative_money_sign_placement():
    assert reports._money(-50000, "NPR") == "-NPR 500.00"


@pytest.mark.xfail(strict=True, reason="AUD-031: report_to_pdf corrupts non-latin1 currency symbols like '₹' and '€' into '?'")
def test_ai_reports_pdf_preserves_unicode_currency():
    pdf_bytes = reports.report_to_pdf("Summary", "Total spent: ₹500.00 and €20.00")
    reader = pypdf.PdfReader(BytesIO(pdf_bytes))
    extracted = "\n".join(page.extract_text() or "" for page in reader.pages)
    assert "₹500.00" in extracted
    assert "€20.00" in extracted
