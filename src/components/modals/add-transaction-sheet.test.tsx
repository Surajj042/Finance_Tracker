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
  Select: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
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
      accounts={[{ id: "acc-1", name: "Cash" }]}
      categories={[{ id: "cat-1", name: "Food" }]}
    />
  );
}

describe("AddTransactionSheet", () => {
  it("shows Scan Bill icon button and opens ScanReceiptDialog when clicked", () => {
    render(<SheetHarness />);

    const scanBtn = screen.getByRole("button", { name: /Scan Bill/i });
    expect(scanBtn).toBeInTheDocument();

    fireEvent.click(scanBtn);

    expect(screen.queryByTestId("add-tx-sheet")).not.toBeInTheDocument();
    expect(screen.getByTestId("scan-receipt-dialog")).toBeInTheDocument();
  });
});
