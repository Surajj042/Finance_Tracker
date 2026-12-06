import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ForecastSection } from "./forecast-section";
import { PreferencesProvider } from "@/components/providers/preferences-provider";
import * as aiActions from "@/app/(workspace)/dashboard/actions/ai-actions";

// Mock recharts responsive container and charts
global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

vi.mock("@/app/(workspace)/dashboard/actions/ai-actions", () => ({
  getForecast: vi.fn(),
}));

const mockForecastData = {
  narrative: "Your monthly spend is on track.",
  aiAvailable: true,
  forecast: {
    month: "Dec 2026",
    amount: 520000,
    method: "least-squares",
    perCategory: [
      {
        categoryId: "cat-1",
        name: "Groceries",
        forecast: 150000,
        spentThisMonth: 120000,
        trend: "down" as const,
      },
    ],
  },
  pace: {
    month: "Nov 2026",
    spentSoFar: 210000,
    projectedTotal: 490000,
    daysElapsed: 24,
    daysInMonth: 30,
    budgetAlerts: [],
  },
  history: [
    { month: "Oct", income: 600000, expense: 480000 },
    { month: "Nov", income: 650000, expense: 510000 },
  ],
};

function renderWithPreferences(ui: React.ReactNode) {
  return render(
    <PreferencesProvider initialPreferences={{ currency: "NPR", numberFormatting: "indian" }}>
      {ui}
    </PreferencesProvider>
  );
}

describe("ForecastSection On-Demand Trigger", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not compute forecast on mount and displays Compute forecast button", () => {
    renderWithPreferences(<ForecastSection />);

    // Does not call getForecast on mount
    expect(aiActions.getForecast).not.toHaveBeenCalled();

    // Renders the call-to-action button
    const computeBtn = screen.getByRole("button", { name: /compute forecast/i });
    expect(computeBtn).toBeInTheDocument();
    expect(computeBtn).toHaveClass("h-10");
    expect(computeBtn).toHaveClass("rounded-xl");
    expect(screen.getByText(/predict next month's spending pace/i)).toBeInTheDocument();
  });

  it("computes and displays forecast on click, then allows recomputing", async () => {
    vi.mocked(aiActions.getForecast).mockResolvedValueOnce(mockForecastData);

    renderWithPreferences(<ForecastSection />);

    const computeBtn = screen.getByRole("button", { name: /compute forecast/i });
    fireEvent.click(computeBtn);

    expect(aiActions.getForecast).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(screen.getByText("Your monthly spend is on track.")).toBeInTheDocument();
      expect(screen.getByText(/next month forecast/i)).toBeInTheDocument();
    });

    // Recompute button is now present
    const recomputeBtn = screen.getByRole("button", { name: /recompute/i });
    expect(recomputeBtn).toBeInTheDocument();

    // Trigger recompute
    vi.mocked(aiActions.getForecast).mockResolvedValueOnce(mockForecastData);
    fireEvent.click(recomputeBtn);
    expect(aiActions.getForecast).toHaveBeenCalledTimes(2);
  });
});
