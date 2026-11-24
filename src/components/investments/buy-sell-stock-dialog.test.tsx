import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { BuySellStockDialog } from "./buy-sell-stock-dialog";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const mockPortfolios = [
  { id: "c2332154-9f54-48c8-a6db-4de791f073eb", name: "Primary Wealth" },
  { id: "d4443265-1a23-4bb9-b7cc-5ef892f184fc", name: "Growth Equities" },
];

describe("BuySellStockDialog", () => {
  it("displays the portfolio name instead of the raw UUID code in Target Portfolio", () => {
    render(
      <BuySellStockDialog
        portfolios={mockPortfolios}
        activePortfolioId="c2332154-9f54-48c8-a6db-4de791f073eb"
        trigger={<button>Open Dialog</button>}
      />
    );

    // Open the dialog
    fireEvent.click(screen.getByText("Open Dialog"));

    // Check Dialog Title
    expect(screen.getByText("Record NEPSE Transaction")).toBeInTheDocument();

    // The select trigger should display the name "Primary Wealth"
    expect(screen.getByText("Primary Wealth")).toBeInTheDocument();

    // It should NOT display the raw UUID code
    expect(screen.queryByText("c2332154-9f54-48c8-a6db-4de791f073eb")).not.toBeInTheDocument();
  });
});

