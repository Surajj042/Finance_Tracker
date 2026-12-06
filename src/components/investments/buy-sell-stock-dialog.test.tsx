import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BuySellStockDialog } from "./buy-sell-stock-dialog";

const mockRecordStockTransaction = vi.fn().mockResolvedValue({ success: true });

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("@/app/(workspace)/dashboard/investments/actions", () => ({
  recordStockTransaction: (...args: unknown[]) => mockRecordStockTransaction(...args),
}));

vi.mock("@/components/layout/nav-shell", () => ({
  useQuickActions: () => ({
    openAddTransaction: vi.fn(),
    openAddGoal: vi.fn(),
    accounts: [
      { id: "acc-1", name: "Primary Bank", type: "checking", balance: 5000000 },
      { id: "acc-arch", name: "Old Bank", type: "checking", balance: 10000, isArchived: true },
    ],
    categories: [],
  }),
}));

const mockPortfolios = [
  { id: "c2332154-9f54-48c8-a6db-4de791f073eb", name: "Primary Wealth" },
  { id: "d4443265-1a23-4bb9-b7cc-5ef892f184fc", name: "Growth Equities" },
];

describe("BuySellStockDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("displays the portfolio name instead of the raw UUID code in Target Portfolio", () => {
    render(
      <BuySellStockDialog
        portfolios={mockPortfolios}
        activePortfolioId="c2332154-9f54-48c8-a6db-4de791f073eb"
        trigger={<button>Open Dialog</button>}
      />
    );

    fireEvent.click(screen.getByText("Open Dialog"));

    expect(screen.getByText("Record NEPSE Transaction")).toBeInTheDocument();
    expect(screen.getByText("Primary Wealth")).toBeInTheDocument();
    expect(screen.queryByText("c2332154-9f54-48c8-a6db-4de791f073eb")).not.toBeInTheDocument();
    expect(screen.getByText("Pay from Account")).toBeInTheDocument();
    expect(screen.getByText("Primary Bank")).toBeInTheDocument();
    expect(screen.queryByText("Old Bank")).not.toBeInTheDocument();
  });

  it("submits accountId on BUY and omits accountId with zero fees on EXISTING", async () => {
    render(
      <BuySellStockDialog
        portfolios={mockPortfolios}
        activePortfolioId="c2332154-9f54-48c8-a6db-4de791f073eb"
        defaultSymbol="NABIL"
        trigger={<button>Open Dialog</button>}
      />
    );

    fireEvent.click(screen.getByText("Open Dialog"));
    fireEvent.change(screen.getByPlaceholderText("580.00"), { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: /Confirm & Record BUY Order/i }));

    await waitFor(() => expect(mockRecordStockTransaction).toHaveBeenCalledTimes(1));
    const buyForm = mockRecordStockTransaction.mock.calls[0][0] as FormData;
    expect(buyForm.get("type")).toBe("buy");
    expect(buyForm.get("accountId")).toBe("acc-1");
    expect(Number(buyForm.get("fees"))).toBeGreaterThan(0);

    // Re-open in EXISTING mode -> hides account selector & submits type='add' with fees='0'
    fireEvent.click(screen.getByText("Open Dialog"));
    fireEvent.click(screen.getByRole("button", { name: /EXISTING/i }));

    expect(screen.queryByText("Pay from Account")).not.toBeInTheDocument();
    expect(screen.queryByText("Deposit to Account")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Add Existing Shares/i }));
    await waitFor(() => expect(mockRecordStockTransaction).toHaveBeenCalledTimes(2));
    const addForm = mockRecordStockTransaction.mock.calls[1][0] as FormData;
    expect(addForm.get("type")).toBe("add");
    expect(addForm.get("accountId")).toBeNull();
    expect(addForm.get("fees")).toBe("0");
  });

  it("blocks BUY submission when order exceeds selected account balance", () => {
    render(
      <BuySellStockDialog
        portfolios={mockPortfolios}
        accounts={[{ id: "acc-low", name: "Wallet", type: "cash", balance: 100000 }]}
        activePortfolioId="c2332154-9f54-48c8-a6db-4de791f073eb"
        defaultSymbol="NABIL"
        trigger={<button>Open Dialog</button>}
      />
    );

    fireEvent.click(screen.getByText("Open Dialog"));
    fireEvent.change(screen.getByPlaceholderText("580.00"), { target: { value: "500" } });

    expect(screen.getByRole("alert")).toHaveTextContent("Insufficient balance in Wallet.");
    expect(screen.getByRole("button", { name: /Confirm & Record BUY Order/i })).toBeDisabled();
  });
});
