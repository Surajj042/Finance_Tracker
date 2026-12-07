import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseQuickAdd, type QuickAddAccount, type QuickAddCategory } from "../quick-add/parser";

const ACCOUNTS: QuickAddAccount[] = [
  { id: "acc-cash", name: "Cash Wallet", type: "cash", isArchived: false },
  { id: "acc-bank", name: "Nabil Bank", type: "checking", institution: "Nabil", isArchived: false },
];

const CATEGORIES: QuickAddCategory[] = [
  { id: "cat-food", name: "Food & Dining", type: "expense" },
  { id: "cat-coffee", name: "Coffee", type: "expense" },
  { id: "cat-sal", name: "Salary", type: "income" },
];

describe("AUD Quick-Add Natural Language Parser", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Friday, 2026-11-20 at local noon
    vi.setSystemTime(new Date(2026, 10, 20, 12, 0, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("parses shorthand '5k', '1.5m', and 'rs 500' into exact minor units", () => {
    const p5k = parseQuickAdd("Coffee 5k", {
      accounts: ACCOUNTS,
      categories: CATEGORIES,
      defaultCurrency: "NPR",
    });
    expect(p5k.amount.value).toBe(500_000);
    expect(p5k.currency).toBe("NPR");

    const p15m = parseQuickAdd("House 1.5m", {
      accounts: ACCOUNTS,
      categories: CATEGORIES,
      defaultCurrency: "NPR",
    });
    expect(p15m.amount.value).toBe(150_000_000);

    const prs = parseQuickAdd("rs 500", {
      accounts: ACCOUNTS,
      categories: CATEGORIES,
      defaultCurrency: "USD",
    });
    expect(prs.amount.value).toBe(50_000);
    expect(prs.currency).toBe("NPR");
    expect(prs.needsReview).toBe(true);
  });

  it("parses 'yesterday' and 'last friday' relative to mocked clock", () => {
    const pYest = parseQuickAdd("Tea 100 yesterday", {
      accounts: ACCOUNTS,
      categories: CATEGORIES,
      defaultCurrency: "NPR",
    });
    expect(pYest.date.value).toBe("2026-11-19");

    // Today is Friday 2026-11-20 -> 'last friday' resolves to 2026-11-13
    const pFri = parseQuickAdd("Lunch 250 last friday", {
      accounts: ACCOUNTS,
      categories: CATEGORIES,
      defaultCurrency: "NPR",
    });
    expect(pFri.date.value).toBe("2026-11-13");
  });

  it("documents '500 on 5th' behavior: ordinal day is not parsed as date and becomes merchant '5th'", () => {
    const p = parseQuickAdd("500 on 5th", {
      accounts: ACCOUNTS,
      categories: CATEGORIES,
      defaultCurrency: "NPR",
    });
    expect(p.amount.value).toBe(50_000);
    expect(p.date.value).toBe("2026-11-20");
    expect(p.merchant.value).toBe("5th");
  });

  it("disambiguates multiple numbers like '2 coffee 500'", () => {
    const p = parseQuickAdd("2 coffee 500", {
      accounts: ACCOUNTS,
      categories: CATEGORIES,
      defaultCurrency: "NPR",
    });
    expect(p.amount.value).toBe(50_000);
  });
});
