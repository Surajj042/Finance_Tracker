"""Foreign-exchange conversion service (DECISION-05 / AUD-013).

Policy:
- Balance / current Net Worth / outstanding IOUs -> spot FX rate (latest as_of_date).
- Transaction flows (Dashboard / Reports / Budgets / Cross-currency transfers)
  -> historical FX rate at the transaction date (nearest as_of_date <= tx_date,
  falling back to earliest known rate when a transaction predates the seed).
- All calculations use exact Decimal arithmetic with symmetric half-away-from-zero
  rounding (`ROUND_HALF_UP` on magnitude) to target minor units.
"""

from __future__ import annotations

from bisect import bisect_right
from datetime import date, datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Iterable

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.ledger import FxRate
from app.utils.money import get_currency_minor_scale

# Built-in fallback rates if `fx_rates` table has no rows yet (matches migration seed).
_DEFAULT_USD_QUOTES: dict[str, Decimal] = {
    "USD": Decimal("1.0"),
    "NPR": Decimal("135.0"),
    "INR": Decimal("84.0"),
    "EUR": Decimal("0.92"),
    "GBP": Decimal("0.79"),
    "JPY": Decimal("150.0"),
    "CAD": Decimal("1.38"),
    "AUD": Decimal("1.53"),
    "BHD": Decimal("0.376"),
    "KWD": Decimal("0.307"),
}


def _round_half_away_int(value: Decimal) -> int:
    if value >= 0:
        return int(value.quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    return -int((-value).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def _coerce_date(value: date | datetime | str | None) -> date | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    s = value.strip()[:10]
    try:
        return date.fromisoformat(s)
    except ValueError:
        return None


class FxTable:
    """Indexed in-memory historical + spot FX table."""

    def __init__(self, rows: Iterable[FxRate] | None = None) -> None:
        self._pairs: dict[tuple[str, str], list[tuple[date, Decimal]]] = {}
        self._currencies: set[str] = set()
        if rows:
            for r in rows:
                b = (r.base_currency or "").strip().upper()
                q = (r.quote_currency or "").strip().upper()
                if not b or not q:
                    continue
                rate_dec = Decimal(str(r.rate))
                if rate_dec <= 0:
                    continue
                d = _coerce_date(r.as_of_date) or date(2026, 1, 1)
                self._pairs.setdefault((b, q), []).append((d, rate_dec))
                self._currencies.add(b)
                self._currencies.add(q)

        for entries in self._pairs.values():
            entries.sort(key=lambda item: item[0])

    def _direct_rate(
        self, from_cur: str, to_cur: str, on_date: date | None
    ) -> Decimal | None:
        entries = self._pairs.get((from_cur, to_cur))
        if entries:
            if on_date is None:
                return entries[-1][1]
            dates = [e[0] for e in entries]
            idx = bisect_right(dates, on_date)
            return entries[idx - 1][1] if idx > 0 else entries[0][1]

        inv = self._pairs.get((to_cur, from_cur))
        if inv:
            if on_date is None:
                val = inv[-1][1]
            else:
                dates = [e[0] for e in inv]
                idx = bisect_right(dates, on_date)
                val = inv[idx - 1][1] if idx > 0 else inv[0][1]
            return Decimal("1") / val if val > 0 else None
        return None

    def rate(
        self,
        from_currency: str | None,
        to_currency: str | None,
        on_date: date | datetime | str | None = None,
    ) -> Decimal | None:
        """FX multiplier `1 unit of from_currency -> to_currency`."""
        src = (from_currency or "").strip().upper()
        dst = (to_currency or "").strip().upper()
        if not src or not dst:
            return Decimal("1") if src == dst else None
        if src == dst:
            return Decimal("1")

        target_d = _coerce_date(on_date)
        direct = self._direct_rate(src, dst, target_d)
        if direct is not None:
            return direct

        # Cross-rate via USD pivot
        if src != "USD" and dst != "USD":
            to_usd = self._direct_rate(src, "USD", target_d)
            from_usd = self._direct_rate("USD", dst, target_d)
            if to_usd is not None and from_usd is not None:
                return to_usd * from_usd

        # Fallback seed quotes if fx_rates table has no rows for known core currencies
        if not self._pairs and src in _DEFAULT_USD_QUOTES and dst in _DEFAULT_USD_QUOTES:
            return _DEFAULT_USD_QUOTES[dst] / _DEFAULT_USD_QUOTES[src]

        return None

    def convert_minor(
        self,
        amount_minor: int,
        from_currency: str | None,
        to_currency: str | None,
        on_date: date | datetime | str | None = None,
    ) -> int | None:
        """Convert minor units from `from_currency` to `to_currency`."""
        src = (from_currency or "").strip().upper()
        dst = (to_currency or "").strip().upper()
        if not src or not dst or src == dst:
            return int(amount_minor)

        fx_rate = self.rate(src, dst, on_date=on_date)
        if fx_rate is None:
            return None

        src_scale = Decimal(get_currency_minor_scale(src))
        dst_scale = Decimal(get_currency_minor_scale(dst))
        major_src = Decimal(int(amount_minor)) / src_scale
        minor_dst = major_src * fx_rate * dst_scale
        return _round_half_away_int(minor_dst)

    def spot_rates_to_base(self, base_currency: str | None) -> dict[str, float]:
        """Map `currency -> float(rate to convert 1 unit into base_currency)`."""
        base = (base_currency or "NPR").strip().upper()
        codes = set(self._currencies) | set(_DEFAULT_USD_QUOTES.keys()) | {base}
        out: dict[str, float] = {}
        for code in sorted(codes):
            r = self.rate(code, base, on_date=None)
            if r is not None:
                out[code] = float(r.quantize(Decimal("0.00000001"), rounding=ROUND_HALF_UP))
        return out


def fx_rates_task():
    async def run(session: AsyncSession) -> list[FxRate]:
        return list((await session.execute(select(FxRate))).scalars().all())

    return run


async def load_fx_table(session: AsyncSession) -> FxTable:
    rows = list((await session.execute(select(FxRate))).scalars().all())
    return FxTable(rows)
