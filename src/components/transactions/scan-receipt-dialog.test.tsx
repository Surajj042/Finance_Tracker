import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ScanReceiptDialog } from "./scan-receipt-dialog";
import * as aiActions from "@/app/(workspace)/dashboard/actions/ai-actions";
import { toast } from "sonner";

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("@/app/(workspace)/dashboard/actions/ai-actions", () => ({
  scanReceipt: vi.fn(),
}));

vi.mock("@/app/(workspace)/dashboard/actions", () => ({
  saveTransaction: vi.fn(),
}));

describe("ScanReceiptDialog", () => {
  const accounts = [{ id: "acc-1", name: "Checking" }];
  const categories = [{ id: "cat-1", name: "Groceries" }];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders upload elements and action buttons", () => {
    render(
      <ScanReceiptDialog
        open={true}
        onClose={vi.fn()}
        accounts={accounts}
        categories={categories}
      />
    );

    expect(screen.getByText("Scan Bill / Receipt")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Take Photo/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Browse Files/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Extract Details/i })).toBeInTheDocument();
  });

  it("shows error if Extract Details is clicked without a file", () => {
    render(
      <ScanReceiptDialog
        open={true}
        onClose={vi.fn()}
        accounts={accounts}
        categories={categories}
      />
    );

    const extractBtn = screen.getByRole("button", { name: /Extract Details/i });
    expect(extractBtn).toBeDisabled();
  });

  it("handles file selection and successful extraction", async () => {
    const mockDraft = {
      merchantName: "Supermarket",
      date: "2026-11-24",
      totalAmount: 4500,
      taxAmount: null,
      currency: "NPR",
      suggestedCategoryId: "cat-1",
      suggestedCategoryName: "Groceries",
      lineItems: [{ name: "Apples", qty: 2, price: 2000 }],
      confidence: 0.95,
    };

    vi.mocked(aiActions.scanReceipt).mockResolvedValueOnce(mockDraft);

    const { container } = render(
      <ScanReceiptDialog
        open={true}
        onClose={vi.fn()}
        accounts={accounts}
        categories={categories}
      />
    );

    const file = new File(["dummy pdf content"], "invoice.pdf", { type: "application/pdf" });
    const fileInput = document.querySelector("input[type='file']")!;
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText("invoice.pdf")).toBeInTheDocument();
    });

    const extractBtn = screen.getByRole("button", { name: /Extract Details/i });
    expect(extractBtn).not.toBeDisabled();
    fireEvent.click(extractBtn);

    await waitFor(() => {
      expect(aiActions.scanReceipt).toHaveBeenCalled();
      expect(screen.getByDisplayValue("Supermarket")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Save Transaction/i })).toBeInTheDocument();
    });
  });

  it("displays inline error when extraction fails", async () => {
    vi.mocked(aiActions.scanReceipt).mockRejectedValueOnce(
      new Error("Could not detect a readable receipt")
    );

    const { container } = render(
      <ScanReceiptDialog
        open={true}
        onClose={vi.fn()}
        accounts={accounts}
        categories={categories}
      />
    );

    const file = new File(["dummy pdf content"], "receipt.pdf", { type: "application/pdf" });
    const fileInput = document.querySelector("input[type='file']")!;
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText("receipt.pdf")).toBeInTheDocument();
    });

    const extractBtn = screen.getByRole("button", { name: /Extract Details/i });
    fireEvent.click(extractBtn);

    await waitFor(() => {
      expect(screen.getByText("Could not detect a readable receipt")).toBeInTheDocument();
      expect(toast.error).toHaveBeenCalledWith("Could not detect a readable receipt");
    });
  });

  it("AUD-035: renders reconciliation warning alert when line items mismatch receipt total", async () => {
    const warningMsg =
      "Line items sum (NPR 350.00) does not match extracted total (NPR 500.00) — verify amounts before saving.";
    vi.mocked(aiActions.scanReceipt).mockResolvedValueOnce({
      merchantName: "Cafe Test",
      date: "2026-11-21",
      totalAmount: 50000,
      taxAmount: 0,
      currency: "NPR",
      suggestedCategoryId: "cat-1",
      suggestedCategoryName: "Groceries",
      lineItems: [{ name: "Coffee", qty: 1, price: 35000 }],
      confidence: 0.9,
      reconciliationWarning: warningMsg,
    } as any);

    render(
      <ScanReceiptDialog
        open={true}
        onClose={vi.fn()}
        accounts={accounts}
        categories={categories}
      />
    );

    const file = new File(["dummy"], "receipt.pdf", { type: "application/pdf" });
    fireEvent.change(document.querySelector("input[type='file']")!, { target: { files: [file] } });
    await waitFor(() => expect(screen.getByText("receipt.pdf")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /Extract Details/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(warningMsg);
    });
  });
});
