/**
 * Pure utilities for One-Tap Presets:
 * - cooldown guard (1.5s double-tap lock)
 * - pinned limit constant (5)
 * - category color palette + icon lookup
 * - recurring pattern suggestion heuristic (>= 4x in 30 days)
 */

export const MAX_PINNED_PRESETS = 5;
export const PRESET_COOLDOWN_MS = 1500;
export const PRESET_SUGGESTION_WINDOW_DAYS = 30;
export const PRESET_SUGGESTION_MIN_COUNT = 4;
export const DISMISSED_PRESET_SUGGESTIONS_STORAGE_KEY = "finspace_dismissed_preset_suggestions_v1";

/** Shared category palette from CategoriesListClient. */
export const PRESET_COLOR_PALETTE: ReadonlyArray<{ value: string; label: string }> = [
  { value: "#EF4444", label: "Red" },
  { value: "#F97316", label: "Orange" },
  { value: "#F59E0B", label: "Amber" },
  { value: "#10B981", label: "Emerald" },
  { value: "#06B6D4", label: "Cyan" },
  { value: "#3B82F6", label: "Blue" },
  { value: "#8B5CF6", label: "Purple" },
  { value: "#EC4899", label: "Pink" },
];

export const PRESET_EMOJI_OPTIONS: ReadonlyArray<string> = [
  "☕",
  "🚌",
  "🅿️",
  "🍜",
  "🛒",
  "⚡",
  "🎬",
  "💊",
  "🚕",
  "💼",
];

export interface PresetItem {
  id: string;
  userId?: string;
  label: string;
  amountMinor: number;
  currency: string;
  type: "expense" | "income";
  categoryId?: string | null;
  accountId: string;
  merchant?: string | null;
  notes?: string | null;
  tags: string[];
  icon?: string | null;
  color?: string | null;
  sortOrder: number;
  pinned: boolean;
  useCount: number;
  todayCount: number;
  lastUsedAt?: string | null;
  account?: { id: string; name: string; type: string } | null;
  category?: { id: string; name: string; type: string; icon?: string | null; color?: string | null } | null;
}

export interface PresetSuggestion {
  key: string;
  label: string;
  merchant: string;
  amountMinor: number;
  currency: string;
  type: "expense" | "income";
  categoryId?: string | null;
  categoryName?: string | null;
  accountId: string;
  accountName?: string | null;
  icon?: string | null;
  color?: string | null;
  occurrenceCount: number;
}

export function isPresetInCooldown(
  lastLoggedAtMs: number | undefined,
  nowMs: number = Date.now(),
  cooldownMs: number = PRESET_COOLDOWN_MS
): boolean {
  if (!lastLoggedAtMs) return false;
  return nowMs - lastLoggedAtMs < cooldownMs;
}

export function getPresetColor(
  preset: Pick<PresetItem, "color" | "category">
): string {
  if (preset.color) return preset.color;
  if (preset.category?.color) return preset.category.color;
  return "#5B8CFF";
}

export function isEmojiIcon(icon: string | null | undefined): boolean {
  if (!icon) return false;
  return !/^[A-Za-z][A-Za-z0-9]*$/.test(icon.trim());
}

export function buildPresetSuggestionKey(
  merchant: string,
  amountMinor: number,
  categoryId?: string | null
): string {
  return `${merchant.trim().toLowerCase()}|${Math.abs(Math.round(amountMinor))}|${categoryId || ""}`;
}

export interface SuggestionTxInput {
  merchant?: string | null;
  amount: number; // minor units OR major units when isMinorUnits=false
  type?: string;
  date: string | Date;
  categoryId?: string | null;
  categoryName?: string | null;
  categoryColor?: string | null;
  categoryIcon?: string | null;
  accountId: string;
  accountName?: string | null;
  transferGroupId?: string | null;
  isTransfer?: boolean;
}

export function detectPresetSuggestions(
  transactions: SuggestionTxInput[],
  presets: PresetItem[],
  dismissedKeys: Set<string> = new Set(),
  options: {
    defaultCurrency?: string;
    isMinorUnits?: boolean;
    referenceDate?: Date;
    windowDays?: number;
    minOccurrences?: number;
  } = {}
): PresetSuggestion[] {
  const {
    defaultCurrency = "USD",
    isMinorUnits = true,
    referenceDate = new Date(),
    windowDays = PRESET_SUGGESTION_WINDOW_DAYS,
    minOccurrences = PRESET_SUGGESTION_MIN_COUNT,
  } = options;

  const cutoffMs = referenceDate.getTime() - windowDays * 86_400_000;
  const existingKeys = new Set(
    presets.map((p) =>
      buildPresetSuggestionKey(p.merchant || p.label, p.amountMinor, p.categoryId)
    )
  );

  const groups = new Map<
    string,
    { tx: SuggestionTxInput; txType: "expense" | "income"; amtMinor: number; count: number; latestMs: number }
  >();

  for (const tx of transactions) {
    if (tx.isTransfer || (tx.type !== "income" && tx.type !== "expense") || tx.transferGroupId) continue;
    const merchant = (tx.merchant || "").trim();
    if (!merchant) continue;

    const dt = tx.date instanceof Date ? tx.date : new Date(tx.date);
    const ms = dt.getTime();
    if (!Number.isFinite(ms) || ms < cutoffMs) continue;

    const rawAmt = Math.abs(tx.amount || 0);
    const amtMinor = isMinorUnits ? Math.round(rawAmt) : Math.round(rawAmt * 100);
    if (amtMinor <= 0) continue;

    const txType: "expense" | "income" =
      tx.type === "income" || (!tx.type && tx.amount > 0) ? "income" : "expense";
    const key = buildPresetSuggestionKey(merchant, amtMinor, tx.categoryId);
    const bucketKey = `${key}|${txType}`;

    const cur = groups.get(bucketKey);
    if (!cur) {
      groups.set(bucketKey, { tx, txType, amtMinor, count: 1, latestMs: ms });
    } else {
      cur.count += 1;
      if (ms > cur.latestMs) {
        cur.tx = tx;
        cur.latestMs = ms;
      }
    }
  }

  const out: PresetSuggestion[] = [];
  for (const entry of groups.values()) {
    if (entry.count < minOccurrences) continue;
    const merchant = entry.tx.merchant!.trim();
    const key = buildPresetSuggestionKey(merchant, entry.amtMinor, entry.tx.categoryId);
    if (existingKeys.has(key) || dismissedKeys.has(key)) continue;

    out.push({
      key,
      label: merchant.slice(0, 60),
      merchant,
      amountMinor: entry.amtMinor,
      currency: defaultCurrency,
      type: entry.txType,
      categoryId: entry.tx.categoryId || null,
      categoryName: entry.tx.categoryName || null,
      accountId: entry.tx.accountId,
      accountName: entry.tx.accountName || null,
      icon: entry.tx.categoryIcon || null,
      color: entry.tx.categoryColor || null,
      occurrenceCount: entry.count,
    });
  }

  out.sort((a, b) => b.occurrenceCount - a.occurrenceCount);
  return out.slice(0, 5);
}

export function reorderPresetList(
  presets: PresetItem[],
  fromIndex: number,
  toIndex: number
): PresetItem[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= presets.length ||
    toIndex >= presets.length ||
    fromIndex === toIndex
  ) {
    return presets;
  }
  const copy = [...presets];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy.map((item, idx) => ({ ...item, sortOrder: idx }));
}
