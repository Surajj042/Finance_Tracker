import { describe, expect, it } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import { convertMinorUsingBaseRates, formatCompactAxisTick, formatMoney, getCurrencySymbol } from "../currency";
import { toMinorUnits } from "../financial";
import { PreferencesProvider, usePreferences } from "../../components/providers/preferences-provider";

function CurrencyProbe({ cents, currency }: { cents: number; currency: string }) {
  const { formatCurrency } = usePreferences();
  return React.createElement("span", { "data-testid": "formatted" }, formatCurrency(cents, { currency }));
}

describe("AUD Currency Formatting & Decimal Precision", () => {
  it("formats NPR, USD, negative signs, and compact ticks", () => {
    expect(formatMoney(123456, { currency: "NPR" })).toBe("Rs. 1,234.56");
    expect(formatMoney(-123456, { currency: "USD" })).toBe("-$1,234.56");
    expect(formatMoney(0, { currency: "USD", showSign: true })).toBe("+$0.00");
    expect(formatCompactAxisTick(1500000, "Rs.")).toBe("Rs. 1.5M");
    expect(formatCompactAxisTick(2500, "$")).toBe("$2.5k");
  });

  it("formats JPY with 0 decimals when formatMoney is called directly without decimalPrecision", () => {
    // Note: toMinorUnits(1000) stores 100000 because *100 is hardcoded
    expect(toMinorUnits(1000)).toBe(100000);
    expect(formatMoney(100000, { currency: "JPY" })).toBe("¥1,000");
  });

  it("AUD-003: PreferencesProvider.formatCurrency preserves JPY 0-decimal default instead of overriding with '2'", () => {
    render(
      React.createElement(
        PreferencesProvider,
        null,
        React.createElement(CurrencyProbe, { cents: 100000, currency: "JPY" })
      )
    );
    expect(screen.getByTestId("formatted").textContent).toBe("¥1,000");
  });

  it("AUD-003: supports 3-decimal currency BHD without truncating fils or falling back to NPR/USD", () => {
    expect(toMinorUnits(1.234, "BHD")).toBe(1234);
    expect(getCurrencySymbol("BHD")).toBe("BD");
    expect(formatMoney(1234, { currency: "BHD" })).toBe("BD 1.234");
  });

  it("5.B: convertMinorUsingBaseRates scales 2/3-decimal currencies and guards missing rates", () => {
    const rates = { NPR: 1, USD: 135, BHD: 135 / 0.376 };
    expect(convertMinorUsingBaseRates(10000, "USD", "NPR", rates)).toBe(1350000);
    // 1.000 BHD (1000 minor) -> 1 / 0.376 = 2.65957... USD -> 266 cents
    expect(convertMinorUsingBaseRates(1000, "BHD", "USD", rates)).toBe(266);
    expect(convertMinorUsingBaseRates(1000, "XYZ", "NPR", rates)).toBeNull();
  });
});
