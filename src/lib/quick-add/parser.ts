/**
 * Pure, deterministic, offline-first natural-language transaction quick-add parser.
 * Pipeline:
 *   tokenise/spans -> detect type -> extract #tag/@category -> extract date ->
 *   extract & disambiguate amount(s) -> match account -> match category -> merchant remainder.
 *
 * Monetary amounts are always emitted in integer minor units via toMinorUnits.
 */

import { toMinorUnits } from "@/lib/financial";

export interface QuickAddAccount {
  id: string;
  name: string;
  type?: string | null;
  institution?: string | null;
  isArchived?: boolean;
}

export interface QuickAddCategory {
  id: string;
  name: string;
  type: "income" | "expense" | "transfer" | string;
  icon?: string | null;
  color?: string | null;
}

export interface LearnedMerchantMapping {
  categoryId?: string | null;
  accountId?: string | null;
  updatedAt?: number;
}

export interface QuickAddParseContext {
  accounts: QuickAddAccount[];
  categories: QuickAddCategory[];
  defaultCurrency?: string;
  referenceDate?: Date;
  learnedMappings?: Record<string, LearnedMerchantMapping>;
}

export interface FieldConfidence<T> {
  value: T;
  confidence: number; // 0..1
  source:
    | "explicit"
    | "tag"
    | "learned"
    | "history"
    | "keyword"
    | "alias"
    | "fuzzy"
    | "heuristic"
    | "default"
    | "fallback"
    | "missing";
  reason?: string;
  alternatives: T[];
  matchedText?: string;
}

export interface ParsedQuickAdd {
  raw: string;
  type: FieldConfidence<"expense" | "income">;
  merchant: FieldConfidence<string>;
  amount: FieldConfidence<number | null>; // integer minor units
  currency: string;
  category: FieldConfidence<{ id: string | null; name: string } | null>;
  account: FieldConfidence<{ id: string; name: string } | null>;
  date: FieldConfidence<string>; // YYYY-MM-DD
  overallConfidence: number;
  needsReview: boolean;
  warnings: string[];
}

interface Span {
  start: number;
  end: number;
}

interface AmountCandidate {
  start: number;
  end: number;
  raw: string;
  major: number;
  minor: number;
  currency?: string;
  hasCurrencyMarker: boolean;
  hasMultiplier: boolean;
  hasDecimalOrComma: boolean;
  hasLeadingPlus: boolean;
  precedingWord: string | null;
  followingWord: string | null;
}

const INCOME_KEYWORDS = new Set([
  "salary",
  "payroll",
  "wages",
  "received",
  "recv",
  "refund",
  "refunded",
  "reimbursement",
  "reimbursed",
  "cashback",
  "dividend",
  "dividends",
  "bonus",
  "freelance",
  "deposit",
  "deposited",
  "credited",
  "stipend",
  "allowance",
  "interest",
  "income",
  "payout",
]);

const ACCOUNT_ALIAS_GROUPS: Record<string, string[]> = {
  cash: ["cash", "wallet", "petty", "notes", "pocket"],
  bank: ["bank", "checking", "savings", "current", "debit", "account", "ac"],
  card: ["card", "credit", "cc", "visa", "mastercard", "amex"],
  esewa: ["esewa", "e-sewa"],
  khalti: ["khalti"],
  imepay: ["imepay", "ime"],
  fonepay: ["fonepay"],
  paypal: ["paypal"],
  venmo: ["venmo"],
};

const ACCOUNT_FILLER_PREPOSITIONS = new Set(["via", "from", "with", "on", "in", "by", "using", "to", "paid"]);
const CONNECTOR_STOPWORDS = new Set(["on", "at", "for", "from", "via", "with", "by", "in", "of", "the", "a", "an", "paid", "spent", "got", "received"]);

const CURRENCY_ALIASES: Array<{ re: RegExp; code: string }> = [
  { re: /^ca\$/i, code: "CAD" },
  { re: /^a\$/i, code: "AUD" },
  { re: /^\$$/, code: "USD" },
  { re: /^usd$/i, code: "USD" },
  { re: /^rs\.?$/i, code: "NPR" },
  { re: /^npr$/i, code: "NPR" },
  { re: /^रू$/, code: "NPR" },
  { re: /^inr$/i, code: "INR" },
  { re: /^₹$/, code: "INR" },
  { re: /^eur$/i, code: "EUR" },
  { re: /^€$/, code: "EUR" },
  { re: /^gbp$/i, code: "GBP" },
  { re: /^£$/, code: "GBP" },
  { re: /^jpy$/i, code: "JPY" },
  { re: /^¥$/, code: "JPY" },
  { re: /^cad$/i, code: "CAD" },
  { re: /^aud$/i, code: "AUD" },
];

/** Keyword dictionary aligned with FinSpace default categories + common everyday aliases. */
const CATEGORY_KEYWORD_RULES: Array<{ keywords: string[]; categoryNames: string[]; typeHint?: "income" | "expense" }> = [
  {
    keywords: [
      "coffee", "cafe", "espresso", "latte", "tea", "chai", "matcha", "restaurant",
      "starbucks", "mcdonald", "burger", "pizza", "momo", "momos", "lunch", "dinner",
      "breakfast", "brunch", "snack", "snacks", "bakery", "bar", "kitchen", "diner",
      "bhoj", "foodmandu", "pathao food", "eat", "meal", "drinks", "beer", "boba",
    ],
    categoryNames: ["Dining & Drinks", "Food & Drink", "Food", "Dining"],
    typeHint: "expense",
  },
  {
    keywords: [
      "grocery", "groceries", "supermarket", "mart", "bhatbhateni", "bigmart",
      "salesberry", "walmart", "trader joe", "costco", "whole foods", "vegetable",
      "vegetables", "veggies", "fruit", "fruits", "meat", "milk", "bread", "eggs", "rice",
    ],
    categoryNames: ["Groceries & Food", "Groceries", "Food & Drink", "Food"],
    typeHint: "expense",
  },
  {
    keywords: [
      "fuel", "petrol", "diesel", "gas", "uber", "lyft", "pathao", "indrive", "taxi",
      "cab", "bus", "micro", "tempo", "parking", "toll", "subway", "transit", "metro",
      "flight", "airline", "ticket", "train", "bike", "servicing",
    ],
    categoryNames: ["Transportation", "Transport", "Travel"],
    typeHint: "expense",
  },
  {
    keywords: [
      "rent", "mortgage", "apartment", "housing", "lease", "room", "flat", "hostel", "maintenance",
    ],
    categoryNames: ["Housing & Rent", "Housing", "Rent"],
    typeHint: "expense",
  },
  {
    keywords: [
      "electricity", "electric", "water", "internet", "wifi", "wi-fi", "fiber",
      "worldlink", "vianet", "classictech", "subisu", "dishhome", "nea", "khanepani",
      "utility", "utilities", "bill", "bills", "telecom", "ntc", "ncell", "recharge",
      "topup", "top-up", "mobile data", "phone bill",
    ],
    categoryNames: ["Utilities & Bills", "Utilities", "Bills"],
    typeHint: "expense",
  },
  {
    keywords: [
      "netflix", "spotify", "youtube", "cinema", "qfx", "steam", "game", "gaming",
      "movie", "movies", "theatre", "concert", "hulu", "disney", "club", "subscription",
    ],
    categoryNames: ["Entertainment", "Subscriptions"],
    typeHint: "expense",
  },
  {
    keywords: [
      "hospital", "pharmacy", "medicine", "meds", "clinic", "dental", "dentist",
      "doctor", "checkup", "lab", "gym", "fitness", "wellness", "therapy", "salon", "haircut",
    ],
    categoryNames: ["Health & Wellness", "Health", "Medical"],
    typeHint: "expense",
  },
  {
    keywords: [
      "amazon", "daraz", "ebay", "shop", "shopping", "clothes", "clothing", "apparel",
      "shoes", "sneakers", "electronics", "gadget", "gift", "book", "books", "bookshop",
      "bookstore", "stationary", "stationery",
    ],
    categoryNames: ["Shopping", "Retail"],
    typeHint: "expense",
  },
  {
    keywords: ["salary", "payroll", "wages", "employer", "paycheck"],
    categoryNames: ["Salary & Wages", "Salary", "Income"],
    typeHint: "income",
  },
  {
    keywords: ["dividend", "dividends", "nepse", "interest", "capital gain", "t-bill", "debenture", "stock payout"],
    categoryNames: ["Investments & Dividends", "Investments", "Other Income"],
    typeHint: "income",
  },
  {
    keywords: ["freelance", "upwork", "fiverr", "contract", "consulting", "client", "project", "gig"],
    categoryNames: ["Freelance & Extra", "Freelance", "Other Income"],
    typeHint: "income",
  },
  {
    keywords: ["refund", "reimbursement", "cashback", "bonus", "gift received", "received", "stipend", "allowance"],
    categoryNames: ["Other Income", "Salary & Wages"],
    typeHint: "income",
  },
];

const WEEKDAY_MAP: Record<string, number> = {
  sun: 0, sunday: 0,
  mon: 1, monday: 1,
  tue: 2, tues: 2, tuesday: 2,
  wed: 3, weds: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4,
  fri: 5, friday: 5,
  sat: 6, saturday: 6,
};

const MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

function toYmd(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDays(base: Date, delta: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta, 12, 0, 0, 0);
}

function isValidYmd(year: number, monthIdx: number, day: number): boolean {
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return false;
  const dt = new Date(year, monthIdx, day, 12, 0, 0, 0);
  return dt.getFullYear() === year && dt.getMonth() === monthIdx && dt.getDate() === day;
}

function overlapsConsumed(spans: Span[], start: number, end: number): boolean {
  return spans.some((s) => start < s.end && end > s.start);
}

function markConsumed(spans: Span[], start: number, end: number) {
  spans.push({ start, end });
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = prev[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + cost);
      diag = temp;
    }
  }
  return prev[b.length];
}

function normalizeCurrencyCode(rawCurrency: string | undefined): string | undefined {
  if (!rawCurrency) return undefined;
  const trimmed = rawCurrency.trim();
  for (const entry of CURRENCY_ALIASES) {
    if (entry.re.test(trimmed)) return entry.code;
  }
  return undefined;
}

function normalizeMerchantKey(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

function titleCaseMerchant(text: string): string {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      if (/^\d+x?$/i.test(word)) return word.toLowerCase();
      if (word.length <= 2 && word === word.toUpperCase()) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

function buildWordMatches(text: string, consumed: Span[]): Array<{ word: string; lower: string; start: number; end: number }> {
  const out: Array<{ word: string; lower: string; start: number; end: number }> = [];
  const re = /[A-Za-z0-9][A-Za-z0-9'&.\-]*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (!overlapsConsumed(consumed, start, end)) {
      out.push({ word: m[0], lower: m[0].toLowerCase(), start, end });
    }
  }
  return out;
}

function extractTags(
  text: string,
  consumed: Span[],
  categories: QuickAddCategory[],
  txType: "expense" | "income"
): FieldConfidence<{ id: string | null; name: string } | null> | null {
  const tagRegex = /(?:^|\s)([#@])(?:"([^"]+)"|'([^']+)'|([A-Za-z0-9_&-]+))/g;
  const matches: Array<{ raw: string; tagValue: string; start: number; end: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = tagRegex.exec(text)) !== null) {
    const leadSpace = m[0].startsWith(m[1]) ? 0 : 1;
    const start = m.index + leadSpace;
    const end = m.index + m[0].length;
    const tagValue = (m[2] || m[3] || m[4] || "").trim();
    if (tagValue) {
      matches.push({ raw: text.slice(start, end), tagValue, start, end });
    }
  }

  if (matches.length === 0) return null;

  const first = matches[0];
  markConsumed(consumed, first.start, first.end);

  const normalizedTag = first.tagValue.toLowerCase().replace(/[-_]+/g, " ");
  const usableCats = categories.filter((c) => c.type !== "transfer");

  const scored = usableCats
    .map((cat) => {
      const catLower = cat.name.toLowerCase();
      let score = 0;
      if (catLower === normalizedTag) score = 1.0;
      else if (catLower.split(/[\s&/]+/).includes(normalizedTag)) score = 0.96;
      else if (catLower.includes(normalizedTag) || normalizedTag.includes(catLower)) score = 0.9;
      else {
        const dist = Math.min(...catLower.split(/[\s&/]+/).map((p) => levenshtein(normalizedTag, p)));
        if (dist <= 2 && normalizedTag.length >= 4) score = 0.78 - dist * 0.08;
      }
      if (cat.type === txType && score > 0) score += 0.02;
      return { cat, score };
    })
    .filter((s) => s.score > 0.5)
    .sort((a, b) => b.score - a.score);

  if (scored.length > 0) {
    return {
      value: { id: scored[0].cat.id, name: scored[0].cat.name },
      confidence: Math.min(0.98, scored[0].score),
      source: "tag",
      matchedText: first.raw,
      alternatives: scored.slice(1, 5).map((s) => ({ id: s.cat.id, name: s.cat.name })),
    };
  }

  return {
    value: { id: null, name: "Uncategorized" },
    confidence: 0.4,
    source: "tag",
    reason: `No category matching "${first.raw}"`,
    matchedText: first.raw,
    alternatives: usableCats.slice(0, 5).map((c) => ({ id: c.id, name: c.name })),
  };
}

function extractDateField(text: string, consumed: Span[], referenceDate: Date): FieldConfidence<string> {
  const todayMid = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate(), 12, 0, 0, 0);
  const candidates: Array<{
    start: number;
    end: number;
    ymd: string;
    confidence: number;
    source: FieldConfidence<string>["source"];
    reason?: string;
    alternatives: string[];
  }> = [];

  // 1. ISO date: YYYY-MM-DD
  for (const m of text.matchAll(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g)) {
    const start = m.index!;
    const end = start + m[0].length;
    if (overlapsConsumed(consumed, start, end)) continue;
    const y = Number(m[1]), mo = Number(m[2]) - 1, d = Number(m[3]);
    if (isValidYmd(y, mo, d)) {
      candidates.push({
        start, end,
        ymd: toYmd(new Date(y, mo, d, 12)),
        confidence: 0.98,
        source: "explicit",
        alternatives: [],
      });
    }
  }

  // 2. Relative keywords: today, yesterday, tomorrow
  for (const m of text.matchAll(/\b(today|yesterday|ytd|yday|tomorrow|tmrw)\b/gi)) {
    const start = m.index!;
    const end = start + m[0].length;
    if (overlapsConsumed(consumed, start, end)) continue;
    const w = m[1].toLowerCase();
    const delta = w === "today" ? 0 : w === "tomorrow" || w === "tmrw" ? 1 : -1;
    candidates.push({
      start, end,
      ymd: toYmd(addDays(todayMid, delta)),
      confidence: 0.98,
      source: "explicit",
      alternatives: [],
    });
  }

  // 3. Relative offset: "3 days ago", "2 weeks ago"
  for (const m of text.matchAll(/\b(\d{1,3})\s+(day|days|week|weeks)\s+ago\b/gi)) {
    const start = m.index!;
    const end = start + m[0].length;
    if (overlapsConsumed(consumed, start, end)) continue;
    const qty = Number(m[1]);
    const unit = m[2].toLowerCase().startsWith("week") ? 7 : 1;
    candidates.push({
      start, end,
      ymd: toYmd(addDays(todayMid, -(qty * unit))),
      confidence: 0.95,
      source: "explicit",
      alternatives: [],
    });
  }

  // 4. Month name + day OR day + month name ("oct 5", "October 5th", "5 oct", "5th oct 2025")
  const monthNamesPattern = Object.keys(MONTH_MAP).join("|");
  const monthDayRe = new RegExp(`\\b(${monthNamesPattern})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(\\d{4}))?\\b`, "gi");
  for (const m of text.matchAll(monthDayRe)) {
    const start = m.index!;
    const end = start + m[0].length;
    if (overlapsConsumed(consumed, start, end)) continue;
    const mo = MONTH_MAP[m[1].toLowerCase()];
    const day = Number(m[2]);
    let year = m[3] ? Number(m[3]) : todayMid.getFullYear();
    if (!isValidYmd(year, mo, day)) continue;
    let dt = new Date(year, mo, day, 12);
    // If no explicit year and parsed month is > 2 months in the future, assume previous year
    if (!m[3] && dt.getTime() - todayMid.getTime() > 60 * 86_400_000) {
      year -= 1;
      if (isValidYmd(year, mo, day)) dt = new Date(year, mo, day, 12);
    }
    candidates.push({ start, end, ymd: toYmd(dt), confidence: 0.96, source: "explicit", alternatives: [] });
  }

  const dayMonthRe = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthNamesPattern})\\.?(?:,?\\s*(\\d{4}))?\\b`, "gi");
  for (const m of text.matchAll(dayMonthRe)) {
    const start = m.index!;
    const end = start + m[0].length;
    if (overlapsConsumed(consumed, start, end) || overlapsConsumed(candidates, start, end)) continue;
    const day = Number(m[1]);
    const mo = MONTH_MAP[m[2].toLowerCase()];
    let year = m[3] ? Number(m[3]) : todayMid.getFullYear();
    if (!isValidYmd(year, mo, day)) continue;
    let dt = new Date(year, mo, day, 12);
    if (!m[3] && dt.getTime() - todayMid.getTime() > 60 * 86_400_000) {
      year -= 1;
      if (isValidYmd(year, mo, day)) dt = new Date(year, mo, day, 12);
    }
    candidates.push({ start, end, ymd: toYmd(dt), confidence: 0.96, source: "explicit", alternatives: [] });
  }

  // 5. Weekdays: "(last|this|on)? mon..sun"
  const weekdayKeys = Object.keys(WEEKDAY_MAP).join("|");
  const weekdayRe = new RegExp(`\\b(?:(last|this|on)\\s+)?(${weekdayKeys})\\b`, "gi");
  for (const m of text.matchAll(weekdayRe)) {
    const start = m.index!;
    const end = start + m[0].length;
    if (overlapsConsumed(consumed, start, end) || overlapsConsumed(candidates, start, end)) continue;
    const qualifier = m[1]?.toLowerCase();
    const targetDow = WEEKDAY_MAP[m[2].toLowerCase()];
    const curDow = todayMid.getDay();
    let diff = (curDow - targetDow + 7) % 7;
    if (diff === 0 && qualifier === "last") diff = 7;
    candidates.push({
      start, end,
      ymd: toYmd(addDays(todayMid, -diff)),
      confidence: 0.88,
      source: "explicit",
      alternatives: diff === 0 ? [toYmd(addDays(todayMid, -7))] : [],
    });
  }

  // 6. Numeric dd/mm(/yyyy) or dd-mm(-yyyy)
  for (const m of text.matchAll(/(?<![\d.])(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?(?![\d.])/g)) {
    const start = m.index!;
    const end = start + m[0].length;
    if (overlapsConsumed(consumed, start, end) || overlapsConsumed(candidates, start, end)) continue;
    const p1 = Number(m[1]);
    const p2 = Number(m[2]);
    let year = m[3] ? Number(m[3]) : todayMid.getFullYear();
    if (year < 100) year += 2000;

    // Interpret as dd/mm first; fall back to mm/dd if p2 > 12
    let primary: Date | null = isValidYmd(year, p2 - 1, p1) ? new Date(year, p2 - 1, p1, 12) : null;
    const swapAlt: Date | null =
      p1 !== p2 && isValidYmd(year, p1 - 1, p2) ? new Date(year, p1 - 1, p2, 12) : null;

    if (!primary && swapAlt) {
      primary = swapAlt;
    }
    if (!primary) continue;

    const isAmbiguous = Boolean(primary && swapAlt && p1 <= 12 && p2 <= 12 && p1 !== p2);
    candidates.push({
      start,
      end,
      ymd: toYmd(primary),
      confidence: isAmbiguous ? 0.68 : 0.92,
      source: "explicit",
      reason: isAmbiguous ? `Parsed ${m[0]} as DD/MM` : undefined,
      alternatives: isAmbiguous && swapAlt ? [toYmd(swapAlt)] : [],
    });
  }

  if (candidates.length === 0) {
    return {
      value: toYmd(todayMid),
      confidence: 1.0,
      source: "default",
      alternatives: [toYmd(addDays(todayMid, -1))],
    };
  }

  candidates.sort((a, b) => a.start - b.start);
  const chosen = candidates[0];
  markConsumed(consumed, chosen.start, chosen.end);
  return {
    value: chosen.ymd,
    confidence: chosen.confidence,
    source: chosen.source,
    reason: chosen.reason,
    matchedText: text.slice(chosen.start, chosen.end),
    alternatives: chosen.alternatives,
  };
}

function extractAmountAndCurrency(
  text: string,
  consumed: Span[],
  defaultCurrency: string
): { amount: FieldConfidence<number | null>; currency: string } {
  // Match optional sign + optional currency prefix + number + optional k/m multiplier + optional currency suffix
  const re =
    /(?<![A-Za-z0-9.])([+-]\s*)?(?:(ca\$|a\$|rs\.?|npr|usd|inr|eur|gbp|jpy|cad|aud|[$€£¥₹]|रू)\s*)?(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?(?!x\b)\s*(k|m)?\s*(rs\.?|npr|usd|inr|eur|gbp|jpy|cad|aud|[$€£¥₹]|रू)?(?![A-Za-z0-9.])/gi;

  const candidates: AmountCandidate[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (overlapsConsumed(consumed, start, end)) continue;

    // Do not treat token attached to letters like "b12" or "2x"
    const intRaw = m[3].replace(/,/g, "");
    const decRaw = m[4] ? `.${m[4]}` : "";
    const mult = m[5]?.toLowerCase() === "k" ? 1_000 : m[5]?.toLowerCase() === "m" ? 1_000_000 : 1;
    const baseNum = Number(`${intRaw}${decRaw}`);
    if (!Number.isFinite(baseNum) || baseNum <= 0) continue;

    const major = baseNum * mult;
    const minor = toMinorUnits(major);
    if (minor <= 0) continue;

    const prefixCurr = normalizeCurrencyCode(m[2]);
    const suffixCurr = normalizeCurrencyCode(m[6]);
    const currency = prefixCurr || suffixCurr;

    const beforeText = text.slice(0, start).trimEnd();
    const afterText = text.slice(end).trimStart();
    const prevWordMatch = /([A-Za-z0-9_#-]+)$/.exec(beforeText);
    const nextWordMatch = /^([A-Za-z][A-Za-z0-9'-]*)/.exec(afterText);

    candidates.push({
      start,
      end,
      raw: m[0].trim(),
      major,
      minor,
      currency,
      hasCurrencyMarker: Boolean(prefixCurr || suffixCurr),
      hasMultiplier: mult > 1,
      hasDecimalOrComma: Boolean(m[4] || m[3].includes(",")),
      hasLeadingPlus: Boolean(m[1]?.includes("+")),
      precedingWord: prevWordMatch ? prevWordMatch[1].toLowerCase() : null,
      followingWord: nextWordMatch ? nextWordMatch[1].toLowerCase() : null,
    });
  }

  if (candidates.length === 0) {
    return {
      amount: {
        value: null,
        confidence: 0,
        source: "missing",
        reason: "No amount detected",
        alternatives: [],
      },
      currency: defaultCurrency,
    };
  }

  if (candidates.length === 1) {
    const only = candidates[0];
    markConsumed(consumed, only.start, only.end);
    return {
      amount: {
        value: only.minor,
        confidence: only.hasCurrencyMarker || only.hasMultiplier || only.hasDecimalOrComma ? 0.98 : 0.95,
        source: "explicit",
        matchedText: only.raw,
        alternatives: [],
      },
      currency: only.currency || defaultCurrency,
    };
  }

  // Multiple numeric candidates: apply quantity vs monetary amount heuristic
  const scored = candidates.map((c, idx) => {
    let score = 0;
    const isSmallCountBeforeWord =
      !c.hasCurrencyMarker &&
      !c.hasMultiplier &&
      !c.hasDecimalOrComma &&
      Number.isInteger(c.major) &&
      c.major >= 1 &&
      c.major <= 50 &&
      Boolean(c.followingWord) &&
      !ACCOUNT_ALIAS_GROUPS.cash.includes(c.followingWord!) &&
      !ACCOUNT_ALIAS_GROUPS.bank.includes(c.followingWord!);

    if (c.hasCurrencyMarker) score += 6;
    if (c.hasMultiplier) score += 4;
    if (c.hasDecimalOrComma) score += 3;
    if (c.major >= 50) score += 2;
    if (isSmallCountBeforeWord) score -= 4;
    // Slight preference for later amount when first token was small qty
    if (idx > 0 && isSmallCountBeforeWord === false && candidates[0].major <= 20) score += 1;
    return { c, score, isSmallCountBeforeWord };
  });

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  const second = scored[1];
  const clearQuantityWinner =
    best.score - second.score >= 3 && (second.isSmallCountBeforeWord || best.c.hasCurrencyMarker || best.c.hasMultiplier);

  if (clearQuantityWinner) {
    // Only consume the winning monetary span; leave the quantity token with merchant!
    markConsumed(consumed, best.c.start, best.c.end);
    return {
      amount: {
        value: best.c.minor,
        confidence: 0.82,
        source: "heuristic",
        reason: second.isSmallCountBeforeWord
          ? `Treated "${second.c.raw}" as quantity before "${second.c.followingWord}"`
          : `Selected ${best.c.raw} as primary amount`,
        matchedText: best.c.raw,
        alternatives: scored.slice(1).map((s) => s.c.minor),
      },
      currency: best.c.currency || defaultCurrency,
    };
  }

  // Truly ambiguous multiple numbers -> flag low confidence so UI warns & lets user pick
  markConsumed(consumed, best.c.start, best.c.end);
  const altMinors = Array.from(new Set(candidates.map((c) => c.minor))).filter((m) => m !== best.c.minor);
  const sumMinor = candidates.reduce((acc, c) => acc + c.minor, 0);
  if (sumMinor !== best.c.minor && !altMinors.includes(sumMinor)) {
    altMinors.push(sumMinor);
  }

  return {
    amount: {
      value: best.c.minor,
      confidence: 0.4,
      source: "heuristic",
      reason: `Multiple numbers found (${candidates.map((c) => c.raw).join(", ")})`,
      matchedText: best.c.raw,
      alternatives: altMinors,
    },
    currency: best.c.currency || defaultCurrency,
  };
}

function matchAccountField(
  text: string,
  consumed: Span[],
  accounts: QuickAddAccount[],
  learnedAccountId?: string | null
): FieldConfidence<{ id: string; name: string } | null> {
  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const pool = activeAccounts.length > 0 ? activeAccounts : accounts;
  if (pool.length === 0) {
    return {
      value: null,
      confidence: 0,
      source: "missing",
      reason: "No accounts available",
      alternatives: [],
    };
  }

  const words = buildWordMatches(text, consumed);
  const scores: Array<{
    account: QuickAddAccount;
    score: number;
    matchedSpans: Span[];
    reason: string;
  }> = [];

  for (const acc of pool) {
    const accNameLower = acc.name.toLowerCase();
    const accTypeLower = (acc.type || "").toLowerCase();
    const accInstLower = (acc.institution || "").toLowerCase();
    const accTokens = `${accNameLower} ${accTypeLower} ${accInstLower}`
      .split(/[\s\-_/()]+/)
      .filter((t) => t.length >= 2);

    let bestAccScore = 0;
    let bestSpans: Span[] = [];
    let bestReason = "";

    // Multi-word exact account name check inside unconsumed text
    const nameIdx = text.toLowerCase().indexOf(accNameLower);
    if (accNameLower.length >= 3 && nameIdx >= 0 && !overlapsConsumed(consumed, nameIdx, nameIdx + accNameLower.length)) {
      bestAccScore = 1.0;
      bestSpans = [{ start: nameIdx, end: nameIdx + accNameLower.length }];
      bestReason = `Matched account "${acc.name}"`;
    }

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (CONNECTOR_STOPWORDS.has(w.lower) && w.lower !== "on") continue;
      if (w.lower.length < 2) continue;

      let score = 0;
      // Direct token match against account name words
      const nameWords = accNameLower.split(/[\s\-_/()]+/).filter(Boolean);
      if (nameWords.includes(w.lower)) {
        score = 0.94;
      } else if (nameWords.some((nw) => nw.startsWith(w.lower) && w.lower.length >= 3)) {
        score = 0.86;
      } else if (nameWords.some((nw) => w.lower.length >= 4 && nw.length >= 4 && levenshtein(w.lower, nw) <= 1)) {
        score = 0.82;
      } else if (accInstLower && accInstLower.split(/\s+/).includes(w.lower)) {
        score = 0.88;
      } else {
        // Alias match ("cash", "bank", "esewa", "card")
        for (const [canonical, aliases] of Object.entries(ACCOUNT_ALIAS_GROUPS)) {
          if (!aliases.includes(w.lower)) continue;
          const matchesTarget =
            accTokens.includes(canonical) ||
            aliases.some((al) => accTokens.includes(al)) ||
            (canonical === "bank" && (accTypeLower.includes("bank") || accTypeLower.includes("check") || accTypeLower.includes("saving"))) ||
            (canonical === "cash" && (accTypeLower.includes("cash") || accNameLower.includes("cash"))) ||
            (canonical === "card" && accTypeLower.includes("credit"));
          if (matchesTarget) {
            score = Math.max(score, 0.84);
          }
        }
      }

      if (score > 0 && i > 0 && ACCOUNT_FILLER_PREPOSITIONS.has(words[i - 1].lower)) {
        score = Math.min(0.99, score + 0.04);
      }

      if (score > bestAccScore) {
        bestAccScore = score;
        bestSpans = [{ start: w.start, end: w.end }];
        // Also strip trailing "account" or leading "via"/"from" connector when matched
        if (i > 0 && ACCOUNT_FILLER_PREPOSITIONS.has(words[i - 1].lower)) {
          bestSpans.push({ start: words[i - 1].start, end: words[i - 1].end });
        }
        bestReason = `Matched "${w.word}" → ${acc.name}`;
      }
    }

    if (bestAccScore > 0) {
      scores.push({ account: acc, score: bestAccScore, matchedSpans: bestSpans, reason: bestReason });
    }
  }

  scores.sort((a, b) => b.score - a.score);

  if (scores.length > 0) {
    const top = scores[0];
    const second = scores[1];
    const isAmbiguous = Boolean(second && top.score - second.score < 0.08);

    for (const sp of top.matchedSpans) {
      markConsumed(consumed, sp.start, sp.end);
    }

    const altList = pool
      .filter((a) => a.id !== top.account.id)
      .sort((a, b) => {
        const sa = scores.find((s) => s.account.id === a.id)?.score ?? 0;
        const sb = scores.find((s) => s.account.id === b.id)?.score ?? 0;
        return sb - sa;
      })
      .map((a) => ({ id: a.id, name: a.name }));

    return {
      value: { id: top.account.id, name: top.account.name },
      confidence: isAmbiguous ? 0.45 : Math.min(0.98, top.score),
      source: isAmbiguous ? "fuzzy" : top.score >= 0.9 ? "explicit" : "alias",
      reason: isAmbiguous
        ? `Multiple accounts match (${scores.slice(0, 3).map((s) => s.account.name).join(", ")})`
        : top.reason,
      matchedText: top.matchedSpans[0] ? text.slice(top.matchedSpans[0].start, top.matchedSpans[0].end) : undefined,
      alternatives: altList,
    };
  }

  // Fallback to learned merchant -> account mapping
  if (learnedAccountId) {
    const learnedAcc = pool.find((a) => a.id === learnedAccountId);
    if (learnedAcc) {
      return {
        value: { id: learnedAcc.id, name: learnedAcc.name },
        confidence: 0.88,
        source: "learned",
        reason: "Remembered from past correction",
        alternatives: pool.filter((a) => a.id !== learnedAcc.id).map((a) => ({ id: a.id, name: a.name })),
      };
    }
  }

  // Fallback to primary account
  const primary = pool[0];
  return {
    value: { id: primary.id, name: primary.name },
    confidence: pool.length === 1 ? 0.92 : 0.72,
    source: "default",
    alternatives: pool.slice(1).map((a) => ({ id: a.id, name: a.name })),
  };
}

function matchCategoryField(
  merchantRemainder: string,
  fullLower: string,
  txType: "expense" | "income",
  categories: QuickAddCategory[],
  explicitTag: FieldConfidence<{ id: string | null; name: string } | null> | null,
  learnedMappings?: Record<string, LearnedMerchantMapping>
): FieldConfidence<{ id: string | null; name: string } | null> {
  // (a) Explicit #tag or @category always wins
  if (explicitTag) return explicitTag;

  const usable = categories.filter((c) => c.type === txType);
  const allNonTransfer = categories.filter((c) => c.type !== "transfer");
  const pool = usable.length > 0 ? usable : allNonTransfer;

  // (b) Learned merchant -> category map
  const normMerchant = normalizeMerchantKey(merchantRemainder);
  if (normMerchant && learnedMappings) {
    const direct = learnedMappings[normMerchant];
    if (direct?.categoryId) {
      const cat = categories.find((c) => c.id === direct.categoryId);
      if (cat) {
        return {
          value: { id: cat.id, name: cat.name },
          confidence: 0.94,
          source: "learned",
          reason: `Remembered category for "${merchantRemainder}"`,
          alternatives: pool.filter((c) => c.id !== cat.id).slice(0, 5).map((c) => ({ id: c.id, name: c.name })),
        };
      }
    }
    // Partial prefix/word lookup against learned mappings (e.g. "2 coffee" -> "coffee")
    for (const [key, mapVal] of Object.entries(learnedMappings)) {
      if (key.length >= 3 && normMerchant.includes(key) && mapVal.categoryId) {
        const cat = categories.find((c) => c.id === mapVal.categoryId);
        if (cat) {
          return {
            value: { id: cat.id, name: cat.name },
            confidence: 0.88,
            source: "learned",
            reason: `Matched learned merchant "${key}"`,
            alternatives: pool.filter((c) => c.id !== cat.id).slice(0, 5).map((c) => ({ id: c.id, name: c.name })),
          };
        }
      }
    }
  }

  // (c) Keyword dictionary + direct category name match (prioritize rules matching txType)
  const haystack = `${normMerchant} ${fullLower}`;
  const orderedRules = [
    ...CATEGORY_KEYWORD_RULES.filter((r) => r.typeHint === txType),
    ...CATEGORY_KEYWORD_RULES.filter((r) => r.typeHint !== txType),
  ];
  for (const rule of orderedRules) {
    if (rule.typeHint && rule.typeHint !== txType && normMerchant.length > 0) {
      if (txType === "expense" && rule.typeHint === "income") continue;
      if (txType === "income" && rule.typeHint === "expense") continue;
    }
    const hit = rule.keywords.find((kw) => new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(haystack));
    if (hit) {
      for (const candidateName of rule.categoryNames) {
        const cat = pool.find((c) => c.name.toLowerCase() === candidateName.toLowerCase()) ||
          allNonTransfer.find((c) => c.name.toLowerCase() === candidateName.toLowerCase());
        if (cat) {
          return {
            value: { id: cat.id, name: cat.name },
            confidence: 0.86,
            source: "keyword",
            reason: `Matched keyword "${hit}"`,
            alternatives: pool.filter((c) => c.id !== cat.id).slice(0, 5).map((c) => ({ id: c.id, name: c.name })),
          };
        }
      }
    }
  }

  // Direct overlap against custom user category names (e.g., user created "Pets")
  if (normMerchant) {
    const directCat = pool.find((c) => {
      const catWords = c.name.toLowerCase().split(/[\s&/]+/).filter((w) => w.length >= 3);
      return catWords.some((cw) => normMerchant.includes(cw));
    });
    if (directCat) {
      return {
        value: { id: directCat.id, name: directCat.name },
        confidence: 0.84,
        source: "keyword",
        alternatives: pool.filter((c) => c.id !== directCat.id).slice(0, 5).map((c) => ({ id: c.id, name: c.name })),
      };
    }
  }

  // (d) Fallback "Uncategorized"
  const uncat = categories.find((c) => c.name.toLowerCase() === "uncategorized");
  return {
    value: uncat ? { id: uncat.id, name: uncat.name } : { id: null, name: "Uncategorized" },
    confidence: 0.35,
    source: "fallback",
    reason: "No confident category match — tap to choose",
    alternatives: pool.slice(0, 6).map((c) => ({ id: c.id, name: c.name })),
  };
}

function extractRemainderMerchant(text: string, consumed: Span[]): FieldConfidence<string> {
  const words = buildWordMatches(text, consumed).map((w) => w.word);

  // Strip leading/trailing filler stopwords ("on", "at", "via", "for", "paid")
  while (words.length > 0 && CONNECTOR_STOPWORDS.has(words[0].toLowerCase())) {
    words.shift();
  }
  while (words.length > 0 && CONNECTOR_STOPWORDS.has(words[words.length - 1].toLowerCase())) {
    words.pop();
  }

  // Strip stray currency words that weren't attached to an amount ("rs", "npr")
  const filtered = words.filter((w) => !CURRENCY_ALIASES.some((a) => a.re.test(w)) && !INCOME_KEYWORDS.has(w.toLowerCase()) || words.length === 1);
  const rawDesc = (filtered.length > 0 ? filtered : words).join(" ").trim();
  const formatted = titleCaseMerchant(rawDesc);

  if (!formatted) {
    return {
      value: "",
      confidence: 0.35,
      source: "missing",
      reason: "No description detected",
      alternatives: [],
    };
  }

  return {
    value: formatted,
    confidence: 0.9,
    source: "explicit",
    alternatives: [],
  };
}

function detectTransactionType(text: string): FieldConfidence<"expense" | "income"> {
  const trimmed = text.trim();
  if (/^\+/.test(trimmed) || /\+\s*(?:rs\.?|npr|usd|\$|€|£|₹)?\s*\d/i.test(trimmed)) {
    return {
      value: "income",
      confidence: 0.95,
      source: "explicit",
      reason: 'Detected "+" income indicator',
      alternatives: ["expense"],
    };
  }

  const lowerWords = trimmed.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const incomeHit = lowerWords.find((w) => INCOME_KEYWORDS.has(w));
  if (incomeHit) {
    return {
      value: "income",
      confidence: 0.9,
      source: "keyword",
      reason: `Detected income keyword "${incomeHit}"`,
      alternatives: ["expense"],
    };
  }

  return {
    value: "expense",
    confidence: 0.92,
    source: "default",
    alternatives: ["income"],
  };
}

/**
 * Parses a single natural-language line like "Coffee 350 cash" or "yesterday 1.5k internet bank"
 * into typed transaction fields, per-field confidence scores, and alternatives.
 */
export function parseQuickAdd(input: string, ctx: QuickAddParseContext): ParsedQuickAdd {
  const raw = input;
  const trimmed = input.trim();
  const defaultCurrency = ctx.defaultCurrency || "USD";
  const refDate = ctx.referenceDate || new Date();
  const consumed: Span[] = [];

  if (!trimmed) {
    return {
      raw,
      type: { value: "expense", confidence: 0.9, source: "default", alternatives: ["income"] },
      merchant: { value: "", confidence: 0, source: "missing", alternatives: [] },
      amount: { value: null, confidence: 0, source: "missing", alternatives: [] },
      currency: defaultCurrency,
      category: { value: { id: null, name: "Uncategorized" }, confidence: 0, source: "fallback", alternatives: [] },
      account: { value: null, confidence: 0, source: "missing", alternatives: [] },
      date: { value: toYmd(refDate), confidence: 1, source: "default", alternatives: [] },
      overallConfidence: 0,
      needsReview: true,
      warnings: ["Enter a transaction like \"Coffee 350 cash\""],
    };
  }

  const type = detectTransactionType(trimmed);
  const explicitTag = extractTags(trimmed, consumed, ctx.categories, type.value);

  // Align type with explicit tag type if unambiguous (e.g. #salary -> income)
  if (explicitTag?.value?.id) {
    const tagCat = ctx.categories.find((c) => c.id === explicitTag.value!.id);
    if (tagCat && (tagCat.type === "income" || tagCat.type === "expense") && type.source === "default") {
      type.value = tagCat.type;
    }
  }

  const date = extractDateField(trimmed, consumed, refDate);
  const { amount, currency } = extractAmountAndCurrency(trimmed, consumed, defaultCurrency);

  // Peek tentative remainder before account matching so learned merchant->account can work
  const preAccountWords = buildWordMatches(trimmed, consumed)
    .map((w) => w.word)
    .filter((w) => !CONNECTOR_STOPWORDS.has(w.toLowerCase()));
  const tentativeMerchantKey = normalizeMerchantKey(preAccountWords.join(" "));
  const learnedForTentative = tentativeMerchantKey ? ctx.learnedMappings?.[tentativeMerchantKey] : undefined;

  const account = matchAccountField(trimmed, consumed, ctx.accounts, learnedForTentative?.accountId);
  const merchant = extractRemainderMerchant(trimmed, consumed);
  const category = matchCategoryField(
    merchant.value,
    trimmed.toLowerCase(),
    type.value,
    ctx.categories,
    explicitTag,
    ctx.learnedMappings
  );

  // If account wasn't matched from text, check learned mapping using final cleaned merchant
  if (account.source === "default" && merchant.value && ctx.learnedMappings) {
    const learnedFinal = ctx.learnedMappings[normalizeMerchantKey(merchant.value)];
    if (learnedFinal?.accountId) {
      const matched = ctx.accounts.find((a) => a.id === learnedFinal.accountId && !a.isArchived);
      if (matched) {
        account.value = { id: matched.id, name: matched.name };
        account.confidence = 0.88;
        account.source = "learned";
        account.reason = `Remembered account for "${merchant.value}"`;
      }
    }
  }

  const warnings: string[] = [];
  if (amount.value === null || amount.confidence < 0.7) {
    warnings.push(amount.reason || "Confirm transaction amount");
  }
  if (account.value === null || account.confidence < 0.6) {
    warnings.push(account.reason || "Confirm account");
  }
  if (category.confidence < 0.6) {
    warnings.push(category.reason || "Confirm category");
  }
  if (date.confidence < 0.75 && date.reason) {
    warnings.push(date.reason);
  }
  if (!merchant.value) {
    warnings.push("Add merchant or description");
  }

  const overallConfidence = Number(
    Math.min(
      amount.confidence,
      Math.max(account.confidence, 0.5),
      Math.max(category.confidence, 0.5),
      Math.max(merchant.confidence, 0.5),
      date.confidence
    ).toFixed(2)
  );

  const needsReview =
    amount.value === null ||
    amount.confidence < 0.65 ||
    account.value === null ||
    account.confidence < 0.6 ||
    category.confidence < 0.6 ||
    !merchant.value;

  return {
    raw,
    type,
    merchant,
    amount,
    currency,
    category,
    account,
    date,
    overallConfidence,
    needsReview,
    warnings,
  };
}

/**
 * Parses multi-line pasted text into one ParsedQuickAdd item per non-empty line.
 */
export function parseQuickAddBatch(text: string, ctx: QuickAddParseContext): ParsedQuickAdd[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => parseQuickAdd(line, ctx));
}
