import { describe, it, expect } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import { PreferencesProvider } from "@/components/providers/preferences-provider";
import { RecentTransactionsWidget, PortfolioHoldingsWidget } from "@/components/dashboard/widgets";

describe("Financial Preferences in Dashboard Widgets", () => {
  it("RecentTransactionsWidget renders amount formatted with active currency and grouping preferences", () => {
    const tx = [
      {
        id: "tx-1",
        amount: -12500000,
        type: "expense",
        merchant: "Kathmandu Tech",
        date: "2026-11-20T12:00:00",
      },
    ];

    render(
      <PreferencesProvider initialPreferences={{ currency: "NPR", numberFormatting: "indian", decimalPrecision: "2" }}>
        <RecentTransactionsWidget
          transactions={tx}
          categories={[]}
        />
      </PreferencesProvider>
    );

    expect(screen.getByText("-Rs. 1,25,000.00")).toBeInTheDocument();
  });

  it("PortfolioHoldingsWidget formats total holding value according to user financial preferences", () => {
    const holdings = [
      {
        symbol: "NABIL",
        quantity: 100,
        avgBuyPrice: 50000,
      },
    ];

    render(
      <PreferencesProvider initialPreferences={{ currency: "EUR", numberFormatting: "period", decimalPrecision: "2" }}>
        <PortfolioHoldingsWidget
          holdings={holdings}
          marketData={{
            allStocks: [{ symbol: "NABIL", ltp: 600, companyName: "Nabil Bank" }],
            marketStatus: { status: "OPEN", nepseIndex: 2800, pointChange: 10, percentageChange: 0.5 },
            gainers: [],
            losers: [],
          } as never}
        />
      </PreferencesProvider>
    );

    expect(screen.getAllByText("€60.000,00").length).toBeGreaterThan(0);
  });
});
