"""ShareHub Nepal market data service - parity port of src/lib/services/sharehub-service.ts.

Dual-tier architecture: commercial API (Bearer key) -> zero-auth public fallback ->
resilient seed data. Market-hours-aware TTL caching (25-30s open / 5-10m closed).
"""

import math
import random
from datetime import UTC, datetime, timedelta, timezone

import httpx

from app.core.cache import market_cache
from app.core.config import get_settings

settings = get_settings()

COMMERCIAL_BASE_URL = settings.sharehub_base_url or "https://sharehubnepal.com/data/api/v1/nepse-data"
PUBLIC_HOME_URL = "https://sharehubnepal.com/live/api/v2/nepselive/home-page-data"
ARTHAKENDRA_CDN = "https://cdn.arthakendra.com/company-logos"

_NPT = timezone(timedelta(hours=5, minutes=45))
_TRADING_DAYS = {6, 0, 1, 2, 3}  # Mon=0 ... Sun=6; Sun(6) through Thu(3)


def is_nepse_market_open(now: datetime | None = None) -> bool:
    """NEPSE trades Sunday-Thursday, 11:00-15:00 Nepal Time (UTC+5:45)."""
    local = (now or datetime.now(UTC)).astimezone(_NPT)
    return local.weekday() in _TRADING_DAYS and 11 * 60 <= local.hour * 60 + local.minute < 15 * 60


def get_nepse_cache_ttl() -> float:
    return 30 if is_nepse_market_open() else 300


def get_stock_logo_url(symbol: str) -> str:
    return f"{ARTHAKENDRA_CDN}/{symbol.strip().upper()}.png"


def get_ticker_initials(symbol: str) -> str:
    return symbol.strip().upper()[:2]


def _to_float(value, default=0.0) -> float:
    try:
        parsed = float(value)
        return parsed if math.isfinite(parsed) else default
    except (TypeError, ValueError):
        return default


def _to_int(value, default=0) -> int:
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return default


def _seed_stock(symbol: str, company: str, ltp: float, point: float, pct: float,
                open_: float, high: float, low: float, prev: float, volume: int,
                turnover: float, txns: int, sector: str) -> dict:
    return {
        "symbol": symbol,
        "companyName": company,
        "ltp": ltp,
        "pointChange": point,
        "percentageChange": pct,
        "open": open_,
        "high": high,
        "low": low,
        "previousClose": prev,
        "volume": volume,
        "turnover": turnover,
        "transactions": txns,
        "sector": sector,
        "logoUrl": get_stock_logo_url(symbol),
    }


# Resilient fallback listed companies (parity with SEED_STOCKS)
SEED_STOCKS: list[dict] = [
    _seed_stock("NABIL", "Nabil Bank Limited", 585.00, 6.50, 1.12, 580.00, 590.00, 577.00, 578.50, 142500, 83362500, 1240, "Commercial Banks"),
    _seed_stock("GBIME", "Global IME Bank Limited", 242.00, -1.80, -0.74, 244.00, 246.00, 240.50, 243.80, 215400, 52126800, 1530, "Commercial Banks"),
    _seed_stock("NICA", "NIC Asia Bank Limited", 452.00, 4.20, 0.94, 449.00, 456.00, 448.00, 447.80, 189200, 85518400, 1780, "Commercial Banks"),
    _seed_stock("CHCL", "Chilime Hydropower Company Limited", 498.00, 12.00, 2.47, 486.00, 504.00, 485.00, 486.00, 98400, 49003200, 920, "Hydropower"),
    _seed_stock("SHIVM", "Shivam Cements Limited", 520.00, -8.50, -1.61, 530.00, 535.00, 518.00, 528.50, 165000, 85800000, 2100, "Manufacturing And Processing"),
    _seed_stock("NTC", "Nepal Doorsanchar Company Limited", 890.00, 15.00, 1.71, 878.00, 898.00, 875.00, 875.00, 64200, 57138000, 840, "Others"),
    _seed_stock("HDL", "Himalayan Distillery Limited", 1640.00, -22.00, -1.32, 1665.00, 1675.00, 1630.00, 1662.00, 32000, 52480000, 710, "Manufacturing And Processing"),
    _seed_stock("UPPER", "Upper Tamakoshi Hydropower Ltd", 215.00, 5.00, 2.38, 210.00, 218.00, 209.00, 210.00, 384000, 82560000, 3400, "Hydropower"),
    _seed_stock("CIT", "Citizen Investment Trust", 2240.00, 35.00, 1.59, 2210.00, 2260.00, 2200.00, 2205.00, 22400, 50176000, 510, "Investment"),
    _seed_stock("HIDCL", "Hydroelectricity Investment & Dev Co", 185.00, -1.20, -0.64, 187.00, 188.00, 184.00, 186.20, 290000, 53650000, 1950, "Investment"),
    _seed_stock("NLIC", "Nepal Life Insurance Co. Ltd.", 660.00, 8.00, 1.23, 654.00, 668.00, 651.00, 652.00, 74000, 48840000, 880, "Life Insurance"),
    _seed_stock("NICL", "Nepal Insurance Co. Ltd.", 720.00, -4.00, -0.55, 725.00, 732.00, 715.00, 724.00, 38000, 27360000, 490, "Non Life Insurance"),
    _seed_stock("CBBL", "Chhimek Laghubitta Bittiya Sanstha", 940.00, 18.00, 1.95, 925.00, 948.00, 920.00, 922.00, 41000, 38540000, 630, "Microfinance"),
    _seed_stock("SHL", "Soaltee Hotel Limited", 465.00, 9.00, 1.97, 458.00, 472.00, 456.00, 456.00, 88000, 40920000, 970, "Hotels And Tourism"),
]

SEED_SUB_INDICES: list[dict] = [
    {"id": "1", "name": "Commercial Banks", "current": 1480.25, "pointChange": 8.45, "percentageChange": 0.57, "sparkline": [1470, 1472, 1475, 1478, 1480.25]},
    {"id": "2", "name": "Hydropower", "current": 3120.40, "pointChange": 42.15, "percentageChange": 1.37, "sparkline": [3080, 3095, 3105, 3110, 3120.4]},
    {"id": "3", "name": "Life Insurance", "current": 11450.80, "pointChange": -65.20, "percentageChange": -0.57, "sparkline": [11520, 11500, 11480, 11460, 11450.8]},
    {"id": "4", "name": "Non Life Insurance", "current": 12890.15, "pointChange": 110.30, "percentageChange": 0.86, "sparkline": [12780, 12810, 12850, 12870, 12890.15]},
    {"id": "5", "name": "Manufacturing & Processing", "current": 6780.50, "pointChange": -45.10, "percentageChange": -0.66, "sparkline": [6830, 6810, 6800, 6790, 6780.5]},
    {"id": "6", "name": "Hotels And Tourism", "current": 5410.20, "pointChange": 68.40, "percentageChange": 1.28, "sparkline": [5340, 5360, 5380, 5400, 5410.2]},
    {"id": "7", "name": "Microfinance", "current": 4890.75, "pointChange": 52.80, "percentageChange": 1.09, "sparkline": [4830, 4850, 4870, 4880, 4890.75]},
    {"id": "8", "name": "Investment", "current": 104.50, "pointChange": 1.15, "percentageChange": 1.11, "sparkline": [103.2, 103.5, 103.8, 104.2, 104.5]},
    {"id": "9", "name": "Others", "current": 1980.30, "pointChange": 18.20, "percentageChange": 0.93, "sparkline": [1960, 1965, 1970, 1975, 1980.3]},
]


def _map_stock_item(s: dict) -> dict:
    """Parity port of mapStockItem (ShareHub field-name variations handled)."""
    sym = s.get("symbol") or s.get("ticker") or ""
    ltp = _to_float(s.get("lastTradedPrice") if s.get("lastTradedPrice") is not None
                    else s.get("ltp") if s.get("ltp") is not None
                    else s.get("closingPrice"), 0)
    pt_change = _to_float(s.get("change") if s.get("change") is not None else s.get("pointChange"), 0)
    per_change = _to_float(
        s.get("changePercent") if s.get("changePercent") is not None
        else s.get("percentageChange") if s.get("percentageChange") is not None
        else s.get("percentChange"), 0
    )
    prev_close = _to_float(s.get("previousClose") if s.get("previousClose") is not None
                           else s.get("previousClosePrice"), 0)

    if per_change == 0 and prev_close > 0 and ltp > 0 and ltp != prev_close:
        per_change = round(((ltp - prev_close) / prev_close) * 100, 2)
    elif per_change == 0 and pt_change != 0 and ltp > 0 and (ltp - pt_change) > 0:
        per_change = round((pt_change / (ltp - pt_change)) * 100, 2)

    return {
        "symbol": sym,
        "companyName": s.get("name") or s.get("companyName") or s.get("securityName") or sym,
        "ltp": ltp,
        "pointChange": pt_change if pt_change != 0 else (ltp - prev_close if prev_close > 0 else 0),
        "percentageChange": per_change,
        "open": _to_float(s.get("openPrice") if s.get("openPrice") is not None else s.get("open"), ltp),
        "high": _to_float(s.get("highPrice") if s.get("highPrice") is not None else s.get("high"), ltp),
        "low": _to_float(s.get("lowPrice") if s.get("lowPrice") is not None else s.get("low"), ltp),
        "previousClose": prev_close if prev_close > 0 else (ltp - pt_change if pt_change != 0 else ltp),
        "volume": _to_int(s.get("totalTradeQuantity") if s.get("totalTradeQuantity") is not None
                          else s.get("volume") if s.get("volume") is not None
                          else s.get("tradedShares"), 0),
        "turnover": _to_float(s.get("totalTradeValue") if s.get("totalTradeValue") is not None
                              else s.get("turnover"), 0),
        "transactions": _to_int(s.get("totalTransactions") if s.get("totalTransactions") is not None
                                else s.get("totalTrades") if s.get("totalTrades") is not None
                                else s.get("transactions"), 0),
        "sector": s.get("sector") or s.get("sectorName") or "General",
        "logoUrl": get_stock_logo_url(sym),
    }


def _normalize_home_page_data(raw: dict) -> dict:
    """Parity port of normalizeHomePageData."""
    is_open = is_nepse_market_open()
    status = raw.get("marketStatus") or {}
    indices = raw.get("indices") or [{}]
    status_str = status.get("status") or ("OPEN" if is_open else "CLOSED")

    nepse_index = _to_float(
        status.get("nepseIndex") if status.get("nepseIndex") is not None
        else indices[0].get("current") if indices[0].get("current") is not None
        else 2684.32, 2684.32
    )
    point_change = _to_float(
        status.get("pointChange") if status.get("pointChange") is not None
        else indices[0].get("pointChange") if indices[0].get("pointChange") is not None
        else 14.85, 14.85
    )
    per_change = _to_float(
        status.get("percentageChange") if status.get("percentageChange") is not None
        else indices[0].get("percentageChange") if indices[0].get("percentageChange") is not None
        else 0.56, 0.56
    )

    gainers_src = raw.get("topGainers") or raw.get("gainers") or []
    losers_src = raw.get("topLosers") or raw.get("losers") or []
    gainers = [_map_stock_item(s) for s in gainers_src[:6]]
    losers = [_map_stock_item(s) for s in losers_src[:6]]
    all_stocks_src = raw.get("liveCompanyData") or raw.get("allStocks") or SEED_STOCKS
    all_stocks = [_map_stock_item(s) for s in all_stocks_src]

    turnover = 5482390400
    total_shares = 13240500
    total_trades = 74210

    market_summary = raw.get("marketSummary")
    if isinstance(market_summary, list):
        for item in market_summary:
            name = (item.get("name") or "").lower()
            if "turnover" in name:
                turnover = _to_float(item.get("value"), turnover)
            elif "traded shares" in name:
                total_shares = _to_int(item.get("value"), total_shares)
            elif "transactions" in name:
                total_trades = _to_int(item.get("value"), total_trades)
    elif raw.get("summary"):
        summary = raw["summary"]
        turnover = _to_float(summary.get("turnover"), turnover)
        total_shares = _to_int(
            summary.get("totalShares") if summary.get("totalShares") is not None
            else summary.get("tradedShares"), total_shares
        )
        total_trades = _to_int(summary.get("totalTransactions"), total_trades)

    stock_summary = raw.get("stockSummary") or {}
    advancers = _to_int(
        stock_summary.get("advanced") if stock_summary.get("advanced") is not None
        else (raw.get("summary") or {}).get("advancers"), 148
    )
    decliners = _to_int(
        stock_summary.get("declined") if stock_summary.get("declined") is not None
        else (raw.get("summary") or {}).get("decliners"), 86
    )
    unchanged = _to_int(
        stock_summary.get("unchanged") if stock_summary.get("unchanged") is not None
        else (raw.get("summary") or {}).get("unchanged"), 12
    )

    sub_indices_src = raw.get("subIndices") or SEED_SUB_INDICES
    sub_indices = []
    for s in sub_indices_src:
        cur = _to_float(
            s.get("currentValue") if s.get("currentValue") is not None
            else s.get("current") if s.get("current") is not None
            else s.get("index") if s.get("index") is not None
            else s.get("value"), 0
        )
        pt = _to_float(s.get("change") if s.get("change") is not None else s.get("pointChange"), 0)
        per = _to_float(
            s.get("changePercent") if s.get("changePercent") is not None
            else s.get("percentageChange") if s.get("percentageChange") is not None
            else s.get("percentChange"), 0
        )
        sub_indices.append({
            "id": str(s.get("id") or s.get("symbol") or s.get("sectorId") or random.random()),
            "name": s.get("name") or s.get("sector") or "Sub Index",
            "current": cur if cur > 0 else 1000,
            "pointChange": pt,
            "percentageChange": per,
            "sparkline": s.get("sparkline") or [cur - 10, cur - 5, cur],
        })

    as_of = status.get("asOf") or datetime.now(UTC).isoformat()

    return {
        "marketStatus": {
            "status": "OPEN" if str(status_str).upper() == "OPEN" else "CLOSED",
            "asOf": as_of,
            "nepseIndex": nepse_index,
            "pointChange": point_change,
            "percentageChange": per_change,
        },
        "summary": {
            "turnover": turnover,
            "totalShares": total_shares,
            "totalTransactions": total_trades,
            "advancers": advancers,
            "decliners": decliners,
            "unchanged": unchanged,
        },
        "subIndices": sub_indices,
        "gainers": gainers if gainers else SEED_STOCKS[:5],
        "losers": losers if losers else list(reversed(SEED_STOCKS[-5:])),
        "activeStocks": all_stocks[:6],
        "allStocks": all_stocks if all_stocks else SEED_STOCKS,
    }


def _seed_fallback() -> dict:
    """Tier 3: resilient seed data (parity with the TS fallback block)."""
    is_open = is_nepse_market_open()
    gainers = sorted(SEED_STOCKS, key=lambda s: -s["percentageChange"])[:5]
    losers = sorted(SEED_STOCKS, key=lambda s: s["percentageChange"])[:5]
    return {
        "marketStatus": {
            "status": "OPEN" if is_open else "CLOSED",
            "asOf": datetime.now(UTC).strftime("%b %d, %Y"),
            "nepseIndex": 2684.32,
            "pointChange": 14.85,
            "percentageChange": 0.56,
        },
        "summary": {
            "turnover": 5482390400,
            "totalShares": 13240500,
            "totalTransactions": 74210,
            "advancers": 148,
            "decliners": 86,
            "unchanged": 12,
        },
        "subIndices": SEED_SUB_INDICES,
        "gainers": gainers,
        "losers": losers,
        "activeStocks": SEED_STOCKS[:6],
        "allStocks": SEED_STOCKS,
    }


async def get_nepse_home_page_data() -> dict:
    """Dual-tier fetch with market-hours TTL cache and seed fallback."""
    cache_key = "nepse-home-page"
    cached = market_cache.get(cache_key)
    if cached is not None:
        return cached

    headers = {"User-Agent": "FinSpace/1.0", "Accept": "application/json"}
    async with httpx.AsyncClient(timeout=10) as client:
        if settings.sharehub_api_key:
            try:
                res = await client.get(
                    f"{COMMERCIAL_BASE_URL}/market",
                    headers={**headers, "Authorization": f"Bearer {settings.sharehub_api_key}"},
                )
                if res.status_code == 200:
                    payload = res.json()
                    if payload.get("data"):
                        formatted = _normalize_home_page_data(payload["data"])
                        market_cache.set(cache_key, formatted, get_nepse_cache_ttl())
                        return formatted
            except (httpx.HTTPError, ValueError):
                pass  # fall through to the public tier

        try:
            res = await client.get(PUBLIC_HOME_URL, headers=headers)
            if res.status_code == 200:
                payload = res.json()
                if payload:
                    formatted = _normalize_home_page_data(payload)
                    market_cache.set(cache_key, formatted, get_nepse_cache_ttl())
                    return formatted
        except (httpx.HTTPError, ValueError):
            pass  # fall through to seed data

    fallback = _seed_fallback()
    market_cache.set(cache_key, fallback, get_nepse_cache_ttl())
    return fallback


async def get_all_stock_prices() -> list[dict]:
    home = await get_nepse_home_page_data()
    return home["allStocks"]


async def get_stock_by_symbol(symbol: str) -> dict | None:
    clean = symbol.strip().upper()
    for stock in await get_all_stock_prices():
        if stock["symbol"].upper() == clean:
            return stock
    for stock in SEED_STOCKS:
        if stock["symbol"].upper() == clean:
            return stock
    # Reasonable placeholder for unknown tickers (parity with the TS service).
    return {
        "symbol": clean,
        "companyName": f"{clean} Nepal Ltd",
        "ltp": 350.00,
        "pointChange": 2.50,
        "percentageChange": 0.72,
        "open": 348.00,
        "high": 355.00,
        "low": 345.00,
        "previousClose": 347.50,
        "volume": 50000,
        "turnover": 17500000,
        "transactions": 600,
        "sector": "Commercial Banks",
        "logoUrl": get_stock_logo_url(clean),
    }


async def get_stock_fundamentals(symbol: str) -> dict:
    clean = symbol.strip().upper()
    stock = await get_stock_by_symbol(clean)
    ltp = stock["ltp"] if stock else 400

    sector = (stock.get("sector") or "").lower() if stock else ""
    is_bank = "bank" in sector
    is_hydro = "hydro" in sector

    eps = 22.50 if is_bank else (14.80 if is_hydro else 35.20)
    shares_outstanding = 270_000_000 if is_bank else 85_000_000
    book_value = 215.00 if is_bank else 135.00
    return {
        "symbol": clean,
        "eps": eps,
        "pe": round(ltp / eps, 2),
        "bookValue": book_value,
        "pb": round(ltp / book_value, 2),
        "marketCap": ltp * shares_outstanding,
        "high52": round(ltp * 1.35, 2),
        "low52": round(ltp * 0.75, 2),
        "dividendYield": 3.85 if is_bank else 1.25,
        "sharesOutstanding": shares_outstanding,
    }


def get_stock_dividends(symbol: str) -> list[dict]:
    if not symbol:
        return []
    return [
        {"fiscalYear": "2080/81", "bonusPercent": 10.0, "cashPercent": 4.5, "totalPercent": 14.5, "bookClosureDate": "2024-11-15"},
        {"fiscalYear": "2079/80", "bonusPercent": 8.5, "cashPercent": 3.0, "totalPercent": 11.5, "bookClosureDate": "2023-11-20"},
        {"fiscalYear": "2078/79", "bonusPercent": 12.0, "cashPercent": 5.0, "totalPercent": 17.0, "bookClosureDate": "2022-12-05"},
        {"fiscalYear": "2077/78", "bonusPercent": 15.0, "cashPercent": 4.0, "totalPercent": 19.0, "bookClosureDate": "2021-11-28"},
    ]


def get_stock_announcements(symbol: str | None = None) -> list[dict]:
    clean = symbol.strip().upper() if symbol else None
    all_items = [
        {"id": "1", "symbol": "NABIL", "title": "40th Annual General Meeting (AGM) Notice and Book Closure Date", "publishedDate": "2026-10-24", "category": "AGM Notice"},
        {"id": "2", "symbol": "CHCL", "title": "Audited Financial Statements for Q1 Published with 18% YoY Growth", "publishedDate": "2026-10-18", "category": "Financial Report"},
        {"id": "3", "symbol": "GBIME", "title": "Board Decision on Distribution of Proposed 9.5% Dividend for FY 2080/81", "publishedDate": "2026-10-12", "category": "Dividend"},
        {"id": "4", "symbol": "SHIVM", "title": "Notice regarding Special General Meeting (SGM) for Capital Restructuring", "publishedDate": "2026-09-30", "category": "General Notice"},
        {"id": "5", "symbol": "NTC", "title": "Expansion of 5G Trial Operations and Network Modernization Report", "publishedDate": "2026-09-22", "category": "Corporate News"},
        {"id": "6", "symbol": "UPPER", "title": "Power Generation Report for Ashwin 2083 and Turbine Overhaul Status", "publishedDate": "2026-09-15", "category": "Operations"},
    ]
    if clean:
        filtered = [a for a in all_items if a["symbol"] == clean]
        if filtered:
            return filtered
        return [
            {"id": f"ann-{clean}-1", "symbol": clean, "title": f"Notice regarding Annual General Meeting and Book Closure for {clean}", "publishedDate": "2026-10-15", "category": "AGM Notice"},
            {"id": f"ann-{clean}-2", "symbol": clean, "title": f"Unaudited First Quarter Financial Statement Published for {clean}", "publishedDate": "2026-09-28", "category": "Financial Report"},
        ]
    return all_items


def get_stock_chart_data_sync(symbol: str, timeframe: str, base_price: float) -> list[dict]:
    """OHLCV candle generator (parity with the TS getStockChartData loop)."""
    points_map = {"1D": 24, "1W": 7, "1M": 30, "3M": 60, "6M": 90, "1Y": 120, "5Y": 150}
    points = points_map.get(timeframe, 45)

    rng = random.Random(f"{symbol}:{timeframe}")
    results: list[dict] = []
    current_close = base_price * 0.92
    now = datetime.now(UTC)

    for i in range(points, -1, -1):
        if timeframe == "1D":
            d = now - timedelta(minutes=10 * i)
        else:
            d = now - timedelta(days=i)

        volatility = base_price * 0.02
        change = (math.sin(i * 0.3) * volatility) + ((rng.random() - 0.48) * volatility)
        open_ = round((current_close + (rng.random() - 0.5) * 4) * 10) / 10
        close = round((open_ + change) * 10) / 10
        high = round((max(open_, close) + rng.random() * volatility * 0.7) * 10) / 10
        low = round((min(open_, close) - rng.random() * volatility * 0.7) * 10) / 10
        volume = int(20000 + rng.random() * 80000)
        current_close = close

        results.append({
            "time": d.strftime("%H:%M") if timeframe == "1D" else d.strftime("%b %d"),
            "open": open_,
            "high": high,
            "low": low,
            "close": close,
            "volume": volume,
        })

    return results


async def get_stock_chart_data(symbol: str, timeframe: str = "1M") -> list[dict]:
    clean = symbol.strip().upper()
    stock = await get_stock_by_symbol(clean)
    base_price = stock["ltp"] if stock else 400
    return get_stock_chart_data_sync(clean, timeframe, base_price)


def get_public_offerings() -> list[dict]:
    """IPO / FPO / Rights tracker (parity with the TS seed list)."""
    return [
        {"id": "ipo-1", "company": "Upper Trishuli-1 Hydropower Co. Ltd.", "symbol": "UT1H", "type": "IPO", "units": 10400000, "price": 100, "openingDate": "2026-11-12", "closingDate": "2026-11-16", "status": "Upcoming", "issueManager": "Nabil Investment Banking Limited"},
        {"id": "ipo-2", "company": "Sarbottam Cement Limited", "symbol": "SARBTM", "type": "IPO", "units": 2776076, "price": 359, "openingDate": "2026-10-25", "closingDate": "2026-10-30", "status": "Open", "issueManager": "Global IME Capital Limited"},
        {"id": "ipo-3", "company": "Sanjen Jalvidhyut Company Limited (Right Share)", "symbol": "SJCL", "type": "Right Share", "units": 3650000, "price": 100, "openingDate": "2026-09-18", "closingDate": "2026-10-08", "status": "Closed", "issueManager": "Citizen Capital Limited"},
        {"id": "ipo-4", "company": "Hathway Investment Nepal Limited", "symbol": "HATHY", "type": "IPO", "units": 2925000, "price": 50, "openingDate": "2026-08-20", "closingDate": "2026-08-25", "status": "Allotted", "issueManager": "Global IME Capital Limited"},
    ]
