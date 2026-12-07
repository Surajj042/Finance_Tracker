"use client";

import { useMemo, useState } from "react";
import { usePreferences } from "@/components/providers/preferences-provider";
import { createCyclePeriod, type PeriodFilter } from "@/components/dashboard/DashboardDateFilter";
import {
  getCurrentCycle,
  isDateInCycle,
  normalizeBudgetCycleConfig,
  toLocalDateString,
} from "@/lib/budget-cycle";
import type { DashboardAggregates } from "@/types/finance";

interface DashboardDataArgs {
  accounts: any[];
  transactions: any[];
  profile: any;
  aggregates?: DashboardAggregates | null;
}

function buildScopedAggregates(
  aggregates: DashboardAggregates | null | undefined,
  filteredAccountIds: Set<string>,
  allAccountsSelected: boolean,
  categoryId: string | null,
  accounts: any[]
): DashboardAggregates | null {
  if (!aggregates) return null;
  if (allAccountsSelected && !categoryId) return aggregates;
  if (!aggregates.dailyBreakdowns || !aggregates.monthlyBreakdowns) return null;

  const matches = (b: { accountId: string | null; categoryId: string | null }) =>
    (allAccountsSelected || (b.accountId !== null && filteredAccountIds.has(b.accountId))) &&
    (!categoryId || b.categoryId === categoryId);

  const investAccountIds = new Set(
    (accounts || [])
      .filter((a: any) => ["investment", "savings"].includes(String(a.type || "").toLowerCase()))
      .map((a: any) => String(a.id))
  );

  const monthlyMap = new Map<string, { year: number; month: number; incomeCents: number; expenseCents: number }>();
  const investMap = new Map<string, { year: number; month: number; incomeCents: number; expenseCents: number }>();
  const monthlyBreakdowns = [];
  for (const b of aggregates.monthlyBreakdowns) {
    if (!matches(b)) continue;
    monthlyBreakdowns.push(b);
    const key = `${b.year}:${b.month}`;
    const cur = monthlyMap.get(key) ?? { year: b.year, month: b.month, incomeCents: 0, expenseCents: 0 };
    cur.incomeCents += b.incomeCents;
    cur.expenseCents += b.expenseCents;
    monthlyMap.set(key, cur);
    if (b.accountId && investAccountIds.has(b.accountId)) {
      const ic = investMap.get(key) ?? { year: b.year, month: b.month, incomeCents: 0, expenseCents: 0 };
      ic.incomeCents += b.incomeCents;
      ic.expenseCents += b.expenseCents;
      investMap.set(key, ic);
    }
  }

  const dailyMap = new Map<string, { date: string; incomeCents: number; expenseCents: number }>();
  const dailyBreakdowns = [];
  for (const b of aggregates.dailyBreakdowns) {
    if (!matches(b)) continue;
    dailyBreakdowns.push(b);
    const cur = dailyMap.get(b.date) ?? { date: b.date, incomeCents: 0, expenseCents: 0 };
    cur.incomeCents += b.incomeCents;
    cur.expenseCents += b.expenseCents;
    dailyMap.set(b.date, cur);
  }

  let earliestTransactionDate: string | null = aggregates.earliestTransactionDate ?? null;
  if (!allAccountsSelected) {
    const candidates = Array.from(filteredAccountIds)
      .map((id) => aggregates.accountEarliestDates?.[id])
      .filter((d): d is string => Boolean(d))
      .sort();
    if (candidates.length > 0) {
      earliestTransactionDate = candidates[0];
    } else if (aggregates.accountEarliestDates) {
      earliestTransactionDate = null;
    } else if (monthlyMap.size > 0) {
      const sorted = Array.from(monthlyMap.values()).sort((a, b) => a.year - b.year || a.month - b.month);
      earliestTransactionDate = new Date(Date.UTC(sorted[0].year, sorted[0].month, 1)).toISOString();
    } else {
      earliestTransactionDate = null;
    }
  }

  return {
    monthlyFlows: Array.from(monthlyMap.values()).sort((a, b) => a.year - b.year || a.month - b.month),
    investmentFlows: Array.from(investMap.values()).sort((a, b) => a.year - b.year || a.month - b.month),
    dailyFlows: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    monthlyBreakdowns,
    dailyBreakdowns,
    accountEarliestDates: aggregates.accountEarliestDates,
    dailyWindowStart: aggregates.dailyWindowStart,
    earliestTransactionDate,
  };
}

export function useDashboardData({ accounts, transactions, profile, aggregates }: DashboardDataArgs) {
  const prefs = usePreferences();
  const effectiveBudgetCycle = useMemo(
    () =>
      normalizeBudgetCycleConfig(
        (profile?.preferences as Record<string, any>)?.budgetCycle ?? prefs?.budgetCycle
      ),
    [profile?.preferences, prefs?.budgetCycle]
  );
  const isCustomCycle =
    effectiveBudgetCycle.cycleStartDay !== 1 || effectiveBudgetCycle.shiftWeekendToFriday;
  const userAccountFilter =
    (profile?.preferences as Record<string, any>)?.defaultAccountFilter ??
    prefs?.preferences?.defaultAccountFilter ??
    'all';
  const [manualAccountFilter, setManualAccountFilter] = useState<string | null>(null);
  const selectedAccountFilter = manualAccountFilter ?? userAccountFilter;
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);

  const selectedAccountId = selectedAccountFilter.startsWith("account:")
    ? selectedAccountFilter.slice("account:".length)
    : null;

  const toggleCategoryFilter = (categoryId: string) => {
    setSelectedCategoryId((prev) => (prev === categoryId ? null : categoryId));
  };

  const toggleAccountFilter = (accountId: string) => {
    const scope = `account:${accountId}`;
    setManualAccountFilter(selectedAccountFilter === scope ? "all" : scope);
  };

  const filteredAccounts = useMemo(() => {
    if (!accounts || accounts.length === 0) return [];
    if (selectedAccountFilter === 'checking') {
      return accounts.filter((a: any) => {
        const t = a.type?.toLowerCase() || '';
        return t.includes('bank') || t.includes('check') || t.includes('deposit') || t.includes('saving') || t === 'cash';
      });
    }
    if (selectedAccountFilter === 'credit') {
      return accounts.filter((a: any) => {
        const t = a.type?.toLowerCase() || '';
        return t.includes('credit') || t.includes('loan') || t.includes('liab');
      });
    }
    if (selectedAccountFilter.startsWith('account:')) {
      const targetId = selectedAccountFilter.slice('account:'.length);
      const matched = accounts.filter((a: any) => a.id === targetId);
      return matched.length > 0 ? matched : accounts;
    }
    return accounts;
  }, [accounts, selectedAccountFilter]);

  const filteredAccountIds = useMemo(
    () => new Set(filteredAccounts.map((a: any) => a.id)),
    [filteredAccounts]
  );

  const accountScopedTransactions = useMemo(() => {
    if (!transactions || transactions.length === 0) return [];
    if (selectedAccountFilter === 'all') return transactions;
    return transactions.filter((t: any) => filteredAccountIds.has(t.accountId));
  }, [transactions, selectedAccountFilter, filteredAccountIds]);

  const scopedAggregates = useMemo(
    () =>
      buildScopedAggregates(
        aggregates,
        filteredAccountIds,
        selectedAccountFilter === "all",
        null,
        accounts
      ),
    [aggregates, filteredAccountIds, selectedAccountFilter, accounts]
  );

  const cycleSignature = `${effectiveBudgetCycle.cycleStartDay}:${effectiveBudgetCycle.shiftWeekendToFriday}:${profile?.timezone || "UTC"}`;
  const defaultPeriod = useMemo<PeriodFilter>(() => {
    const defaultRange =
      (profile?.preferences as Record<string, any>)?.defaultDateRange ??
      prefs?.preferences?.defaultDateRange ??
      'this-month';
    const currentCycle = getCurrentCycle(effectiveBudgetCycle, new Date(), profile?.timezone || undefined);

    if (defaultRange === 'last-30-days') {
      return {
        type: 'last30days',
        year: currentCycle.anchorYear,
        month: currentCycle.anchorMonth,
        label: 'Last 30 Days'
      };
    }
    if (defaultRange === 'this-year') {
      const now = new Date();
      return {
        type: 'ytd',
        year: now.getFullYear(),
        month: now.getMonth(),
        label: `YTD ${now.getFullYear()}`
      };
    }

    return createCyclePeriod(currentCycle, "cycle", effectiveBudgetCycle);
  }, [profile?.preferences, profile?.timezone, prefs?.preferences?.defaultDateRange, effectiveBudgetCycle]);

  const [manualSelection, setManualSelection] = useState<{
    signature: string;
    period: PeriodFilter;
  } | null>(null);

  const selectedPeriod =
    manualSelection && manualSelection.signature === cycleSignature
      ? manualSelection.period
      : defaultPeriod;

  const setSelectedPeriod = (period: PeriodFilter) => {
    setManualSelection({ signature: cycleSignature, period });
  };

  const filteredTransactions = useMemo(() => {
    if (!accountScopedTransactions || accountScopedTransactions.length === 0) return [];
    if (selectedPeriod.type === "all") return accountScopedTransactions;
    if (selectedPeriod.type === "cycle" || selectedPeriod.type === "month") {
      if (selectedPeriod.start && selectedPeriod.end) {
        const range = { start: selectedPeriod.start, end: selectedPeriod.end };
        return accountScopedTransactions.filter((t: any) => isDateInCycle(t.date, range));
      }
      return accountScopedTransactions.filter((t: any) => {
        const d = new Date(t.date);
        return d.getFullYear() === selectedPeriod.year && d.getMonth() === selectedPeriod.month;
      });
    }
    if (selectedPeriod.type === "last30days") {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const cutoff = toLocalDateString(thirtyDaysAgo);
      return accountScopedTransactions.filter((t: any) => {
        try {
          return toLocalDateString(t.date) >= cutoff;
        } catch {
          return false;
        }
      });
    }
    if (selectedPeriod.type === "ytd") {
      const ytdPrefix = `${selectedPeriod.year}-`;
      return accountScopedTransactions.filter((t: any) => {
        try {
          return toLocalDateString(t.date).startsWith(ytdPrefix);
        } catch {
          return false;
        }
      });
    }
    return accountScopedTransactions;
  }, [accountScopedTransactions, selectedPeriod]);

  const categoryScopedTransactions = useMemo(() => {
    if (!selectedCategoryId) return accountScopedTransactions;
    return accountScopedTransactions.filter(
      (t: any) => (t.categoryId || t.category_id || t.category?.id) === selectedCategoryId
    );
  }, [accountScopedTransactions, selectedCategoryId]);

  const categoryFilteredTransactions = useMemo(() => {
    if (!selectedCategoryId) return filteredTransactions;
    return filteredTransactions.filter(
      (t: any) => (t.categoryId || t.category_id || t.category?.id) === selectedCategoryId
    );
  }, [filteredTransactions, selectedCategoryId]);

  const categoryScopedAggregates = useMemo(
    () =>
      buildScopedAggregates(
        aggregates,
        filteredAccountIds,
        selectedAccountFilter === "all",
        selectedCategoryId,
        accounts
      ),
    [aggregates, filteredAccountIds, selectedAccountFilter, selectedCategoryId, accounts]
  );

  return {
    effectiveBudgetCycle,
    isCustomCycle,
    selectedAccountFilter,
    setSelectedAccountFilter: setManualAccountFilter,
    selectedAccountId,
    toggleAccountFilter,
    selectedCategoryId,
    setSelectedCategoryId,
    toggleCategoryFilter,
    filteredAccounts,
    accountScopedTransactions,
    scopedAggregates,
    selectedPeriod,
    setSelectedPeriod,
    filteredTransactions,
    categoryScopedTransactions,
    categoryFilteredTransactions,
    categoryScopedAggregates,
  };
}
