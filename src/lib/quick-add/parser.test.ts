import { describe, it, expect, beforeEach } from "vitest";
import {
  parseQuickAdd,
  parseQuickAddBatch,
  type QuickAddAccount,
  type QuickAddCategory,
  type QuickAddParseContext,
} from "./parser";
import {
  QUICK_ADD_STORAGE_KEY,
  buildMergedLearnedMappings,
  loadLearnedMappings,
  normalizeMerchantKey,
  saveLearnedCorrection,
} from "./learning";

const TEST_ACCOUNTS: QuickAddAccount[] = [
  { id: "acc-cash", name: "Cash Wallet", type: "cash" },
  { id: "acc-bank", name: "Primary Bank", type: "checking", institution: "Global Bank" },
  { id: "acc-esewa", name: "eSewa", type: "wallet", institution: "eSewa" },
  { id: "acc-card", name: "Visa Credit Card", type: "credit", institution: "HBL" },
];

const AMBIGUOUS_BANK_ACCOUNTS: QuickAddAccount[] = [
  { id: "acc-cash", name: "Cash", type: "cash" },
  { id: "acc-nabil", name: "Nabil Bank", type: "bank", institution: "Nabil" },
  { id: "acc-nic", name: "NIC Asia Bank", type: "bank", institution: "NIC Asia" },
];

const TEST_CATEGORIES: QuickAddCategory[] = [
  { id: "cat-dining", name: "Dining & Drinks", type: "expense" },
  { id: "cat-groceries", name: "Groceries & Food", type: "expense" },
  { id: "cat-transport", name: "Transportation", type: "expense" },
  { id: "cat-housing", name: "Housing & Rent", type: "expense" },
  { id: "cat-utilities", name: "Utilities & Bills", type: "expense" },
  { id: "cat-entertainment", name: "Entertainment", type: "expense" },
  { id: "cat-health", name: "Health & Wellness", type: "expense" },
  { id: "cat-shopping", name: "Shopping", type: "expense" },
  { id: "cat-salary", name: "Salary & Wages", type: "income" },
  { id: "cat-freelance", name: "Freelance & Extra", type: "income" },
  { id: "cat-other-inc", name: "Other Income", type: "income" },
];

// Friday, May 15, 2026
const REF_DATE = new Date(2026, 4, 15, 12, 0, 0, 0);

function makeCtx(overrides: Partial<QuickAddParseContext> = {}): QuickAddParseContext {
  return {
    accounts: TEST_ACCOUNTS,
    categories: TEST_CATEGORIES,
    defaultCurrency: "NPR",
    referenceDate: REF_DATE,
    ...overrides,
  };
}

interface ParserCase {
  name: string;
  input: string;
  ctx?: Partial<QuickAddParseContext>;
  expected: {
    type?: "expense" | "income";
    amountMinor?: number | null;
    currency?: string;
    merchant?: string;
    categoryName?: string;
    accountName?: string | null;
    date?: string;
    needsReview?: boolean;
    lowAmountConfidence?: boolean;
    lowAccountConfidence?: boolean;
    lowCategoryConfidence?: boolean;
    lowDateConfidence?: boolean;
  };
}

const TABLE_CASES: ParserCase[] = [
  // --- Core canonical examples ---
  {
    name: "canonical Coffee 350 cash",
    input: "Coffee 350 cash",
    expected: {
      type: "expense",
      amountMinor: 35000,
      currency: "NPR",
      merchant: "Coffee",
      categoryName: "Dining & Drinks",
      accountName: "Cash Wallet",
      date: "2026-05-15",
      needsReview: false,
    },
  },
  {
    name: "canonical Internet 1500 bank",
    input: "Internet 1500 bank",
    expected: {
      type: "expense",
      amountMinor: 150000,
      merchant: "Internet",
      categoryName: "Utilities & Bills",
      accountName: "Primary Bank",
      date: "2026-05-15",
      needsReview: false,
    },
  },
  // --- Amount & currency parsing variants ---
  {
    name: "comma formatted 1,500",
    input: "Grocery 1,500 cash",
    expected: { amountMinor: 150000, categoryName: "Groceries & Food", accountName: "Cash Wallet" },
  },
  {
    name: "decimal comma 10,500.75",
    input: "Rent 10,500.75 bank",
    expected: { amountMinor: 1050075, categoryName: "Housing & Rent", accountName: "Primary Bank" },
  },
  {
    name: "k suffix decimal 1.5k",
    input: "Worldlink wifi 1.5k esewa",
    expected: { amountMinor: 150000, categoryName: "Utilities & Bills", accountName: "eSewa" },
  },
  {
    name: "k suffix integer 2k",
    input: "Dinner 2k card",
    expected: { amountMinor: 200000, categoryName: "Dining & Drinks", accountName: "Visa Credit Card" },
  },
  {
    name: "fractional k 0.5k",
    input: "Taxi 0.5k cash",
    expected: { amountMinor: 50000, categoryName: "Transportation", accountName: "Cash Wallet" },
  },
  {
    name: "million suffix 1.2m",
    input: "Bonus +1.2m bank",
    expected: { type: "income", amountMinor: 120000000, accountName: "Primary Bank" },
  },
  {
    name: "prefix rs 350",
    input: "Momos rs 350 cash",
    expected: { amountMinor: 35000, currency: "NPR", merchant: "Momos", categoryName: "Dining & Drinks" },
  },
  {
    name: "prefix Rs. 450",
    input: "Chai Rs. 450 wallet",
    expected: { amountMinor: 45000, currency: "NPR", accountName: "Cash Wallet" },
  },
  {
    name: "suffix 350rs",
    input: "Bus ticket 350rs cash",
    expected: { amountMinor: 35000, currency: "NPR", categoryName: "Transportation" },
  },
  {
    name: "suffix npr 800npr",
    input: "Snacks 800npr cash",
    expected: { amountMinor: 80000, currency: "NPR", categoryName: "Dining & Drinks" },
  },
  {
    name: "dollar $12.50 overrides defaultCurrency",
    input: "Spotify $12.50 card",
    expected: { amountMinor: 1250, currency: "USD", merchant: "Spotify", categoryName: "Entertainment" },
  },
  {
    name: "USD suffix 25 usd",
    input: "Steam 25 usd card",
    expected: { amountMinor: 2500, currency: "USD", categoryName: "Entertainment" },
  },
  {
    name: "EUR symbol €45.99",
    input: "Museum €45.99",
    expected: { amountMinor: 4599, currency: "EUR" },
  },
  {
    name: "GBP symbol £19.5",
    input: "Bookshop £19.50 card",
    expected: { amountMinor: 1950, currency: "GBP", categoryName: "Shopping" },
  },
  {
    name: "INR symbol ₹500",
    input: "Metro ₹500 cash",
    expected: { amountMinor: 50000, currency: "INR", categoryName: "Transportation" },
  },
  {
    name: "CAD prefix CA$40",
    input: "Tim Hortons CA$40 card",
    expected: { amountMinor: 4000, currency: "CAD" },
  },
  // --- Date parsing ---
  {
    name: "yesterday coffee 350 cash",
    input: "yesterday coffee 350 cash",
    expected: { date: "2026-05-14", merchant: "Coffee", amountMinor: 35000, accountName: "Cash Wallet" },
  },
  {
    name: "today prefix",
    input: "Today lunch 600",
    expected: { date: "2026-05-15", amountMinor: 60000, categoryName: "Dining & Drinks" },
  },
  {
    name: "tomorrow date word",
    input: "tomorrow rent 25k bank",
    expected: { date: "2026-05-16", amountMinor: 2500000, categoryName: "Housing & Rent" },
  },
  {
    name: "weekday mon resolves most recent Monday (May 11)",
    input: "mon groceries 1200 cash",
    expected: { date: "2026-05-11", amountMinor: 120000, categoryName: "Groceries & Food" },
  },
  {
    name: "last fri on Friday resolves 7 days ago (May 8)",
    input: "last fri pizza 900 card",
    expected: { date: "2026-05-08", amountMinor: 90000, categoryName: "Dining & Drinks" },
  },
  {
    name: "3 days ago offset",
    input: "3 days ago electricity 2100 esewa",
    expected: { date: "2026-05-12", amountMinor: 210000, categoryName: "Utilities & Bills" },
  },
  {
    name: "2 weeks ago offset",
    input: "2 weeks ago gym 4000 bank",
    expected: { date: "2026-05-01", amountMinor: 400000, categoryName: "Health & Wellness" },
  },
  {
    name: "unambiguous dd/mm (25/04)",
    input: "25/04 dinner 1800 card",
    expected: { date: "2026-04-25", amountMinor: 180000, lowDateConfidence: false },
  },
  {
    name: "ambiguous dd/mm (05/04) warns low date confidence",
    input: "05/04 dinner 1800 card",
    expected: { date: "2026-04-05", amountMinor: 180000, lowDateConfidence: true },
  },
  {
    name: "ISO date 2026-05-03",
    input: "2026-05-03 Pharmacy 650 cash",
    expected: { date: "2026-05-03", amountMinor: 65000, categoryName: "Health & Wellness" },
  },
  {
    name: "month-day oct 5 rolls back to 2025",
    input: "oct 5 flight 15k card",
    expected: { date: "2025-10-05", amountMinor: 1500000, categoryName: "Transportation" },
  },
  {
    name: "day-month 5 may resolves 2026-05-05",
    input: "5 may coffee 250 cash",
    expected: { date: "2026-05-05", amountMinor: 25000, categoryName: "Dining & Drinks" },
  },
  // --- Income detection ---
  {
    name: "leading plus marks income",
    input: "+5000 freelance client bank",
    expected: { type: "income", amountMinor: 500000, categoryName: "Freelance & Extra", accountName: "Primary Bank" },
  },
  {
    name: "salary keyword marks income",
    input: "Salary 85k bank",
    expected: { type: "income", amountMinor: 8500000, categoryName: "Salary & Wages", accountName: "Primary Bank" },
  },
  {
    name: "refund keyword marks income",
    input: "Amazon refund 2400 card",
    expected: { type: "income", amountMinor: 240000, categoryName: "Other Income", accountName: "Visa Credit Card" },
  },
  {
    name: "received keyword marks income",
    input: "Received 1500 esewa",
    expected: { type: "income", amountMinor: 150000, accountName: "eSewa" },
  },
  // --- Account matching & ambiguity ---
  {
    name: "preposition via esewa matches eSewa cleanly",
    input: "Pathao 220 via esewa",
    expected: { amountMinor: 22000, merchant: "Pathao", accountName: "eSewa", categoryName: "Transportation" },
  },
  {
    name: "fuzzy typo eswa matches eSewa",
    input: "Coffee 300 eswa",
    expected: { amountMinor: 30000, accountName: "eSewa" },
  },
  {
    name: "ambiguous accounts when multiple banks share alias",
    input: "Groceries 2400 bank",
    ctx: { accounts: AMBIGUOUS_BANK_ACCOUNTS },
    expected: { amountMinor: 240000, lowAccountConfidence: true, needsReview: true },
  },
  // --- Category priority: #tag > learned > keyword > fallback ---
  {
    name: "explicit #tag overrides keyword category",
    input: "Coffee 350 cash #Entertainment",
    expected: { amountMinor: 35000, categoryName: "Entertainment", merchant: "Coffee" },
  },
  {
    name: "explicit @category matches quoted name",
    input: 'Book 850 card @"Shopping"',
    expected: { amountMinor: 85000, categoryName: "Shopping", merchant: "Book" },
  },
  {
    name: "learned merchant mapping overrides keyword dictionary",
    input: "Starbucks 450 cash",
    ctx: {
      learnedMappings: {
        starbucks: { categoryId: "cat-shopping", accountId: "acc-card" },
      },
    },
    expected: { amountMinor: 45000, categoryName: "Shopping", accountName: "Cash Wallet" },
  },
  {
    name: "learned account applies when no account spoken",
    input: "Blue Tokai 500",
    ctx: {
      learnedMappings: {
        "blue tokai": { categoryId: "cat-dining", accountId: "acc-esewa" },
      },
    },
    expected: { amountMinor: 50000, categoryName: "Dining & Drinks", accountName: "eSewa", needsReview: false },
  },
  {
    name: "unknown merchant falls back to Uncategorized and needsReview",
    input: "Randomxyz 999 cash",
    expected: { amountMinor: 99900, categoryName: "Uncategorized", lowCategoryConfidence: true, needsReview: true },
  },
  // --- Quantity vs amount & missing/ambiguous numbers ---
  {
    name: "quantity heuristic: 2 coffee 700 cash -> 700 amount, keeps 2 Coffee merchant",
    input: "2 coffee 700 cash",
    expected: {
      amountMinor: 70000,
      merchant: "2 Coffee",
      categoryName: "Dining & Drinks",
      accountName: "Cash Wallet",
      needsReview: false,
    },
  },
  {
    name: "ambiguous multiple numbers -> asks for confirmation",
    input: "coffee 350 700 cash",
    expected: { lowAmountConfidence: true, needsReview: true },
  },
  {
    name: "missing amount -> amount null and needsReview",
    input: "coffee cash",
    expected: { amountMinor: null, merchant: "Coffee", accountName: "Cash Wallet", needsReview: true },
  },
  {
    name: "missing merchant -> needsReview true",
    input: "350 cash",
    expected: { amountMinor: 35000, merchant: "", accountName: "Cash Wallet", needsReview: true },
  },
  {
    name: "empty input -> missing fields and warning",
    input: "   ",
    expected: { amountMinor: null, merchant: "", needsReview: true },
  },
];

describe("parseQuickAdd (table-driven deterministic parser)", () => {
  it.each(TABLE_CASES)("$name", ({ input, ctx, expected }) => {
    const result = parseQuickAdd(input, makeCtx(ctx));

    if (expected.type !== undefined) expect(result.type.value).toBe(expected.type);
    if (expected.amountMinor !== undefined) expect(result.amount.value).toBe(expected.amountMinor);
    if (expected.currency !== undefined) expect(result.currency).toBe(expected.currency);
    if (expected.merchant !== undefined) expect(result.merchant.value).toBe(expected.merchant);
    if (expected.categoryName !== undefined) expect(result.category.value?.name).toBe(expected.categoryName);
    if (expected.accountName !== undefined) expect(result.account.value?.name ?? null).toBe(expected.accountName);
    if (expected.date !== undefined) expect(result.date.value).toBe(expected.date);
    if (expected.needsReview !== undefined) expect(result.needsReview).toBe(expected.needsReview);
    if (expected.lowAmountConfidence !== undefined) {
      expect(result.amount.confidence < 0.7).toBe(expected.lowAmountConfidence);
    }
    if (expected.lowAccountConfidence !== undefined) {
      expect(result.account.confidence < 0.6).toBe(expected.lowAccountConfidence);
    }
    if (expected.lowCategoryConfidence !== undefined) {
      expect(result.category.confidence < 0.6).toBe(expected.lowCategoryConfidence);
    }
    if (expected.lowDateConfidence !== undefined) {
      expect(result.date.confidence < 0.75).toBe(expected.lowDateConfidence);
    }
  });

  it("provides sum and candidate alternatives for ambiguous multi-number input", () => {
    const res = parseQuickAdd("coffee 350 700 cash", makeCtx());
    expect(res.amount.alternatives).toContain(70000);
    expect(res.amount.alternatives).toContain(105000);
  });

  it("provides swap MM/DD alternative on ambiguous numeric date 05/04", () => {
    const res = parseQuickAdd("05/04 dinner 1800 card", makeCtx());
    expect(res.date.value).toBe("2026-04-05");
    expect(res.date.alternatives).toContain("2026-05-04");
  });

  it("provides multiple ambiguous accounts as alternatives", () => {
    const res = parseQuickAdd("Groceries 2400 bank", makeCtx({ accounts: AMBIGUOUS_BANK_ACCOUNTS }));
    expect(res.account.confidence).toBeLessThan(0.6);
    expect(res.account.alternatives.map((a) => a?.name)).toContain("NIC Asia Bank");
  });

  it("parseQuickAddBatch parses multiple non-empty lines independently", () => {
    const batch = parseQuickAddBatch(
      "Coffee 350 cash\n\nInternet 1500 bank\n+5000 freelance client bank\n",
      makeCtx()
    );
    expect(batch).toHaveLength(3);
    expect(batch[0].merchant.value).toBe("Coffee");
    expect(batch[0].amount.value).toBe(35000);
    expect(batch[1].category.value?.name).toBe("Utilities & Bills");
    expect(batch[2].type.value).toBe("income");
  });
});

describe("quick-add learning store", () => {
  beforeEach(() => {
    localStorage.removeItem(QUICK_ADD_STORAGE_KEY);
  });

  it("persists merchant corrections in localStorage and reloads them", () => {
    expect(normalizeMerchantKey("  Blue  Tokai ")).toBe("blue tokai");
    saveLearnedCorrection("Blue Tokai", { categoryId: "cat-shopping", accountId: "acc-esewa" });

    const reloaded = loadLearnedMappings();
    expect(reloaded["blue tokai"]).toMatchObject({
      categoryId: "cat-shopping",
      accountId: "acc-esewa",
    });

    const parsed = parseQuickAdd("Blue Tokai 450", makeCtx({ learnedMappings: reloaded }));
    expect(parsed.category.value?.id).toBe("cat-shopping");
    expect(parsed.account.value?.id).toBe("acc-esewa");
  });

  it("merges historical dominance with explicit overrides taking priority", () => {
    saveLearnedCorrection("Starbucks", { categoryId: "cat-shopping" });
    const merged = buildMergedLearnedMappings([
      { merchant: "Starbucks", categoryId: "cat-dining", accountId: "acc-cash", type: "expense" },
      { merchant: "Starbucks", categoryId: "cat-dining", accountId: "acc-cash", type: "expense" },
      { merchant: "Bhatbhateni", categoryId: "cat-groceries", accountId: "acc-esewa", type: "expense" },
      { merchant: "Transfer", categoryId: "cat-dining", accountId: "acc-cash", type: "transfer", transferGroupId: "tr-1" },
    ]);

    // Explicit override wins on category, history fills accountId
    expect(merged["starbucks"].categoryId).toBe("cat-shopping");
    expect(merged["starbucks"].accountId).toBe("acc-cash");
    // Pure history fills Bhatbhateni
    expect(merged["bhatbhateni"].categoryId).toBe("cat-groceries");
    expect(merged["bhatbhateni"].accountId).toBe("acc-esewa");
    // Transfers ignored
    expect(merged["transfer"]).toBeUndefined();
  });
});
