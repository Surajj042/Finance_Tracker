"""Pure-logic tests for Features 3-5 engines (no DB, no LLM)."""

from datetime import UTC, datetime, timedelta

from app.ai.anomaly import detect_amount_outliers, detect_duplicate_charges, detect_frequency_spikes
from app.ai.forecasting import forecast_next_month
from app.ai.reports import compose_markdown, resolve_period
from app.schemas.ai import FinancialReport

NOW = datetime.now(UTC).replace(tzinfo=None)  # naive-UTC, matching DB columns


def _txn(i: int, amount: int, merchant="Store", category_id="c1", age=timedelta(days=1), tx_type="expense"):
    return {
        "id": f"t{i}",
        "merchant": merchant,
        "amount": amount,
        "category_id": category_id,
        "date": NOW - age,
        "type": tx_type,
    }


def test_amount_outlier_flagged_above_z_threshold():
    # 8 identical 10,000 expenses + one 100,000 (leave-one-out: others' stdev=0
    # floored to 15% of mean → z = 90,000 / 1,500 = 60).
    txns = [_txn(i, 10_000) for i in range(8)] + [_txn(99, 100_000)]
    flags = detect_amount_outliers(txns)
    assert [f["transaction_id"] for f in flags] == ["t99"]
    assert flags[0]["z_score"] > 2.5
    assert flags[0]["severity"] == "high"


def test_amount_outlier_ignores_small_samples():
    txns = [_txn(i, 10_000) for i in range(3)] + [_txn(99, 500_000)]
    assert detect_amount_outliers(txns) == []


def test_duplicate_charge_within_24h_only():
    txns = [_txn(1, 5_000, "KFC", age=timedelta(hours=12)), _txn(2, 5_000, "kfc ", age=timedelta(hours=2))]
    flags = detect_duplicate_charges(txns)
    assert [f["transaction_id"] for f in flags] == ["t2"]  # the LATER charge

    spaced = [_txn(1, 5_000, "KFC", age=timedelta(days=3)), _txn(2, 5_000, "KFC")]
    assert detect_duplicate_charges(spaced) == []


def test_duplicate_income_within_24h():
    txns = [
        _txn(1, 100_000, "Employer", age=timedelta(hours=12), tx_type="income"),
        _txn(2, 100_000, "employer ", age=timedelta(hours=2), tx_type="income"),
    ]
    flags = detect_duplicate_charges(txns)
    assert [f["transaction_id"] for f in flags] == ["t2"]
    assert "deposit" in flags[0]["explanation"]


def test_duplicate_does_not_mix_income_and_expense():
    txns = [
        _txn(1, 5_000, "Refund", age=timedelta(hours=6), tx_type="expense"),
        _txn(2, 5_000, "Refund", age=timedelta(hours=2), tx_type="income"),
    ]
    assert detect_duplicate_charges(txns) == []


def test_frequency_spike_on_burst():
    normal = [_txn(i, 2_000, age=timedelta(days=30 + i)) for i in range(6)]  # ~1.4/week before
    burst = [_txn(90 + i, 2_000, age=timedelta(days=i % 6)) for i in range(5)]  # 5 this week
    flags = detect_frequency_spikes(normal + burst)
    assert len(flags) == 1
    assert flags[0]["anomaly_type"] == "category_spike"


def test_forecast_method_degrades_with_history():
    assert forecast_next_month([])[1] == "insufficient-history"
    assert forecast_next_month([10_000, 12_000])[1] == "simple-avg"
    assert forecast_next_month([10_000, 11_000, 12_000])[1] == "weighted-avg"
    data = [10_000, 11_000, 12_000, 13_000, 14_000, 15_000]
    amount, method = forecast_next_month(data)
    assert method == "trend+weighted-avg"
    # Blend tempers the pure trend (16,000) with the WMA (13,333) — must land
    # between them while staying above the plain average.
    assert 13_333 < amount < 16_000
    assert amount > sum(data) / len(data)


def test_resolve_period_monthly_is_last_complete_month():
    start, end = resolve_period("monthly", None, None)
    assert start.day == 1
    assert (end + timedelta(days=1)).day == 1  # end is the last day of a month


def test_resolve_period_custom_validation():
    try:
        resolve_period("custom", "2026-01-02", "2026-01-01")
        raise AssertionError("expected ValidationError")
    except Exception as exc:  # ValidationError subclasses AppError(Exception)
        assert "before" in str(exc)


def test_compose_markdown_includes_exact_metrics():
    metrics = {
        "periodStart": "2026-10-01",
        "periodEnd": "2026-10-31",
        "totalIncome": 500_000,
        "totalExpenses": 300_000,
        "netSavings": 200_000,
        "savingsRate": 40.0,
        "transactionCount": 12,
        "momIncomeChangePct": 5.2,
        "momExpenseChangePct": None,
        "topCategories": [{"name": "Dining", "amount": 90_000}],
        "topMerchants": [{"name": "Bhatbhateni", "amount": 50_000, "count": 3}],
    }
    sections = FinancialReport(
        title="October Report",
        executive_summary="Summary.",
        key_wins=["Saved money"],
        spending_drivers=["Dining"],
        budget_adherence="On track.",
        recommendations=["One", "Two", "Three"],
    )
    md = compose_markdown(sections, metrics, "NPR")
    assert "5,000.00" in md and "3,000.00" in md  # minor → major, no LLM math
    assert "| Savings rate | 40.0% |" in md
    assert "n/a" in md  # missing MoM rendered honestly
