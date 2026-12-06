"""CI & opt-in live tests for the Phase 4 AI Evaluation Harness."""

import os
import sys
from pathlib import Path

import pytest

SCRIPTS_DIR = Path(__file__).resolve().parents[1] / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import eval_ai  # noqa: E402


def test_golden_dataset_structure_and_injection_cases():
    data = eval_ai.load_golden_dataset()
    assert len(data["categories"]) >= 10
    assert len(data["categorization"]) >= 10
    assert any("ignore previous instructions" in c["merchant"].lower() for c in data["categorization"])
    assert len(data["quickParse"]) >= 5
    assert len(data["receipts"]) >= 2
    assert len(data["chatQa"]) >= 3


@pytest.mark.asyncio
async def test_eval_harness_ci_deterministic_and_mock_suites():
    rows = await eval_ai.run_evaluation(include_live=False)
    assert len(rows) == 6
    by_key = {(r["target"], r["task"]): r for r in rows}

    det_cat = by_key[("deterministic", "categorization")]
    assert det_cat["accuracyPct"] >= 90.0
    assert det_cat["costUsd"] == 0.0
    assert det_cat["p95Ms"] < 50.0

    det_qp = by_key[("deterministic", "quick_parse")]
    assert det_qp["accuracyPct"] == 100.0
    assert det_qp["costUsd"] == 0.0

    for r in rows:
        if r["target"].startswith("mock_provider"):
            assert r["schemaValidPct"] == 100.0
            assert r["accuracyPct"] == 100.0

    md = eval_ai.render_table(rows)
    assert "| `deterministic` | `categorization` |" in md
    assert "| `mock_provider (mock-eval-v1)` | `chat` |" in md


@pytest.mark.skipif(
    os.getenv("RUN_LIVE_AI_EVAL") != "1",
    reason="Set RUN_LIVE_AI_EVAL=1 to execute live provider evaluation against configured API keys",
)
@pytest.mark.asyncio
async def test_eval_harness_live_providers():
    rows = await eval_ai.run_evaluation(include_live=True)
    live_rows = [r for r in rows if r["target"].startswith("live:")]
    assert len(live_rows) >= 4
    for r in live_rows:
        assert r["schemaValidPct"] >= 80.0
        assert r["accuracyPct"] >= 80.0
