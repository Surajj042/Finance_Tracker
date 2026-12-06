import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QuickAddBar, QUICK_ADD_AI_STORAGE_KEY } from "./quick-add-bar";
import { QUICK_ADD_STORAGE_KEY } from "@/lib/quick-add/learning";

const mockRefresh = vi.fn();
const mockQuickSave = vi.fn();
const mockDeleteTransactions = vi.fn();
const mockRecordCorrection = vi.fn();
const mockQuickParseAi = vi.fn();
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
const mockToastInfo = vi.fn();
let mockPrivacyMode = false;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: mockRefresh }),
}));

vi.mock("@/components/providers/preferences-provider", () => ({
  usePreferences: () => ({
    preferences: { currency: "NPR", reducedMotion: false },
    isPrivacyMode: mockPrivacyMode,
    privacySettings: { peekOnHold: false, privacyMask: mockPrivacyMode },
    formatCurrency: (val: number, opts?: { currency?: string }) =>
      mockPrivacyMode ? "••••" : `${opts?.currency || "NPR"} ${val.toFixed(2)}`,
  }),
}));

vi.mock("@/app/(workspace)/dashboard/actions", () => ({
  quickSaveTransactions: (...args: unknown[]) => mockQuickSave(...args),
  deleteTransactions: (...args: unknown[]) => mockDeleteTransactions(...args),
}));

vi.mock("@/app/(workspace)/dashboard/actions/ai-actions", () => ({
  recordCategoryCorrection: (...args: unknown[]) => mockRecordCorrection(...args),
  quickParseWithAi: (...args: unknown[]) => mockQuickParseAi(...args),
}));

vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
    info: (...args: unknown[]) => mockToastInfo(...args),
  },
}));

const ACCOUNTS = [
  { id: "11111111-1111-1111-1111-111111111111", name: "Primary Bank", type: "checking" },
  { id: "22222222-2222-2222-2222-222222222222", name: "Cash", type: "cash" },
  { id: "33333333-3333-3333-3333-333333333333", name: "eSewa", type: "wallet" },
];

const CATEGORIES = [
  { id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", name: "Dining & Drinks", type: "expense" },
  { id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", name: "Utilities & Bills", type: "expense" },
  { id: "cccccccc-cccc-cccc-cccc-cccccccccccc", name: "Shopping", type: "expense" },
  { id: "dddddddd-dddd-dddd-dddd-dddddddddddd", name: "Salary & Wages", type: "income" },
];

describe("QuickAddBar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrivacyMode = false;
    localStorage.removeItem(QUICK_ADD_STORAGE_KEY);
    localStorage.removeItem(QUICK_ADD_AI_STORAGE_KEY);
    mockQuickSave.mockResolvedValue({ ids: ["99999999-9999-9999-9999-999999999999"], count: 1 });
    mockDeleteTransactions.mockResolvedValue({ deleted: 1 });
    mockRecordCorrection.mockResolvedValue({ success: true });
  });

  it("shows live preview chips for 'Coffee 350 cash' and saves on one Enter press with Undo", async () => {
    render(<QuickAddBar accounts={ACCOUNTS} categories={CATEGORIES} />);
    const input = screen.getByRole("textbox", { name: /Quick add transaction/i });

    fireEvent.change(input, { target: { value: "Coffee 350 cash" } });

    expect(screen.getByRole("button", { name: /Edit merchant: Coffee/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Edit amount: NPR 350/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Edit category: Dining & Drinks/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Edit account: Cash/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Edit date:/i })).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => expect(mockQuickSave).toHaveBeenCalledTimes(1));
    const savedArg = mockQuickSave.mock.calls[0][0];
    expect(savedArg).toHaveLength(1);
    expect(savedArg[0]).toMatchObject({
      amountCents: 35000,
      type: "expense",
      accountId: ACCOUNTS[1].id,
      categoryId: CATEGORIES[0].id,
      merchant: "Coffee",
      currency: "NPR",
    });

    // Undo toast fires with full major amount (not double-divided) and invokes deleteTransactions
    expect(mockToastSuccess).toHaveBeenCalledTimes(1);
    const toastOpts = mockToastSuccess.mock.calls[0][1];
    expect(toastOpts.description).toContain("350.00");
    expect(toastOpts.action.label).toBe("Undo");
    await toastOpts.action.onClick();
    expect(mockDeleteTransactions).toHaveBeenCalledWith(["99999999-9999-9999-9999-999999999999"]);
  });

  it("keeps focus and increments batch counter on Cmd/Ctrl+Enter", async () => {
    render(<QuickAddBar accounts={ACCOUNTS} categories={CATEGORIES} />);
    expect(screen.queryByText(/batch entry/i)).not.toBeInTheDocument();
    const input = screen.getByRole("textbox", { name: /Quick add transaction/i });
    const focusSpy = vi.spyOn(input, "focus");

    fireEvent.change(input, { target: { value: "Internet 1500 bank" } });
    fireEvent.keyDown(input, { key: "Enter", metaKey: true });

    await waitFor(() => expect(mockQuickSave).toHaveBeenCalledTimes(1));
    expect(screen.getByText(/1 saved this batch/i)).toBeInTheDocument();
    await waitFor(() => expect(focusSpy).toHaveBeenCalled());
  });

  it("does not silently save ambiguous numbers and highlights low-confidence chips", async () => {
    render(<QuickAddBar accounts={ACCOUNTS} categories={CATEGORIES} />);
    const input = screen.getByRole("textbox", { name: /Quick add transaction/i });

    fireEvent.change(input, { target: { value: "coffee 350 700 cash" } });
    const amountChip = screen.getByRole("button", { name: /Edit amount/i });
    expect(amountChip).toHaveAttribute("data-low-confidence", "true");

    fireEvent.keyDown(input, { key: "Enter" });
    expect(mockQuickSave).not.toHaveBeenCalled();
    expect(await screen.findByRole("button", { name: /Rs\. 700\.00/i })).toBeInTheDocument();
  });

  it("lets user correct category in one tap and remembers the merchant mapping", async () => {
    render(<QuickAddBar accounts={ACCOUNTS} categories={CATEGORIES} />);
    const input = screen.getByRole("textbox", { name: /Quick add transaction/i });

    fireEvent.change(input, { target: { value: "MyShop 200 cash" } });
    const catChip = screen.getByRole("button", { name: /Edit category: Uncategorized/i });
    expect(catChip).toHaveAttribute("data-low-confidence", "true");

    fireEvent.click(catChip);
    const shoppingChoice = await screen.findByRole("button", { name: "Shopping" });
    fireEvent.click(shoppingChoice);

    expect(screen.getByRole("button", { name: /Edit category: Shopping/i })).toBeInTheDocument();
    expect(mockRecordCorrection).toHaveBeenCalledWith("MyShop", CATEGORIES[2].id);

    // Clear and re-enter same merchant — learned mapping takes effect automatically!
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.change(input, { target: { value: "MyShop 500" } });
    expect(screen.getByRole("button", { name: /Edit category: Shopping/i })).toHaveAttribute(
      "data-low-confidence",
      "false"
    );
  });

  it("parses pasted multi-line text into a review list before saving", async () => {
    mockQuickSave.mockResolvedValueOnce({
      ids: ["10000000-0000-0000-0000-000000000001", "10000000-0000-0000-0000-000000000002"],
      count: 2,
    });
    render(<QuickAddBar accounts={ACCOUNTS} categories={CATEGORIES} />);
    const input = screen.getByRole("textbox", { name: /Quick add transaction/i });

    fireEvent.paste(input, {
      clipboardData: {
        getData: () => "Coffee 350 cash\nInternet 1500 bank",
      },
    });

    expect(await screen.findByText(/Review Pasted Transactions \(2\)/i)).toBeInTheDocument();
    const saveBtn = screen.getByRole("button", { name: /Save 2 Transactions/i });
    fireEvent.click(saveBtn);

    await waitFor(() => expect(mockQuickSave).toHaveBeenCalledTimes(1));
    expect(mockQuickSave.mock.calls[0][0]).toHaveLength(2);
    expect(mockQuickSave.mock.calls[0][0][0].amountCents).toBe(35000);
    expect(mockQuickSave.mock.calls[0][0][1].amountCents).toBe(150000);
  });

  it("keeps AI fallback OFF by default and enables Ask AI when toggled on", async () => {
    mockQuickParseAi.mockResolvedValueOnce({
      type: "expense",
      merchant: "Mystery Cafe",
      amountCents: 45000,
      currency: "NPR",
      categoryId: CATEGORIES[0].id,
      categoryName: CATEGORIES[0].name,
      accountId: ACCOUNTS[1].id,
      accountName: ACCOUNTS[1].name,
      date: "2026-05-15",
      confidence: 0.9,
      reasoning: "AI resolved",
      aiAvailable: true,
    });

    render(<QuickAddBar accounts={ACCOUNTS} categories={CATEGORIES} />);
    const input = screen.getByRole("textbox", { name: /Quick add transaction/i });

    fireEvent.change(input, { target: { value: "Randomxyz 450 cash" } });
    expect(screen.queryByRole("button", { name: /Ask AI/i })).not.toBeInTheDocument();

    const settingsBtn = screen.getByRole("button", { name: /Quick add settings/i });
    fireEvent.click(settingsBtn);
    const toggle = await screen.findByRole("switch", { name: /Enable optional AI parsing fallback/i });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    fireEvent.click(toggle);
    fireEvent.click(settingsBtn);

    const askAiBtn = await screen.findByRole("button", { name: /Ask AI/i });
    fireEvent.click(askAiBtn);

    await waitFor(() => expect(mockQuickParseAi).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: /Edit category: Dining & Drinks/i })).toBeInTheDocument();
  });

  it("masks preview amount chip and toast digits when Privacy Mode is ON", async () => {
    mockPrivacyMode = true;
    render(<QuickAddBar accounts={ACCOUNTS} categories={CATEGORIES} />);
    const input = screen.getByRole("textbox", { name: /Quick add transaction/i });

    fireEvent.change(input, { target: { value: "Coffee 350 cash" } });
    const amountChip = screen.getByRole("button", { name: "Edit amount: amount hidden" });
    expect(amountChip).toHaveTextContent("••••");
    expect(amountChip.textContent).not.toMatch(/350/);

    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(mockToastSuccess).toHaveBeenCalledTimes(1));
    expect(mockToastSuccess.mock.calls[0][1].description).toContain("Amount hidden");
    expect(mockToastSuccess.mock.calls[0][1].description).not.toMatch(/350/);
  });
});
