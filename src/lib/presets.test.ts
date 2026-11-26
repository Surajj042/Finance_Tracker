import { describe, it, expect } from "vitest";
import {
  PRESET_COOLDOWN_MS,
  detectPresetSuggestions,
  isEmojiIcon,
  isPresetInCooldown,
  reorderPresetList,
  type PresetItem,
} from "./presets";

describe("One-Tap Presets pure logic", () => {
  it("enforces 1.5s double-tap cooldown accurately", () => {
    const t0 = 1_700_000_000_000;
    expect(isPresetInCooldown(undefined, t0)).toBe(false);
    expect(isPresetInCooldown(t0, t0 + 100)).toBe(true);
    expect(isPresetInCooldown(t0, t0 + PRESET_COOLDOWN_MS - 1)).toBe(true);
    expect(isPresetInCooldown(t0, t0 + PRESET_COOLDOWN_MS)).toBe(false);
  });

  it("detects >=4 matching transactions within 30 days and skips dismissed/existing/transfers", () => {
    const ref = new Date("2026-05-15T12:00:00Z");
    const day = (offset: number) => new Date(ref.getTime() - offset * 86_400_000).toISOString();

    const txs = [
      ...[0, 2, 5, 10].map((d) => ({
        merchant: "Coffee",
        amount: -12000,
        type: "expense",
        date: day(d),
        categoryId: "cat-coffee",
        categoryName: "Dining & Drinks",
        accountId: "acc-cash",
        accountName: "Cash",
      })),
      ...[1, 3, 4].map((d) => ({
        merchant: "Parking",
        amount: -5000,
        type: "expense",
        date: day(d),
        categoryId: "cat-car",
        accountId: "acc-cash",
      })),
      ...[0, 1, 2, 3].map((d) => ({
        merchant: "Transfer",
        amount: -20000,
        type: "transfer",
        isTransfer: true,
        date: day(d),
        accountId: "acc-cash",
      })),
    ];

    const out = detectPresetSuggestions(txs, [], new Set(), {
      defaultCurrency: "NPR",
      isMinorUnits: true,
      referenceDate: ref,
    });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      label: "Coffee",
      amountMinor: 12000,
      currency: "NPR",
      occurrenceCount: 4,
    });

    const afterDismiss = detectPresetSuggestions(txs, [], new Set([out[0].key]), {
      defaultCurrency: "NPR",
      isMinorUnits: true,
      referenceDate: ref,
    });
    expect(afterDismiss).toHaveLength(0);
  });

  it("reorders preset list cleanly with sortOrder re-indexed", () => {
    const items: PresetItem[] = [
      { id: "p1", label: "A", amountMinor: 100, currency: "USD", type: "expense", accountId: "a", tags: [], sortOrder: 0, pinned: true, useCount: 0, todayCount: 0 },
      { id: "p2", label: "B", amountMinor: 200, currency: "USD", type: "expense", accountId: "a", tags: [], sortOrder: 1, pinned: true, useCount: 0, todayCount: 0 },
      { id: "p3", label: "C", amountMinor: 300, currency: "USD", type: "expense", accountId: "a", tags: [], sortOrder: 2, pinned: false, useCount: 0, todayCount: 0 },
    ];
    const reordered = reorderPresetList(items, 2, 0);
    expect(reordered.map((i) => i.id)).toEqual(["p3", "p1", "p2"]);
    expect(reordered.map((i) => i.sortOrder)).toEqual([0, 1, 2]);
  });

  it("distinguishes emojis from Lucide icon names", () => {
    expect(isEmojiIcon("☕")).toBe(true);
    expect(isEmojiIcon("Coffee")).toBe(false);
    expect(isEmojiIcon("ShoppingBag")).toBe(false);
  });
});
