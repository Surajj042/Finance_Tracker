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

  const scopedAggregates = selectedAccountFilter === 'all' ? aggregates : null;

  const cycleSignature = `${effectiveBudgetCycle.cycleStartDay}:${effectiveBudgetCycle.shiftWeekendToFriday}`;
  const defaultPeriod = useMemo<PeriodFilter>(() => {
    const defaultRange =
      (profile?.preferences as Record<string, any>)?.defaultDateRange ??
      prefs?.preferences?.defaultDateRange ??
      'this-month';
    const currentCycle = getCurrentCycle(effectiveBudgetCycle);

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
  }, [profile?.preferences, prefs?.preferences?.defaultDateRange, effectiveBudgetCycle]);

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

  const categoryScopedAggregates = selectedCategoryId ? null : scopedAggregates;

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
