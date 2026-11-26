import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import React, { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { AddTransactionSheet } from "./add-transaction-sheet";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/components/providers/preferences-provider", () => ({
  usePreferences: () => ({ currencySymbol: "Rs." }),
}));

vi.mock("@/app/dashboard/actions", () => ({
  saveTransaction: vi.fn(),
  createTransfer: vi.fn(),
  quickSaveTransactions: vi.fn(),
  deleteTransactions: vi.fn(),
}));

vi.mock("@/app/dashboard/actions/ai-actions", () => ({
  recordCategoryCorrection: vi.fn().mockResolvedValue({ success: true }),
  quickParseWithAi: vi.fn(),
}));

vi.mock("@/components/ui/sheet", () => ({
  Sheet: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div data-testid="add-tx-sheet">{children}</div> : null,
  SheetContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SheetHeader: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SheetTitle: ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>,
  SheetDescription: ({ children }: { children: React.ReactNode }) => <p>{children}</p>,
}));

vi.mock("@/components/ui/select", () => ({
  Select: ({ children, name, value, onValueChange }: { children: React.ReactNode; name?: string; value?: string; onValueChange?: (val: string) => void }) => (
    <div data-testid={name ? `select-${name}` : undefined} data-value={value}>
      {name === "type" && onValueChange && (
        <select
          aria-label="Type Select"
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
        >
          <option value="expense">Expense</option>
          <option value="income">Income</option>
          <option value="transfer">Transfer</option>
        </select>
      )}
      {children}
    </div>
  ),
  SelectTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  SelectItem: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/components/ui/currency-input", () => ({
  CurrencyInput: (props: React.InputHTMLAttributes<HTMLInputElement>) => <input {...props} />,
}));

vi.mock("@/components/transactions/scan-receipt-dialog", () => ({
  ScanReceiptDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="scan-receipt-dialog">Scan Bill Dialog</div> : null,
}));

function SheetHarness() {
  const [open, setOpen] = useState(true);
  return (
    <AddTransactionSheet
      open={open}
      onOpenChange={setOpen}
      accounts={[{ id: "acc-1", name: "Cash" }, { id: "acc-2", name: "Bank" }]}
      categories={[
        { id: "cat-exp", name: "Food", type: "expense" },
        { id: "cat-inc", name: "Salary", type: "income" },
        { id: "cat-tr", name: "Transfer", type: "transfer" },
      ]}
    />
  );
}

describe("AddTransactionSheet", () => {
  it("shows only categories matching the selected transaction type", () => {
    render(<SheetHarness />);

    const catSelect = screen.getByTestId("select-categoryId");
    expect(catSelect).toHaveTextContent("Food");
    expect(catSelect).not.toHaveTextContent("Salary");
    expect(catSelect).not.toHaveTextContent("Transfer");
    expect(catSelect).toHaveAttribute("data-value", "cat-exp");

    fireEvent.change(screen.getByLabelText("Type Select"), { target: { value: "income" } });
    expect(screen.getByTestId("select-categoryId")).toHaveTextContent("Salary");
    expect(screen.getByTestId("select-categoryId")).not.toHaveTextContent("Food");
    expect(screen.getByTestId("select-categoryId")).toHaveAttribute("data-value", "cat-inc");

    fireEvent.change(screen.getByLabelText("Type Select"), { target: { value: "transfer" } });
    expect(screen.getByTestId("select-categoryId")).toHaveTextContent("Transfer");
    expect(screen.getByTestId("select-categoryId")).not.toHaveTextContent("Food");
    expect(screen.getByTestId("select-categoryId")).toHaveAttribute("data-value", "cat-tr");
  });

  it("shows Scan Bill icon button and opens ScanReceiptDialog when clicked", () => {
    render(<SheetHarness />);

    const scanBtn = screen.getByRole("button", { name: /Scan Bill/i });
    expect(scanBtn).toBeInTheDocument();

    fireEvent.click(scanBtn);

    expect(screen.queryByTestId("add-tx-sheet")).not.toBeInTheDocument();
    expect(screen.getByTestId("scan-receipt-dialog")).toBeInTheDocument();
  });

  it("renders Quick Add input as the first field in the sheet", () => {
    render(<SheetHarness />);
    expect(screen.getByTestId("quick-add-sheet-bar")).toBeInTheDocument();
    const inputs = screen.getAllByRole("textbox");
    expect(inputs[0]).toHaveAttribute("aria-label", "Quick add transaction");
  });
});
