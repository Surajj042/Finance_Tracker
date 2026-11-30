"""AI copilot service — parity port of gemini-service.ts: Gemini categorization
with keyword-heuristic fallback, cash-flow forecasting, anomaly detection, and
natural-language query parsing. Future AI features extend app/services/ai/."""

from datetime import UTC, datetime, timedelta
from urllib.parse import quote

import httpx

from app.core.config import get_settings

settings = get_settings()

GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent"

_RULES: list[tuple[list[str], str]] = [
    (["grocery", "supermarket", "mart", "bhatbhateni", "walmart", "trader joe", "costco", "whole foods", "vegetable", "meat", "milk"], "Groceries & Food"),
    (["restaurant", "cafe", "coffee", "starbucks", "mcdonald", "burger", "pizza", "bakery", "bar", "kitchen", "diner", "bhoj", "foodmandu"], "Dining & Drinks"),
    (["fuel", "petrol", "gas", "uber", "lyft", "pathao", "indrive", "taxi", "parking", "subway", "transit", "metro"], "Transportation"),
    (["rent", "mortgage", "apartment", "housing", "lease"], "Housing & Rent"),
    (["electricity", "water", "internet", "wifi", "worldlink", "vianet", "nea", "khanepani", "utility", "telecom", "ntc", "ncell"], "Utilities & Bills"),
    (["netflix", "spotify", "cinema", "qfx", "steam", "game", "movie", "theatre", "concert", "hulu", "disney"], "Entertainment"),
    (["hospital", "pharmacy", "medicine", "clinic", "dental", "doctor", "gym", "fitness", "wellness"], "Health & Wellness"),
    (["salary", "payroll", "wages", "employer", "remittance"], "Salary & Wages"),
    (["dividend", "nepse", "interest", "capital gain", "t-bill", "debenture"], "Investments & Dividends"),
    (["freelance", "upwork", "fiverr", "contract", "consulting"], "Freelance & Extra"),
    (["amazon", "daraz", "ebay", "cloth", "apparel", "shoes", "electronics"], "Shopping"),
]


async def categorize_merchant(
    merchant: str, available_categories: list[dict]
) -> dict:
    """Gemini categorization with the high-precision heuristic fallback."""
    clean = merchant.strip()
    if not clean or not available_categories:
        first = available_categories[0] if available_categories else {}
        return {
            "categoryId": first.get("id", ""),
            "categoryName": first.get("name", "Uncategorized"),
            "confidence": 0,
            "reasoning": "Insufficient input or no categories available",
        }

    if settings.gemini_api_key:
        try:
            names = ", ".join(
                f'"{c["name"]}" (id: {c["id"]}, type: {c["type"]})'
                for c in available_categories
            )
            prompt = (
                f'You are a financial accounting intelligence agent. Given the merchant or '
                f'description: "{clean}", classify it into exactly one of these user categories: '
                f"[{names}]. Reply ONLY with valid JSON format: "
                f'{{"categoryId": "<uuid>", "categoryName": "<name>", "confidence": <float 0-1>, '
                f'"reasoning": "<short sentence>"}}'
            )
            async with httpx.AsyncClient(timeout=15) as client:
                res = await client.post(
                    f"{GEMINI_API_URL}?key={settings.gemini_api_key}",
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {
                            "responseMimeType": "application/json",
                            "temperature": 0.1,
                        },
                    },
                )
            if res.status_code == 200:
                candidate = (
                    res.json().get("candidates", [{}])[0]
                    .get("content", {}).get("parts", [{}])[0].get("text")
                )
                if candidate:
                    import json

                    parsed = json.loads(candidate)
                    matched = next(
                        (c for c in available_categories
                         if c["id"] == parsed.get("categoryId")
                         or c["name"].lower() == (parsed.get("categoryName") or "").lower()),
                        None,
                    )
                    if matched:
                        return {
                            "categoryId": matched["id"],
                            "categoryName": matched["name"],
                            "confidence": parsed.get("confidence") or 0.9,
                            "reasoning": parsed.get("reasoning") or "Classified via Gemini Copilot",
                        }
        except (httpx.HTTPError, ValueError, KeyError):
            pass  # fall through to heuristics

    lower = clean.lower()
    for keywords, category_match in _RULES:
        if any(kw in lower for kw in keywords):
            match = next(
                (c for c in available_categories
                 if c["name"].lower() == category_match.lower()),
                None,
            )
            if match:
                return {
                    "categoryId": match["id"],
                    "categoryName": match["name"],
                    "confidence": 0.85,
                    "reasoning": f'Matched via merchant keywords "{clean}"',
                }

    default = next((c for c in available_categories if c["type"] == "expense"), None) \
        or (available_categories[0] if available_categories else None)
    return {
        "categoryId": default["id"] if default else "",
        "categoryName": default["name"] if default else "Uncategorized",
        "confidence": 0.5,
        "reasoning": "Default fallback category",
    }


def _as_utc(value) -> datetime:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=UTC)
    parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)


def forecast_cash_flow(
    transactions: list[dict], current_total_balance_minor: int
) -> dict:
    """Parity port of forecastCashFlow (all amounts in minor units)."""
    now = datetime.now(UTC)
    cutoff = now - timedelta(days=30)

    recent = [t for t in transactions if _as_utc(t["date"]) >= cutoff]
    income = sum(
        abs(t["amount"]) for t in recent
        if t["type"] != "transfer" and (t["type"] == "income" or t["amount"] > 0)
    )
    expense = sum(
        abs(t["amount"]) for t in recent
        if t["type"] != "transfer" and (t["type"] == "expense" or t["amount"] < 0)
    )
    net = income - expense
    burn_daily = round(expense / 30)
    runway = round(max(0, current_total_balance_minor) / burn_daily) if burn_daily > 0 else 999

    warnings: list[str] = []
    recommendations: list[str] = []
    if expense > income > 0:
        warnings.append(f"Monthly spending exceeds income by {(expense - income) / 100:.2f}.")
        recommendations.append("Review non-essential subscription and dining expenses to balance liquidity.")
    if runway < 60 and burn_daily > 0:
        warnings.append(f"Estimated cash runway is under 60 days ({runway} days remaining at current burn).")
        recommendations.append("Prioritize building a 3-to-6 month emergency cash reserve in a high-yield account.")
    elif runway >= 180:
        recommendations.append("Strong cash reserves. Consider deploying excess liquidity into dividend-yielding NEPSE equities or fixed deposits.")

    return {
        "projectedIncomeCents": income,
        "projectedExpenseCents": expense,
        "projectedNetSavingsCents": net,
        "burnRateDailyCents": burn_daily,
        "runwayDays": runway,
        "liquidityWarnings": warnings,
        "recommendations": recommendations,
    }


def detect_spending_anomalies(transactions: list[dict]) -> list[dict]:
    """Parity port of detectSpendingAnomalies (surge + duplicate-charge detection)."""
    anomalies: list[dict] = []
    expenses = [
        t for t in transactions
        if t["type"] != "transfer" and (t["amount"] < 0 or t["type"] == "expense")
    ]

    history: dict[str, list[int]] = {}
    for t in expenses:
        merchant = (t.get("merchant") or "Unknown").strip().lower()
        history.setdefault(merchant, []).append(abs(t["amount"]))

    recent = expenses[:50]
    for t in recent:
        merchant = (t.get("merchant") or "Unknown").strip().lower()
        cents = abs(t["amount"])
        series = history.get(merchant, [])
        if len(series) >= 3:
            avg = sum(series) / len(series)
            if cents > avg * 2.5 and cents - avg > 5000:
                anomalies.append({
                    "transactionId": t.get("id"),
                    "merchant": t.get("merchant") or "Unknown",
                    "amountCents": cents,
                    "anomalyType": "price_surge",
                    "severity": "high" if cents > avg * 4 else "medium",
                    "description": (
                        f"Price surge: {t.get('merchant')} charged {cents / 100:.2f}, "
                        f"which is {cents / avg:.1f}x higher than your average ({avg / 100:.2f})."
                    ),
                })

    limit = min(len(recent), 30)
    for i in range(limit):
        for j in range(i + 1, limit):
            a, b = recent[i], recent[j]
            a_m = a.get("merchant")
            b_m = b.get("merchant")
            if a_m and b_m and a_m.lower() == b_m.lower() and abs(a["amount"]) == abs(b["amount"]):
                a_time = _as_utc(a["date"])
                b_time = _as_utc(b["date"])
                if abs((a_time - b_time).total_seconds()) <= 48 * 3600:
                    anomalies.append({
                        "transactionId": a.get("id"),
                        "merchant": a_m,
                        "amountCents": abs(a["amount"]),
                        "anomalyType": "duplicate_subscription",
                        "severity": "high",
                        "description": (
                            f'Potential duplicate charge: "{a_m}" billed '
                            f"{abs(a['amount']) / 100:.2f} twice within 48 hours."
                        ),
                    })
                    break

    return anomalies[:10]


def parse_natural_language_query(query: str) -> dict:
    """Parity port of parseNaturalLanguageQuery (command-palette router)."""
    q = query.lower().strip()

    def nav(target: str, title: str, summary: str) -> dict:
        return {"actionType": "navigate", "targetUrl": target, "title": title, "summary": summary}

    if any(kw in q for kw in ("nepse", "share", "stock", "market")):
        return nav("/dashboard/investments", "NEPSE Securities & Market",
                   "View real-time Nepal Stock Exchange market index, gainers/losers, and sub-indices.")
    if any(kw in q for kw in ("portfolio", "holdings", "wac", "dividend")):
        return nav("/dashboard/investments/portfolios", "Equity Portfolios & WAC Cost Basis",
                   "Manage stock positions, calculate SEBON capital gains, and record buy/sell transactions.")
    if any(kw in q for kw in ("budget", "envelope", "limit")):
        return nav("/dashboard/budgets", "Category Envelopes & Budgets",
                   "Review real-time monthly spending against envelope thresholds.")
    if any(kw in q for kw in ("goal", "saving", "target")):
        return nav("/dashboard/goals", "Savings Goals & Milestones",
                   "Track goal progress, deposit contributions, and celebrate targets.")
    if any(kw in q for kw in ("csv", "export", "backup", "archive")):
        return nav("/profile/data-export", "Data Portability & CSV Export",
                   "Download instant transaction CSV or complete JSON data archive.")
    if any(kw in q for kw in ("theme", "dark", "light", "accent")):
        return nav("/profile/appearance", "Appearance & Themes",
                   "Customize dark cinematic theme, dynamic accent colors, and navigation layout.")

    encoded = quote(query.strip())
    return {
        "actionType": "filter",
        "targetUrl": f"/dashboard/transactions?q={encoded}",
        "title": f'Search Transactions: "{query}"',
        "summary": f'Filter ledger history for transactions matching "{query}".',
    }
