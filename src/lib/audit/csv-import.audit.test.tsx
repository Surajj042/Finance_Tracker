import { describe, expect, it, vi } from "vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ImportDialog } from "@/app/(workspace)/dashboard/transactions/import-dialog";
import TransactionsClient from "@/app/(workspace)/dashboard/transactions/transactions-client";

const mockImportTransactions = vi.fn().mockResolvedValue({ success: true, count: 1 });

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/components/layout/nav-shell", () => ({
  useNavPlacement: () => ({ navPlacement: "side" }),
  useQuickActions: () => ({ openAddTransaction: vi.fn(), openAddGoal: vi.fn() }),
}));
vi.mock("@/components/presets/presets-context", () => ({
  useNavPresets: () => ({ presets: [], addPreset: vi.fn(), updatePreset: vi.fn(), deletePreset: vi.fn() }),
}));
vi.mock("@/components/providers/preferences-provider", () => ({
  usePreferences: () => ({
    currency: "NPR",
    currencySymbol: "Rs.",
    timezone: "UTC",
    preferences: { currency: "NPR" },
    formatCurrency: (v: number) => `Rs. ${v.toFixed(2)}`,
  }),
}));
vi.mock("@/components/layout/global-search", () => ({ GlobalSearch: () => null }));
vi.mock("@/components/layout/privacy-toggle", () => ({ PrivacyToggle: () => null }));
vi.mock("@/components/notifications/NotificationDropdown", () => ({ NotificationDropdown: () => null }));
vi.mock("@/components/layout/ProfileDropdown", () => ({ ProfileDropdown: () => null }));
vi.mock("@/components/transactions/transaction-table", () => ({ TransactionTable: () => null }));
vi.mock("@/components/transactions/transaction-filter-bar", () => ({ TransactionFilterBar: () => null }));

vi.mock("@/app/(workspace)/dashboard/import-actions", () => ({
  importTransactions: (...args: unknown[]) => mockImportTransactions(...args),
}));

describe("AUD CSV Import Behavior", () => {
  it("AUD-007: ImportDialog imports negative/sanitized expense rows ('-500.00) from exported FinSpace CSV", async () => {
    mockImportTransactions.mockClear();
    render(
      React.createElement(ImportDialog, {
        open: true,
        onOpenChange: () => {},
        accounts: [{ id: "acc-1", name: "Checking" }],
      })
    );

    const csv = "Date,Account,Category,Type,Amount,Status,Merchant,Notes\n2026-11-02,Checking,Groceries,expense,\"'-500.00\",completed,Market,\n";
    const file = new File([csv], "export.csv", { type: "text/csv" });
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [file] } });

    const importBtn = await screen.findByRole("button", { name: /run import/i });
    fireEvent.click(importBtn);

    await waitFor(() => expect(mockImportTransactions).toHaveBeenCalledTimes(1));
    expect(mockImportTransactions.mock.calls[0][0]).toHaveLength(1);
    expect(mockImportTransactions.mock.calls[0][0][0].amount).toBe("500");
  });

  it("AUD-007: ImportDialog preserves European decimal '1.234,56' instead of corrupting to '1.23456'", async () => {
    mockImportTransactions.mockClear();
    render(
      React.createElement(ImportDialog, {
        open: true,
        onOpenChange: () => {},
        accounts: [{ id: "acc-1", name: "Checking" }],
      })
    );

    const csv = "Date,Amount,Merchant,Type\n2026-11-02,\"1.234,56\",Market,expense\n";
    const file = new File([csv], "eu.csv", { type: "text/csv" });
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [file] } });

    const importBtn = await screen.findByRole("button", { name: /run import/i });
    fireEvent.click(importBtn);

    await waitFor(() => expect(mockImportTransactions).toHaveBeenCalledTimes(1));
    expect(mockImportTransactions.mock.calls[0][0][0].amount).toBe("1234.56");
  });

  it("AUD-029: TransactionsClient header Export delegates to full server /api/export/transactions instead of capping at 100 rows", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("Date,Account,Category,Type,Amount,Status,Merchant,Notes\n", {
        status: 200,
        headers: { "Content-Type": "text/csv" },
      })
    );
    const origCreateObjectURL = URL.createObjectURL;
    URL.createObjectURL = vi.fn(() => "blob:mock-export");

    try {
      render(
        React.createElement(TransactionsClient, {
          initialTransactions: [
            {
              id: "tx-1",
              merchant: "Cafe",
              categoryId: "cat-1",
              category: "Dining",
              date: "Nov 10, 2026",
              dateStr: "2026-11-10T12:00:00.000Z",
              accountId: "acc-1",
              account: "Checking",
              amount: -5,
              type: "expense",
              status: "completed",
              notes: "",
            },
          ],
          accounts: [{ id: "acc-1", name: "Checking", type: "checking" }],
          categories: [{ id: "cat-1", name: "Dining", type: "expense" }],
        })
      );

      fireEvent.click(screen.getByRole("button", { name: /^export$/i }));
      await waitFor(() =>
        expect(fetchSpy).toHaveBeenCalledWith(
          expect.stringMatching(/^\/api\/export\/transactions/),
          expect.anything()
        )
      );
    } finally {
      URL.createObjectURL = origCreateObjectURL;
      fetchSpy.mockRestore();
    }
  });
});
