/**
 * Offline-first learning store for Natural Language Quick-Add.
 * Persists user corrections (merchant -> categoryId / accountId) in localStorage
 * and seeds default merchant history from loaded transactions.
 */

import type { LearnedMerchantMapping } from "./parser";

export const QUICK_ADD_STORAGE_KEY = "finspace_quickadd_mappings_v1";

export function normalizeMerchantKey(merchant: string | null | undefined): string {
  return (merchant || "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function loadLearnedMappings(): Record<string, LearnedMerchantMapping> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(QUICK_ADD_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLearnedCorrection(
  merchant: string,
  correction: { categoryId?: string | null; accountId?: string | null }
): Record<string, LearnedMerchantMapping> {
  const key = normalizeMerchantKey(merchant);
  const current = loadLearnedMappings();
  if (!key) return current;

  const existing = current[key] || {};
  const updated: LearnedMerchantMapping = {
    ...existing,
    ...(correction.categoryId !== undefined ? { categoryId: correction.categoryId } : {}),
    ...(correction.accountId !== undefined ? { accountId: correction.accountId } : {}),
    updatedAt: Date.now(),
  };

  const next = { ...current, [key]: updated };
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(QUICK_ADD_STORAGE_KEY, JSON.stringify(next));
    } catch {}
  }
  return next;
}

/**
 * Builds dominant merchant -> (categoryId, accountId) defaults from past transactions,
 * overlaid by explicit user corrections from localStorage (explicit corrections win).
 */
export function buildMergedLearnedMappings(
  transactions: Array<{
    merchant?: string | null;
    categoryId?: string | null;
    category_id?: string | null;
    accountId?: string | null;
    account_id?: string | null;
    type?: string;
    transferGroupId?: string | null;
  }> = [],
  storedOverrides: Record<string, LearnedMerchantMapping> = loadLearnedMappings()
): Record<string, LearnedMerchantMapping> {
  const catCounts = new Map<string, Map<string, number>>();
  const accCounts = new Map<string, Map<string, number>>();

  for (const tx of transactions) {
    if ((tx.type !== "income" && tx.type !== "expense") || tx.transferGroupId) continue;
    const key = normalizeMerchantKey(tx.merchant);
    if (!key) continue;

    const catId = tx.categoryId ?? tx.category_id;
    const accId = tx.accountId ?? tx.account_id;

    if (catId) {
      if (!catCounts.has(key)) catCounts.set(key, new Map());
      const m = catCounts.get(key)!;
      m.set(catId, (m.get(catId) || 0) + 1);
    }
    if (accId) {
      if (!accCounts.has(key)) accCounts.set(key, new Map());
      const m = accCounts.get(key)!;
      m.set(accId, (m.get(accId) || 0) + 1);
    }
  }

  const merged: Record<string, LearnedMerchantMapping> = {};
  const allKeys = new Set([...catCounts.keys(), ...accCounts.keys(), ...Object.keys(storedOverrides)]);

  for (const key of allKeys) {
    let dominantCat: string | null | undefined;
    let maxCat = 0;
    catCounts.get(key)?.forEach((count, id) => {
      if (count > maxCat) {
        maxCat = count;
        dominantCat = id;
      }
    });

    let dominantAcc: string | null | undefined;
    let maxAcc = 0;
    accCounts.get(key)?.forEach((count, id) => {
      if (count > maxAcc) {
        maxAcc = count;
        dominantAcc = id;
      }
    });

    const override = storedOverrides[key];
    merged[key] = {
      categoryId: override?.categoryId !== undefined ? override.categoryId : dominantCat,
      accountId: override?.accountId !== undefined ? override.accountId : dominantAcc,
      updatedAt: override?.updatedAt,
    };
  }

  return merged;
}
