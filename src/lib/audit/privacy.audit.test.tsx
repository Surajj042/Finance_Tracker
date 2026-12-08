import { describe, expect, it, vi } from "vitest";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { redactMonetaryText } from "../currency";
import { Money } from "@/components/ui/money";
import { PreferencesProvider } from "@/components/providers/preferences-provider";
import { QuickAddBar } from "@/components/transactions/quick-add-bar";

const AnyPreferencesProvider = PreferencesProvider as React.ComponentType<any>;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/app/(workspace)/dashboard/actions", () => ({
  quickSaveTransactions: vi.fn(),
  deleteTransactions: vi.fn(),
  saveTransaction: vi.fn(),
}));

vi.mock("@/app/(workspace)/dashboard/actions/ai-actions", () => ({
  recordCategoryCorrection: vi.fn(),
  quickParseWithAi: vi.fn(),
  scanReceipt: vi.fn(),
}));

describe("AUD Privacy Mode Masking & Leak Checks", () => {
  it("redacts currency amounts in freeform text while keeping percentages intact", () => {
    const input = "Dining spent Rs. 1,234.56 (+25.5% vs baseline 450.00, 2x higher).";
    const redacted = redactMonetaryText(input);
    expect(redacted).not.toContain("1,234.56");
    expect(redacted).not.toContain("450.00");
    expect(redacted).toContain("25.5%");
    expect(redacted).toContain("2x");
  });

  it("masks Money component output and hides raw amount from DOM in privacy mode", () => {
    render(
      React.createElement(
        AnyPreferencesProvider,
        { initialPreferences: { privacyMask: true } },
        React.createElement(Money, { cents: 987654, currency: "NPR" })
      )
    );
    expect(document.body.textContent).not.toContain("9,876.54");
    expect(document.body.textContent).toContain("••••");
  });

  it("AUD-027: QuickAddBar candidate popover does not leak unmasked amounts when privacy mode is active", () => {
    render(
      React.createElement(
        AnyPreferencesProvider,
        { initialPreferences: { privacyMask: true } },
        React.createElement(QuickAddBar, {
          accounts: [{ id: "a1", name: "Cash", type: "cash" }],
          categories: [{ id: "c1", name: "Food", type: "expense" }],
          transactions: [],
        })
      )
    );

    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "Coffee 120 350 cash" } });
    const amountChip = screen.getByRole("button", { name: /amount/i });
    fireEvent.click(amountChip);

    expect(document.body.textContent).not.toContain("Rs. 120.00");
    expect(document.body.textContent).not.toContain("Rs. 350.00");
  });

  it("AUD-027: QuickAddBar preview chip still lets user verify parsed amount before saving when privacy mode is active", () => {
    render(
      React.createElement(
        AnyPreferencesProvider,
        { initialPreferences: { privacyMask: true } },
        React.createElement(QuickAddBar, {
          accounts: [{ id: "a1", name: "Cash", type: "cash" }],
          categories: [{ id: "c1", name: "Food", type: "expense" }],
          transactions: [],
        })
      )
    );

    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "500 on 5th" } });
    const amountChip = screen.getByRole("button", { name: /Edit amount/i });
    expect(amountChip.textContent).toContain("••••");

    // Clicking the chip lets the user inspect and verify the parsed amount before saving
    fireEvent.click(amountChip);
    const amountInput = document.getElementById("qa-edit-amount") as HTMLInputElement;
    expect(amountInput).toBeTruthy();
    expect(amountInput.value).toBe("500");
  });
});
