import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import React, { useState } from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { TransactionFormSheet } from "./transaction-form-sheet";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/components/providers/preferences-provider", () => ({
  usePreferences: () => ({
    currencySymbol: "Rs.",
    preferences: { currency: "NPR", numberFormatting: "comma", decimalPrecision: 2 },
    isPrivacyMode: false,
    privacySettings: { peekOnHold: false, privacyMask: false },
  }),
}));

const mockTriggerLogPreset = vi.fn().mockResolvedValue(undefined);
let mockPresets: any[] = [];

vi.mock("@/components/presets/presets-context", () => ({
  useNavPresets: () => ({
    presets: mockPresets,
    setPresets: vi.fn(),
    cooldownUntilMap: {},
    triggerLogPreset: mockTriggerLogPreset,
  }),
}));

vi.mock("@/app/(workspace)/dashboard/actions", () => ({
  saveTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
  createTransfer: vi.fn(),
  quickSaveTransactions: vi.fn(),
  deleteTransactions: vi.fn(),
}));

vi.mock("@/app/(workspace)/dashboard/actions/ai-actions", () => ({
  autoCategorize: vi.fn(),
  recordCategoryCorrection: vi.fn().mockResolvedValue({ success: true }),
  quickParseWithAi: vi.fn(),
}));

vi.mock("@/components/ui/sheet", () => ({
  Sheet: ({ open, children }: { open: boolean; children: React.ReactNode }) =>
    open ? <div data-testid="tx-form-sheet">{children}</div> : null,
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

vi.mock("@/components/modals/confirm-dialog", () => ({
  ConfirmDialog: () => null,
}));

function SheetHarness({ selectedTx = null }: { selectedTx?: any | null }) {
  const [open, setOpen] = useState(true);
  return (
    <TransactionFormSheet
      open={open}
      onClose={() => setOpen(false)}
      selectedTx={selectedTx}
      accounts={[{ id: "acc-1", name: "Cash" }, { id: "acc-2", name: "Bank" }]}
      categories={[
        { id: "cat-exp", name: "Food", type: "expense" },
        { id: "cat-inc", name: "Salary", type: "income" },
        { id: "cat-tr", name: "Transfer", type: "transfer" },
      ]}
    />
  );
}

describe("TransactionFormSheet", () => {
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

  it("shows Scan Bill icon button and opens built-in ScanReceiptDialog when clicked", () => {
    render(<SheetHarness />);

    const scanBtn = screen.getByRole("button", { name: /Scan Bill/i });
    expect(scanBtn).toBeInTheDocument();

    fireEvent.click(scanBtn);

    expect(screen.queryByTestId("tx-form-sheet")).not.toBeInTheDocument();
    expect(screen.getByTestId("scan-receipt-dialog")).toBeInTheDocument();
  });

  it("auto-focuses Amount by default and toggles Quick Add via the ⚡ button", () => {
    const { unmount } = render(<SheetHarness />);
    expect(screen.queryByTestId("quick-add-sheet-bar")).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText("0.00")).toHaveFocus();
    expect(screen.getByRole("button", { name: /Auto-categorize with AI/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Toggle quick add/i }));
    expect(screen.getByTestId("quick-add-sheet-bar")).toBeInTheDocument();
    unmount();

    render(
      <SheetHarness
        selectedTx={{
          id: "tx-1",
          amount: 120,
          merchant: "Coffee",
          accountId: "acc-1",
          categoryId: "cat-exp",
          dateStr: "2026-11-30T04:03:00.000Z",
        }}
      />
    );
    expect(screen.queryByRole("button", { name: /Toggle quick add/i })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Delete transaction/i })).toBeInTheDocument();
  });

  it("renders pinned preset chips in add mode, logs in one tap, and closes the sheet", async () => {
    mockTriggerLogPreset.mockClear();
    mockPresets = [
      {
        id: "preset-1",
        label: "Coffee",
        amountMinor: 12000,
        currency: "NPR",
        type: "expense",
        categoryId: "cat-exp",
        accountId: "acc-1",
        merchant: "Coffee",
        notes: null,
        tags: [],
        icon: "☕",
        color: "#F59E0B",
        sortOrder: 0,
        pinned: true,
        useCount: 1,
        todayCount: 0,
        lastUsedAt: null,
      },
      {
        id: "preset-2",
        label: "Hidden Unpinned",
        amountMinor: 5000,
        currency: "NPR",
        type: "expense",
        categoryId: "cat-exp",
        accountId: "acc-1",
        merchant: "Other",
        notes: null,
        tags: [],
        icon: null,
        color: null,
        sortOrder: 1,
        pinned: false,
        useCount: 0,
        todayCount: 0,
        lastUsedAt: null,
      },
    ];

    render(<SheetHarness />);

    expect(screen.getByTestId("sheet-pinned-presets")).toBeInTheDocument();
    expect(screen.getByTestId("sheet-preset-chip-preset-1")).toHaveTextContent("Coffee");
    expect(screen.queryByTestId("sheet-preset-chip-preset-2")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("sheet-preset-chip-preset-1"));
    expect(mockTriggerLogPreset).toHaveBeenCalledWith(mockPresets[0]);
    await waitFor(() =>
      expect(screen.queryByTestId("tx-form-sheet")).not.toBeInTheDocument()
    );
  });
});
