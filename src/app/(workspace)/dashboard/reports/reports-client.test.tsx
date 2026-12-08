import { describe, it, expect, beforeEach, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { PreferencesProvider } from "@/components/providers/preferences-provider";
import ReportsClient from "./reports-client";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => "/dashboard/reports",
}));

// Mock resize observer and recharts responsive container
global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

describe("ReportsClient Export Report", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("exports a complete, sanitized CSV with periods, net savings, savings rate %, and summary", () => {
    const yearlyData = [
      {
        month: "Jun",
        year: 2026,
        period: "Jun 2026",
        income: 0,
        expense: 0,
        netSavings: 0,
        netWorth: 11701.61,
        savingsRate: 0,
      },
      {
        month: "Jul",
        year: 2026,
        period: "Jul 2026",
        income: 0,
        expense: 0,
        netSavings: 0,
        netWorth: 11701.61,
        savingsRate: 0,
      },
      {
        month: "Aug",
        year: 2026,
        period: "Aug 2026",
        income: 0,
        expense: 0,
        netSavings: 0,
        netWorth: 11701.61,
        savingsRate: 0,
      },
      {
        month: "Sep",
        year: 2026,
        period: "Sep 2026",
        income: 0,
        expense: 0,
        netSavings: 0,
        netWorth: 11701.61,
        savingsRate: 0,
      },
      {
        month: "Oct",
        year: 2026,
        period: "Oct 2026",
        income: 0,
        expense: 0,
        netSavings: 0,
        netWorth: 11701.61,
        savingsRate: 0,
      },
      {
        month: "Nov",
        year: 2026,
        period: "Nov 2026",
        income: 2100.0,
        expense: 8273.45,
        netSavings: -6173.45,
        netWorth: 5528.16,
        savingsRate: 0,
      },
    ];

    const keyMetrics = {
      netIncome: -6173.45,
      netIncomeTrend: -100,
      totalSpending: 8273.45,
      expenseTrend: 100,
      savingsRate: 0,
      savingsRateTrend: 0,
      avgSpending: 689.45,
      avgSpendingTrend: 100,
      nwChange: -6173.45,
      nwTrend: -52.7,
    };

    let exportedBlobContent = "";
    const originalCreateObjectURL = URL.createObjectURL;
    URL.createObjectURL = vi.fn((blob: Blob) => {
      const reader = new FileReader();
      // Synchronously inspect blob in test
      return "blob:mock-report-url";
    });

    // Spy on Blob constructor to capture content
    const originalBlob = globalThis.Blob;
    globalThis.Blob = class extends originalBlob {
      constructor(parts?: BlobPart[], options?: BlobPropertyBag) {
        super(parts, options);
        if (parts) exportedBlobContent = (parts as any[]).join("");
      }
    } as unknown as typeof Blob;

    render(
      <PreferencesProvider initialPreferences={{ currency: "USD" }}>
        <ReportsClient
          yearlyData={yearlyData}
          categoryRankings={[]}
          insights={[{ text: "Spending increased", positive: false }]}
          keyMetrics={keyMetrics}
        />
      </PreferencesProvider>
    );

    const exportBtn = screen.getByRole("button", { name: /export report/i });
    expect(exportBtn).toBeInTheDocument();

    fireEvent.click(exportBtn);

    // Verify CSV Content
    expect(exportedBlobContent).toContain('"Period","Income (USD)","Expense (USD)","Net Savings (USD)","Savings Rate (%)","Net Worth (USD)"');
    expect(exportedBlobContent).toContain('"Nov 2026","2100.00","8273.45","-6173.45","0.0%","5528.16"');
    expect(exportedBlobContent).toContain('"Oct 2026","0.00","0.00","0.00","0.0%","11701.61"');
    expect(exportedBlobContent).toContain('"Total / Summary","2100.00","8273.45","-6173.45","-294.0%","5528.16"');

    // Restore
    globalThis.Blob = originalBlob;
    URL.createObjectURL = originalCreateObjectURL;
  });

  it("renders Financial Intelligence with dynamic grid columns based on insight count", () => {
    const { container, rerender } = render(
      <PreferencesProvider initialPreferences={{ currency: "USD" }}>
        <ReportsClient
          yearlyData={[]}
          categoryRankings={[]}
          insights={[{ text: "Single insight should take full width", positive: true }]}
          keyMetrics={{
            netIncome: 0,
            netIncomeTrend: 0,
            totalSpending: 0,
            expenseTrend: 0,
            savingsRate: 0,
            savingsRateTrend: 0,
            avgSpending: 0,
            avgSpendingTrend: 0,
            nwChange: 0,
            nwTrend: 0,
          }}
        />
      </PreferencesProvider>
    );

    // Single insight uses grid-cols-1 rather than locking into 1/3 width
    const insightText = screen.getByText("Single insight should take full width");
    expect(insightText).toBeInTheDocument();
    const gridContainer = insightText.closest(".grid");
    expect(gridContainer).toHaveClass("grid-cols-1");
    expect(gridContainer).not.toHaveClass("lg:grid-cols-3");

    // 3 insights should use lg:grid-cols-3
    rerender(
      <PreferencesProvider initialPreferences={{ currency: "USD" }}>
        <ReportsClient
          yearlyData={[]}
          categoryRankings={[]}
          insights={[
            { text: "Insight 1", positive: true },
            { text: "Insight 2", positive: false },
            { text: "Insight 3", positive: true },
          ]}
          keyMetrics={{
            netIncome: 0,
            netIncomeTrend: 0,
            totalSpending: 0,
            expenseTrend: 0,
            savingsRate: 0,
            savingsRateTrend: 0,
            avgSpending: 0,
            avgSpendingTrend: 0,
            nwChange: 0,
            nwTrend: 0,
          }}
        />
      </PreferencesProvider>
    );

    const multiGrid = screen.getByText("Insight 1").closest(".grid");
    expect(multiGrid).toHaveClass("lg:grid-cols-3");
  });

  it("AUD-033 / 2.A: renders negative savings rate trend in pts and keeps negative quarterly CSV savingsRate", () => {
    const yearlyData = [
      { month: "Sep", year: 2026, period: "Sep 2026", income: 1000, expense: 800, netSavings: 200, netWorth: 1200, savingsRate: 20.0 },
      { month: "Oct", year: 2026, period: "Oct 2026", income: 1000, expense: 1500, netSavings: -500, netWorth: 700, savingsRate: -50.0 },
      { month: "Nov", year: 2026, period: "Nov 2026", income: 1000, expense: 2000, netSavings: -1000, netWorth: -300, savingsRate: -100.0 },
    ];
    let exportedCsv = "";
    const originalCreateObjectURL = URL.createObjectURL;
    const originalBlob = globalThis.Blob;
    URL.createObjectURL = vi.fn(() => "blob:mock-neg");
    globalThis.Blob = class extends originalBlob {
      constructor(parts?: BlobPart[], options?: BlobPropertyBag) {
        super(parts, options);
        if (parts) exportedCsv = (parts as any[]).join("");
      }
    } as unknown as typeof Blob;

    try {
      render(
        <PreferencesProvider initialPreferences={{ currency: "USD" }}>
          <ReportsClient
            yearlyData={yearlyData}
            categoryRankings={[]}
            insights={[]}
            keyMetrics={{
              netIncome: -1000,
              netIncomeTrend: -100,
              totalSpending: 2000,
              expenseTrend: 33.3,
              savingsRate: -100.0,
              savingsRateTrend: -50.0,
              avgSpending: 1433.33,
              avgSpendingTrend: 39.5,
              nwChange: -1000,
              nwTrend: -142.9,
            }}
          />
        </PreferencesProvider>
      );

      expect(screen.getByText("-50.0 pts vs last month")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Quarterly" }));
      fireEvent.click(screen.getByRole("button", { name: /export report/i }));
      // Total income 3000, expense 4300 -> net -1300 -> savingsRate = -43.3%
      expect(exportedCsv).toContain('"-43.3%"');
    } finally {
      globalThis.Blob = originalBlob;
      URL.createObjectURL = originalCreateObjectURL;
    }
  });
});
