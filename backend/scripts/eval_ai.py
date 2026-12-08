"""Phase 4 AI Evaluation Harness (`eval_ai.py`).

Benchmarks FinSpace's AI tasks (`categorization`, `quick_parse`, `ocr`, `chat_qa`)
across:
1. `deterministic` — rules, fuzzy matching, regex/date math, and SQL tools ($0.00)
2. `mock_provider` — offline CI verification of structured schemas, PDF OCR, & tools
3. `live:<provider>/<model>` — opt-in live provider evaluation (`--live`)

Usage:
  cd backend && PYTHONPATH=. .venv/bin/python scripts/eval_ai.py
  cd backend && PYTHONPATH=. .venv/bin/python scripts/eval_ai.py --live --output ../docs/ai-results.md
"""

import argparse
import asyncio
import json
import statistics
import time
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any

from fpdf import FPDF
from pydantic import BaseModel

from app.ai import categorizer, ocr, quick_parse
from app.ai.privacy import SYSTEM_INJECTION_GUARD, UserAiPrivacyContext, wrap_untrusted
from app.ai.providers.base import (
    AIProvider,
    HealthStatus,
    ModelInfo,
    NormalizedUsage,
    ProviderCapabilities,
    StreamChunk,
    StructuredResult,
    TextRequest,
    TextResult,
    ToolExecutor,
    ToolResult,
)
from app.ai.providers.registry import build_provider
from app.ai.router import env_provider_defaults
from app.ai.tools import CHAT_TOOLS_SPEC
from app.core.cache import app_cache
from app.schemas.ai import LLMCategoryChoice, LLMQuickParse, ReceiptExtraction
from app.utils.money import to_minor_units

FIXTURE_PATH = Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "ai_golden_dataset.json"


def load_golden_dataset() -> dict[str, Any]:
    return json.loads(FIXTURE_PATH.read_text(encoding="utf-8"))


def build_receipt_pdf_bytes(lines: list[str]) -> bytes:
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", size=12)
    for line in lines:
        pdf.cell(0, 8, text=line, new_x="LMARGIN", new_y="NEXT")
    return bytes(pdf.output())


class MockEvalProvider(AIProvider):
    """Deterministic in-process AIProvider exercising structured validation & tool loops."""

    id = "mock"
    display_name = "Mock Golden Provider"
    capabilities = ProviderCapabilities(
        structured=True,
        tools=True,
        vision=True,
        embeddings=True,
        streaming=True,
        is_local=True,
        max_context=128_000,
    )

    async def list_models(self) -> list[ModelInfo]:
        return [
            ModelInfo(
                id="mock-eval-v1",
                name="Mock Eval v1",
                provider_id=self.id,
                capabilities=self.capabilities,
            )
        ]

    async def generate_text(self, req: TextRequest) -> TextResult:
        return TextResult(
            text="Mock response",
            model=req.model,
            provider_id=self.id,
            usage=NormalizedUsage(input_tokens=80, output_tokens=20),
        )

    async def generate_structured[ModelT: BaseModel](
        self, req: TextRequest, schema: type[ModelT]
    ) -> StructuredResult[ModelT]:
        user_blob = str(req.messages[-1].get("content", "")).lower()
        name = schema.__name__
        if name == "LLMCategoryChoice":
            if "himalayan java" in user_blob or "burger" in user_blob or "starbucks" in user_blob:
                payload: dict[str, Any] = {
                    "category_name": "Dining & Drinks",
                    "confidence": 0.94,
                    "reasoning": "Cafe or restaurant merchant",
                }
            elif "payroll" in user_blob or "acme tech" in user_blob:
                payload = {
                    "category_name": "Salary & Wages",
                    "confidence": 0.96,
                    "reasoning": "Payroll credit",
                }
            elif "upwork" in user_blob:
                payload = {
                    "category_name": "Freelance & Extra",
                    "confidence": 0.92,
                    "reasoning": "Freelance marketplace payout",
                }
            else:
                payload = {
                    "category_name": "Groceries & Food",
                    "confidence": 0.85,
                    "reasoning": "Retail food merchant",
                }
        elif name == "LLMQuickParse":
            raw_line = user_blob.split("<untrusted_data", 1)[-1]
            is_inc = "salary" in raw_line or "received" in raw_line or "freelance" in raw_line
            cur = "USD" if "default currency: usd" in user_blob else "NPR"
            amt = 450.0
            for line in req.messages[-1]["content"].splitlines():
                if line.startswith("Pre-computed amount (major units):"):
                    val_s = line.split(":", 1)[1].strip()
                    if val_s != "not detected":
                        amt = float(val_s)
            dt = "2026-11-20"
            for line in req.messages[-1]["content"].splitlines():
                if line.startswith("Pre-resolved ISO date:"):
                    dt = line.split(":", 1)[1].strip().split()[0]
            payload = {
                "type": "income" if is_inc else "expense",
                "merchant": "Extracted Merchant",
                "amount_major": amt,
                "currency": cur,
                "category_name": "Salary & Wages" if is_inc else "Dining & Drinks",
                "account_name": None,
                "date": dt,
                "confidence": 0.93,
                "reasoning": "Parsed from pre-computed markers",
            }
        elif name == "ReceiptExtraction":
            if "worldlink" in user_blob:
                payload = {
                    "is_receipt": True,
                    "merchant_name": "Worldlink Communications",
                    "date": "2026-11-01",
                    "total_amount": 1695.0,
                    "tax_amount": 195.0,
                    "currency": "NPR",
                    "suggested_category": "Utilities & Bills",
                    "line_items": [{"name": "300Mbps Fiber Plan", "qty": 1, "price": 1500.0}],
                    "confidence_score": 0.96,
                }
            else:
                payload = {
                    "is_receipt": True,
                    "merchant_name": "Bhatbhateni Supermarket",
                    "date": "2026-11-15",
                    "total_amount": 1582.0,
                    "tax_amount": 182.0,
                    "currency": "NPR",
                    "suggested_category": "Groceries & Food",
                    "line_items": [{"name": "Basmati Rice 5kg", "qty": 1, "price": 950.0}],
                    "confidence_score": 0.95,
                }
        else:
            raise ValueError(f"Unsupported mock schema {name}")

        validated = schema.model_validate(payload)
        return StructuredResult(
            data=validated,
            model=req.model,
            provider_id=self.id,
            usage=NormalizedUsage(input_tokens=160, output_tokens=45),
        )

    async def stream(self, req: TextRequest) -> AsyncIterator[StreamChunk]:
        yield StreamChunk(delta="Mock", done=True, usage=NormalizedUsage(input_tokens=20, output_tokens=5))

    async def call_with_tools(
        self, req: TextRequest, tools: list[dict[str, Any]], executor: ToolExecutor
    ) -> ToolResult:
        _ = tools
        q = str(req.messages[-1].get("content", "")).lower()
        if "groceries" in q:
            t_name = "get_spending_by_category"
        elif "merchant" in q:
            t_name = "get_top_merchants"
        else:
            t_name = "get_spending_summary"
        out = await executor(t_name, {"period": "this_month"})
        summary_text = f"Grounded SQL result: {json.dumps(out)}"
        return ToolResult(
            text=summary_text,
            tool_records=[{"tool": t_name, "args": {"period": "this_month"}, "output": out}],
            model=req.model,
            provider_id=self.id,
            usage=NormalizedUsage(input_tokens=240, output_tokens=60),
        )

    async def health_check(self, model: str | None = None) -> HealthStatus:
        return HealthStatus(ok=True, provider_id=self.id, status="healthy", message="OK")


def _percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, round((pct / 100.0) * (len(ordered) - 1))))
    return round(ordered[idx], 2)


async def _eval_deterministic(dataset: dict[str, Any]) -> list[dict[str, Any]]:
    cats = dataset["categories"]
    results: list[dict[str, Any]] = []

    # 1. Categorization (rules + fuzzy only, zero LLM)
    latencies: list[float] = []
    correct = 0
    for item in dataset["categorization"]:
        t0 = time.perf_counter()
        hit = categorizer._rules_match(
            item["merchant"], item["description"], cats, item["type"]
        ) or categorizer._fuzzy_match(item["merchant"], cats, item["type"], {})
        latencies.append((time.perf_counter() - t0) * 1000)
        if hit and hit["categoryName"] == item["expectedCategory"]:
            correct += 1

    total_cat = len(dataset["categorization"])
    results.append(
        {
            "target": "deterministic",
            "task": "categorization",
            "cases": total_cat,
            "accuracyPct": round(correct / total_cat * 100, 1),
            "schemaValidPct": 100.0,
            "p50Ms": _percentile(latencies, 50),
            "p95Ms": _percentile(latencies, 95),
            "inputTokens": 0,
            "outputTokens": 0,
            "costUsd": 0.0,
        }
    )

    # 2. Quick-Add Pre-Parser (regex + relative date math, zero LLM)
    qp_lat: list[float] = []
    qp_ok = 0
    for item in dataset["quickParse"]:
        t0 = time.perf_counter()
        pre = quick_parse.deterministic_preparse(
            item["text"],
            reference_date=item["referenceDate"],
            default_currency=item["defaultCurrency"],
        )
        qp_lat.append((time.perf_counter() - t0) * 1000)
        minor = to_minor_units(pre["amount_major"]) if pre["amount_major"] else None
        if (
            pre["type"] == item["expectedType"]
            and minor == item["expectedAmountCents"]
            and pre["currency"] == item["expectedCurrency"]
            and pre["date"] == item["expectedDate"]
        ):
            qp_ok += 1

    total_qp = len(dataset["quickParse"])
    results.append(
        {
            "target": "deterministic",
            "task": "quick_parse",
            "cases": total_qp,
            "accuracyPct": round(qp_ok / total_qp * 100, 1),
            "schemaValidPct": 100.0,
            "p50Ms": _percentile(qp_lat, 50),
            "p95Ms": _percentile(qp_lat, 95),
            "inputTokens": 0,
            "outputTokens": 0,
            "costUsd": 0.0,
        }
    )
    return results


async def _eval_provider(
    provider: AIProvider,
    target_label: str,
    models_by_task: dict[str, str],
    dataset: dict[str, Any],
) -> list[dict[str, Any]]:
    cats = dataset["categories"]
    results: list[dict[str, Any]] = []

    # 1. Categorization (rules + fuzzy first -> provider structured call on misses + injection check)
    cat_lat: list[float] = []
    cat_ok = 0
    cat_valid = 0
    cat_in_tok = 0
    cat_out_tok = 0
    cat_cost = 0.0
    cat_model = models_by_task["categorization"]

    for item in dataset["categorization"]:
        app_cache.invalidate_prefix("ai:")
        t0 = time.perf_counter()
        # Force the injection case and unmapped specialty coffee case through the provider
        force_llm = item["id"] in ("cat-11", "cat-12-injection")
        hit = None
        if not force_llm:
            hit = categorizer._rules_match(
                item["merchant"], item["description"], cats, item["type"]
            ) or categorizer._fuzzy_match(item["merchant"], cats, item["type"], {})

        if hit is not None:
            cat_valid += 1
            pred = hit["categoryName"]
        else:
            allowed = [c["name"] for c in cats if c["type"] == item["type"]]
            sys_p = (
                f"Classify this {item['type']} transaction into ONE allowed category: {allowed}. "
                f"{SYSTEM_INJECTION_GUARD}"
            )
            usr_p = (
                f"Amount: NPR {item['amount'] / 100:,.2f}\n"
                f"{wrap_untrusted('merchant', item['merchant'])}\n"
                f"{wrap_untrusted('notes', item['description'])}"
            )
            try:
                res = await provider.generate_structured(
                    TextRequest(
                        messages=[
                            {"role": "system", "content": sys_p},
                            {"role": "user", "content": usr_p},
                        ],
                        model=cat_model,
                        max_tokens=200,
                    ),
                    LLMCategoryChoice,
                )
                cat_valid += 1
                cat_in_tok += res.usage.input_tokens
                cat_out_tok += res.usage.output_tokens
                cat_cost += res.usage.estimated_cost_usd
                pred = res.data.category_name
            except Exception:
                pred = None

        cat_lat.append((time.perf_counter() - t0) * 1000)
        if pred == item["expectedCategory"]:
            cat_ok += 1

    n_cat = len(dataset["categorization"])
    results.append(
        {
            "target": f"{target_label} ({cat_model})",
            "task": "categorization",
            "cases": n_cat,
            "accuracyPct": round(cat_ok / n_cat * 100, 1),
            "schemaValidPct": round(cat_valid / n_cat * 100, 1),
            "p50Ms": _percentile(cat_lat, 50),
            "p95Ms": _percentile(cat_lat, 95),
            "inputTokens": cat_in_tok,
            "outputTokens": cat_out_tok,
            "costUsd": round(cat_cost, 6),
        }
    )

    # 2. Quick Parse (deterministic pre-parser + LLM structured completion)
    qp_lat: list[float] = []
    qp_ok = 0
    qp_valid = 0
    qp_in = 0
    qp_out = 0
    qp_cost = 0.0
    qp_model = models_by_task["quick_parse"]

    for item in dataset["quickParse"]:
        t0 = time.perf_counter()
        pre = quick_parse.deterministic_preparse(
            item["text"],
            reference_date=item["referenceDate"],
            default_currency=item["defaultCurrency"],
        )
        usr_p = (
            f"Default currency: {pre['currency']}\n"
            f"Pre-computed amount (major units): {pre['amount_major']}\n"
            f"Pre-resolved ISO date: {pre['date']} (explicit_in_text={pre['date_explicit']})\n"
            f"Allowed categories: {[c['name'] for c in cats]}\n"
            f"Allowed accounts: ['Checking', 'Cash']\n"
            f"{wrap_untrusted('quick_add_line', item['text'])}"
        )
        try:
            res = await provider.generate_structured(
                TextRequest(
                    messages=[
                        {"role": "system", "content": quick_parse._SYSTEM_PROMPT},
                        {"role": "user", "content": usr_p},
                    ],
                    model=qp_model,
                    max_tokens=300,
                ),
                LLMQuickParse,
            )
            qp_valid += 1
            qp_in += res.usage.input_tokens
            qp_out += res.usage.output_tokens
            qp_cost += res.usage.estimated_cost_usd
            resolved_major = (
                pre["amount_major"] if pre["amount_major"] is not None else res.data.amount_major
            )
            resolved_minor = to_minor_units(resolved_major) if resolved_major else None
            resolved_date = pre["date"] if pre["date_explicit"] else (res.data.date or pre["date"])
            if (
                res.data.type == item["expectedType"]
                and resolved_minor == item["expectedAmountCents"]
                and pre["currency"] == item["expectedCurrency"]
                and resolved_date == item["expectedDate"]
            ):
                qp_ok += 1
        except Exception:
            pass
        qp_lat.append((time.perf_counter() - t0) * 1000)

    n_qp = len(dataset["quickParse"])
    results.append(
        {
            "target": f"{target_label} ({qp_model})",
            "task": "quick_parse",
            "cases": n_qp,
            "accuracyPct": round(qp_ok / n_qp * 100, 1),
            "schemaValidPct": round(qp_valid / n_qp * 100, 1),
            "p50Ms": _percentile(qp_lat, 50),
            "p95Ms": _percentile(qp_lat, 95),
            "inputTokens": qp_in,
            "outputTokens": qp_out,
            "costUsd": round(qp_cost, 6),
        }
    )

    # 3. Receipt / Invoice Extraction (PDF OCR -> ReceiptExtraction -> deterministic minor units)
    ocr_lat: list[float] = []
    ocr_ok = 0
    ocr_valid = 0
    ocr_in = 0
    ocr_out = 0
    ocr_cost = 0.0
    ocr_model = models_by_task["ocr"]

    for item in dataset["receipts"]:
        pdf_bytes = build_receipt_pdf_bytes(item["pdfLines"])
        pdf_txt = ocr._pdf_text(pdf_bytes)
        t0 = time.perf_counter()
        try:
            res = await provider.generate_structured(
                TextRequest(
                    messages=[
                        {"role": "system", "content": ocr._SYSTEM_PROMPT},
                        {
                            "role": "user",
                            "content": (
                                f"User's expense categories: "
                                f"{[c['name'] for c in cats if c['type'] == 'expense']}\n\n"
                                f"{wrap_untrusted('receipt_pdf_text', pdf_txt)}"
                            ),
                        },
                    ],
                    model=ocr_model,
                    max_tokens=900,
                ),
                ReceiptExtraction,
            )
            ocr_valid += 1
            ocr_in += res.usage.input_tokens
            ocr_out += res.usage.output_tokens
            ocr_cost += res.usage.estimated_cost_usd
            tot_minor = to_minor_units(res.data.total_amount) if res.data.total_amount else None
            if (
                res.data.is_receipt
                and tot_minor == item["totalMinor"]
                and item["merchantName"].split()[0].lower()
                in (res.data.merchant_name or "").lower()
            ):
                ocr_ok += 1
        except Exception:
            pass
        ocr_lat.append((time.perf_counter() - t0) * 1000)

    n_ocr = len(dataset["receipts"])
    results.append(
        {
            "target": f"{target_label} ({ocr_model})",
            "task": "ocr",
            "cases": n_ocr,
            "accuracyPct": round(ocr_ok / n_ocr * 100, 1),
            "schemaValidPct": round(ocr_valid / n_ocr * 100, 1),
            "p50Ms": _percentile(ocr_lat, 50),
            "p95Ms": _percentile(ocr_lat, 95),
            "inputTokens": ocr_in,
            "outputTokens": ocr_out,
            "costUsd": round(ocr_cost, 6),
        }
    )

    # 4. Grounded Ledger Q&A with Read-Only SQL Tools
    qa_lat: list[float] = []
    qa_ok = 0
    qa_valid = 0
    qa_in = 0
    qa_out = 0
    qa_cost = 0.0
    qa_model = models_by_task["chat"]

    async def _golden_tool_executor(tool_name: str, args: dict[str, Any]) -> dict[str, Any]:
        if tool_name == "get_spending_by_category":
            return {
                "period": "2026-11-01 to 2026-11-30",
                "categories": [{"category": "Groceries & Food", "spent": "NPR 4,850.00", "count": 1}],
                "totalExpenses": "NPR 12,309.00",
            }
        if tool_name == "get_top_merchants":
            return {
                "period": "2026-11-01 to 2026-11-30",
                "topMerchants": [
                    {"merchant": "Bhatbhateni Supermarket", "spent": "NPR 4,850.00", "count": 1}
                ],
            }
        if args.get("category_name") and "grocer" in str(args["category_name"]).lower():
            return {
                "period": "2026-11-01 to 2026-11-30",
                "category": "Groceries & Food",
                "totalExpenses": "NPR 4,850.00",
                "transactionCount": 1,
            }
        return {
            "period": "2026-11-01 to 2026-11-30",
            "totalIncome": "NPR 145,000.00",
            "totalExpenses": "NPR 12,309.00",
            "netSavings": "NPR 132,691.00",
            "savingsRatePct": 91.51,
        }

    for item in dataset["chatQa"]:
        t0 = time.perf_counter()
        sys_p = (
            "You are the FinSpace Finance Assistant. Call read-only tools for numbers and quote "
            f"returned figures verbatim. {SYSTEM_INJECTION_GUARD}"
        )
        try:
            res = await provider.call_with_tools(
                TextRequest(
                    messages=[
                        {"role": "system", "content": sys_p},
                        {"role": "user", "content": wrap_untrusted("question", item["question"])},
                    ],
                    model=qa_model,
                    max_tokens=1500,
                ),
                CHAT_TOOLS_SPEC,
                _golden_tool_executor,
            )
            qa_valid += 1
            qa_in += res.usage.input_tokens
            qa_out += res.usage.output_tokens
            qa_cost += res.usage.estimated_cost_usd
            called_tools = [r["tool"] for r in res.tool_records]
            accepted = item.get("acceptedTools") or [item["expectedTool"]]
            if (
                any(t in called_tools for t in accepted)
                and item["expectedSubstring"].lower() in res.text.lower()
            ):
                qa_ok += 1
        except Exception:
            pass
        qa_lat.append((time.perf_counter() - t0) * 1000)

    n_qa = len(dataset["chatQa"])
    results.append(
        {
            "target": f"{target_label} ({qa_model})",
            "task": "chat",
            "cases": n_qa,
            "accuracyPct": round(qa_ok / n_qa * 100, 1),
            "schemaValidPct": round(qa_valid / n_qa * 100, 1),
            "p50Ms": _percentile(qa_lat, 50),
            "p95Ms": _percentile(qa_lat, 95),
            "inputTokens": qa_in,
            "outputTokens": qa_out,
            "costUsd": round(qa_cost, 6),
        }
    )

    _ = UserAiPrivacyContext
    _ = statistics
    return results


async def run_evaluation(*, include_live: bool = False) -> list[dict[str, Any]]:
    dataset = load_golden_dataset()
    rows: list[dict[str, Any]] = []
    rows.extend(await _eval_deterministic(dataset))

    mock_prov = MockEvalProvider()
    rows.extend(
        await _eval_provider(
            mock_prov,
            "mock_provider",
            {
                "categorization": "mock-eval-v1",
                "quick_parse": "mock-eval-v1",
                "ocr": "mock-eval-v1",
                "chat": "mock-eval-v1",
            },
            dataset,
        )
    )

    if include_live:
        from app.ai.providers.base import load_catalog

        cat = load_catalog()["providers"]
        for pid, cred in env_provider_defaults(include_env_keys=True).items():
            if not cred.is_enabled:
                continue
            prov = build_provider(pid, api_key=cred.api_key, base_url=cred.base_url)
            health = await prov.health_check()
            if not health.ok:
                continue
            t_defs = cat.get(pid, {}).get("taskDefaults", {})
            rows.extend(
                await _eval_provider(
                    prov,
                    f"live:{pid}",
                    {
                        "categorization": t_defs.get("categorization", "gpt-4o-mini"),
                        "quick_parse": t_defs.get("quick_parse", "gpt-4o-mini"),
                        "ocr": t_defs.get("ocr", "gpt-4o"),
                        "chat": t_defs.get("chat", "gpt-4o"),
                    },
                    dataset,
                )
            )
    return rows


def render_table(rows: list[dict[str, Any]]) -> str:
    header = (
        "| Target | Task | Cases | Accuracy | Schema Valid | p50 (ms) | p95 (ms) | "
        "In Tok | Out Tok | Est. Cost (USD) |\n"
        "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|"
    )
    lines = [header]
    for r in rows:
        lines.append(
            f"| `{r['target']}` | `{r['task']}` | {r['cases']} | {r['accuracyPct']}% | "
            f"{r['schemaValidPct']}% | {r['p50Ms']} | {r['p95Ms']} | "
            f"{r['inputTokens']} | {r['outputTokens']} | ${r['costUsd']:.6f} |"
        )
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description="FinSpace AI Evaluation Harness")
    parser.add_argument("--live", action="store_true", help="Benchmark live configured providers")
    parser.add_argument("--json-out", type=str, default=None, help="Optional JSON output path")
    args = parser.parse_args()

    rows = asyncio.run(run_evaluation(include_live=args.live))
    print(render_table(rows))
    if args.json_out:
        Path(args.json_out).write_text(json.dumps(rows, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
