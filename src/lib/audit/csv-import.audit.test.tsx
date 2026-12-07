import { describe, expect, it, vi } from "vitest";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ImportDialog } from "@/app/(workspace)/dashboard/transactions/import-dialog";

const mockImportTransactions = vi.fn().mockResolvedValue({ success: true, count: 1 });

vi.mock("@/app/(workspace)/dashboard/import-actions", () => ({
  importTransactions: (...args: unknown[]) => mockImportTransactions(...args),
}));

describe("AUD CSV Import Behavior", () => {
  it.fails("AUD-007: ImportDialog imports negative/sanitized expense rows ('-500.00) from exported FinSpace CSV", async () => {
    mockImportTransactions.mockClear();
    const { container } = render(
      React.createElement(ImportDialog, {
        open: true,
        onOpenChange: () => {},
        accounts: [{ id: "acc-1", name: "Checking" }],
      })
    );

    const csv = "Date,Account,Category,Type,Amount,Status,Merchant,Notes\n2026-11-02,Checking,Groceries,expense,\"'-500.00\",completed,Market,\n";
    const file = new File([csv], "export.csv", { type: "text/csv" });
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [file] } });

    const importBtn = await screen.findByRole("button", { name: /import \d+ rows/i });
    fireEvent.click(importBtn);

    await waitFor(() => expect(mockImportTransactions).toHaveBeenCalledTimes(1));
    expect(mockImportTransactions.mock.calls[0][0]).toHaveLength(1);
    expect(mockImportTransactions.mock.calls[0][0][0].amount).toBe("500.00");
  });

  it.fails("AUD-007: ImportDialog preserves European decimal '1.234,56' instead of corrupting to '1.23456'", async () => {
    mockImportTransactions.mockClear();
    const { container } = render(
      React.createElement(ImportDialog, {
        open: true,
        onOpenChange: () => {},
        accounts: [{ id: "acc-1", name: "Checking" }],
      })
    );

    const csv = "Date,Amount,Merchant,Type\n2026-11-02,\"1.234,56\",Market,expense\n";
    const file = new File([csv], "eu.csv", { type: "text/csv" });
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [file] } });

    const importBtn = await screen.findByRole("button", { name: /import \d+ rows/i });
    fireEvent.click(importBtn);

    await waitFor(() => expect(mockImportTransactions).toHaveBeenCalledTimes(1));
    expect(mockImportTransactions.mock.calls[0][0][0].amount).toBe("1234.56");
  });
});
