"use client";

import { useMemo } from "react";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { usePreferences } from "@/components/providers/preferences-provider";
import { isIouTransactionType } from "@/lib/ious";
import {
  DEFAULT_BUDGET_CYCLE,
  getCurrentCycle,
  getCycleFor,
  isDateInCycle,
  normalizeBudgetCycleConfig,
  parseUtcDate,
  shiftCycle,
  toLocalDateString,
  type BudgetCycle,
} from "@/lib/budget-cycle";
import type { DashboardAggregates } from "@/types/finance";

export function useKpiCalculations(
  accounts: any[],
  transactions: any[],
  allTransactions?: any[],
  selectedPeriod?: any,
  aggregates?: DashboardAggregates | null
) {
  const prefs = usePreferences();
  const budgetCycle = useMemo(
    () =>
      normalizeBudgetCycleConfig(
        selectedPeriod?.cycleConfig ?? prefs?.budgetCycle ?? DEFAULT_BUDGET_CYCLE
      ),
    [selectedPeriod?.cycleConfig, prefs?.budgetCycle]
  );
  const isCustomCycle =
    budgetCycle.cycleStartDay !== 1 ||
    budgetCycle.shiftWeekendToFriday ||
    (selectedPeriod?.type === "cycle" && Boolean(selectedPeriod?.start));

  // Use allTransactions if provided so historical cycles are accessible
  const fullTxList = allTransactions && allTransactions.length > 0 ? allTransactions : transactions;

  const periodType: "cycle" | "month" | "last30days" | "ytd" | "all" =
    selectedPeriod?.type ?? "cycle";

  // Resolve target & previous cycles cleanly (supports cycle/month/last30days/ytd/all bounds)
  const { currentCycle, prevCycle, currentMonth, currentYear, prevMonth, prevYear } = useMemo(() => {
    const tz = prefs?.timezone || undefined;
    let cur: BudgetCycle;
    let prev: BudgetCycle;

    if (periodType === "last30days") {
      const now = new Date();
      const thirtyDaysAgo = new Date(now);
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const start = toLocalDateString(thirtyDaysAgo, tz);
      const end = toLocalDateString(now, tz);
      const totalDays = Math.max(1, differenceInCalendarDays(parseISO(end), parseISO(start)) + 1);
      const prevEndDt = new Date(thirtyDaysAgo);
      prevEndDt.setDate(prevEndDt.getDate() - 1);
      const prevStartDt = new Date(prevEndDt);
      prevStartDt.setDate(prevStartDt.getDate() - (totalDays - 1));
      const pStart = toLocalDateString(prevStartDt, tz);
      const pEnd = toLocalDateString(prevEndDt, tz);
      cur = {
        start,
        end,
        label: "Last 30 Days",
        rangeLabel: `${start} - ${end}`,
        shortLabel: "30d",
        anchorYear: now.getFullYear(),
        anchorMonth: now.getMonth(),
        totalDays,
      };
      prev = {
        start: pStart,
        end: pEnd,
        label: "Prior 30 Days",
        rangeLabel: `${pStart} - ${pEnd}`,
        shortLabel: "Prev 30d",
        anchorYear: prevEndDt.getFullYear(),
        anchorMonth: prevEndDt.getMonth(),
        totalDays,
      };
    } else if (periodType === "ytd") {
      const targetYear =
        typeof selectedPeriod?.year === "number" ? selectedPeriod.year : new Date().getFullYear();
      const start = `${targetYear}-01-01`;
      const end = `${targetYear}-12-31`;
      const pStart = `${targetYear - 1}-01-01`;
      const pEnd = `${targetYear - 1}-12-31`;
      cur = {
        start,
        end,
        label: `YTD ${targetYear}`,
        rangeLabel: `Jan 1 - Dec 31, ${targetYear}`,
        shortLabel: `${targetYear}`,
        anchorYear: targetYear,
        anchorMonth: 0,
        totalDays: differenceInCalendarDays(parseISO(end), parseISO(start)) + 1,
      };
      prev = {
        start: pStart,
        end: pEnd,
        label: `YTD ${targetYear - 1}`,
        rangeLabel: `Jan 1 - Dec 31, ${targetYear - 1}`,
        shortLabel: `${targetYear - 1}`,
        anchorYear: targetYear - 1,
        anchorMonth: 0,
        totalDays: differenceInCalendarDays(parseISO(pEnd), parseISO(pStart)) + 1,
      };
    } else if (periodType === "all") {
      cur = {
        start: "1900-01-01",
        end: "2999-12-31",
        label: "All Time",
        rangeLabel: "All Time",
        shortLabel: "All",
        anchorYear: new Date().getFullYear(),
        anchorMonth: 0,
        totalDays: 365,
      };
      prev = { ...cur };
    } else if (
      selectedPeriod &&
      (selectedPeriod.type === "cycle" || selectedPeriod.type === "month") &&
      typeof selectedPeriod.month === "number" &&
      typeof selectedPeriod.year === "number"
    ) {
      if (selectedPeriod.start && selectedPeriod.end) {
        const exactDays = Math.max(
          1,
          differenceInCalendarDays(parseISO(selectedPeriod.end), parseISO(selectedPeriod.start)) + 1
        );
        cur = {
          start: selectedPeriod.start,
          end: selectedPeriod.end,
          label: selectedPeriod.label || "",
          rangeLabel: selectedPeriod.label || "",
          shortLabel: selectedPeriod.label || "",
          anchorYear: selectedPeriod.year,
          anchorMonth: selectedPeriod.month,
          totalDays: exactDays,
        };
      } else {
        const anchorRef = new Date(Date.UTC(selectedPeriod.year, selectedPeriod.month, 15));
        const anchorDateStr = anchorRef.toISOString().slice(0, 10);
        cur = getCycleFor(anchorDateStr, isCustomCycle ? budgetCycle : 1);
      }
      prev = shiftCycle(cur, -1, budgetCycle);
    } else {
      cur = getCurrentCycle(budgetCycle, new Date(), tz);
      prev = shiftCycle(cur, -1, budgetCycle);
    }

    return {
      currentCycle: cur,
      prevCycle: prev,
      currentMonth: cur.anchorMonth,
      currentYear: cur.anchorYear,
      prevMonth: prev.anchorMonth,
      prevYear: prev.anchorYear,
    };
  }, [selectedPeriod, periodType, budgetCycle, isCustomCycle, prefs?.timezone]);

  // 1. Total Balance Calculation
  const totalBalance = useMemo(() => {
    if (!accounts || accounts.length === 0) return 0;
    const totalCents = accounts
      .filter((a) => !a.isArchived)
      .reduce((acc, a) => {
        const t = a.type?.toLowerCase() || '';
        const isLiability = t.includes('credit') || t.includes('loan') || t.includes('liab');
        return acc + (isLiability ? -Math.abs(a.balance || 0) : (a.balance || 0));
      }, 0);
    return totalCents / 100;
  }, [accounts]);

  // Target cycle boundary for baseline check (start of target cycle in UTC)
  const startOfTargetMonth = useMemo(() => {
    return new Date(`${currentCycle.start}T00:00:00.000Z`);
  }, [currentCycle.start]);

  // Check if any non-archived account existed before the target cycle
  const hasPriorAccount = useMemo(() => {
    return (accounts || []).some((a) => {
      if (a.isArchived) return false;
      if (!a.createdAt) return false;
      const created = parseUtcDate(a.createdAt);
      return !isNaN(created.getTime()) && created < startOfTargetMonth;
    });
  }, [accounts, startOfTargetMonth]);

  // Check if any transaction exists prior to the target cycle
  const hasPriorTx = useMemo(() => {
    if (aggregates) {
      if (!aggregates.earliestTransactionDate) return false;
      const d = parseUtcDate(aggregates.earliestTransactionDate);
      return !isNaN(d.getTime()) && d < startOfTargetMonth;
    }
    return (fullTxList || []).some((t) => {
      if (!t.date) return false;
      const d = parseUtcDate(t.date);
      return !isNaN(d.getTime()) && d < startOfTargetMonth;
    });
  }, [fullTxList, startOfTargetMonth, aggregates]);

  // If all accounts were created this cycle and there are no prior transactions,
  // there is no true historical baseline for "vs last month/cycle". All-time has no prior period.
  const hasPriorData = periodType !== "all" && (hasPriorAccount || hasPriorTx);

  // 2. Aggregate Income & Expense for Target Cycle and Previous Cycle
  const {
    currExp,
    prevExp,
    currInc,
    prevInc,
  } = useMemo(() => {
    let ceCents = 0;
    let peCents = 0;
    let ciCents = 0;
    let piCents = 0;

    if (periodType === "all" && aggregates?.monthlyFlows?.length) {
      for (const f of aggregates.monthlyFlows) {
        ceCents += f.expenseCents;
        ciCents += f.incomeCents;
      }
      return {
        currExp: ceCents / 100,
        prevExp: 0,
        currInc: ciCents / 100,
        prevInc: 0,
      };
    }

    if (periodType === "ytd" && aggregates?.monthlyFlows?.length) {
      for (const f of aggregates.monthlyFlows) {
        if (f.year === currentYear) {
          ceCents += f.expenseCents;
          ciCents += f.incomeCents;
        } else if (f.year === prevYear) {
          peCents += f.expenseCents;
          piCents += f.incomeCents;
        }
      }
      return {
        currExp: ceCents / 100,
        prevExp: peCents / 100,
        currInc: ciCents / 100,
        prevInc: piCents / 100,
      };
    }

    if (
      (periodType === "cycle" || periodType === "month") &&
      !isCustomCycle &&
      aggregates?.monthlyFlows?.length
    ) {
      const current = aggregates.monthlyFlows.find((f) => f.year === currentYear && f.month === currentMonth);
      const previous = aggregates.monthlyFlows.find((f) => f.year === prevYear && f.month === prevMonth);
      return {
        currExp: (current?.expenseCents || 0) / 100,
        prevExp: (previous?.expenseCents || 0) / 100,
        currInc: (current?.incomeCents || 0) / 100,
        prevInc: (previous?.incomeCents || 0) / 100,
      };
    }

    if (aggregates?.dailyFlows?.length && periodType !== "all") {
      for (const f of aggregates.dailyFlows) {
        if (f.date >= currentCycle.start && f.date <= currentCycle.end) {
          ceCents += f.expenseCents;
          ciCents += f.incomeCents;
        } else if (f.date >= prevCycle.start && f.date <= prevCycle.end) {
          peCents += f.expenseCents;
          piCents += f.incomeCents;
        }
      }
      return {
        currExp: ceCents / 100,
        prevExp: peCents / 100,
        currInc: ciCents / 100,
        prevInc: piCents / 100,
      };
    }

    if (fullTxList && fullTxList.length > 0) {
      for (const t of fullTxList) {
        if (!t.date || t.type === "transfer" || Boolean(t.transferGroupId) || isIouTransactionType(t.type)) continue;
        const amtCents = Math.abs(t.amount);

        if (periodType === "all" || isDateInCycle(t.date, currentCycle)) {
          if (t.type === "expense") ceCents += amtCents;
          if (t.type === "income") ciCents += amtCents;
        } else if (isDateInCycle(t.date, prevCycle)) {
          if (t.type === "expense") peCents += amtCents;
          if (t.type === "income") piCents += amtCents;
        }
      }
    }

    return { 
      currExp: ceCents / 100, 
      prevExp: peCents / 100, 
      currInc: ciCents / 100, 
      prevInc: piCents / 100 
    };
  }, [fullTxList, currentCycle, prevCycle, currentMonth, currentYear, prevMonth, prevYear, aggregates, isCustomCycle, periodType]);

  // 3. Balance Trend (vs start of month / end of last month)
  const { balanceTrend, isBalanceUp, hasPriorBalanceData } = useMemo(() => {
    if (!hasPriorData) {
      return { balanceTrend: "—", isBalanceUp: true, hasPriorBalanceData: false };
    }

    // Net cash flow this month = income - expenses
    const netCurrentMonth = currInc - currExp;
    const prevMonthEndBalance = totalBalance - netCurrentMonth;

    let pct = 0;
    if (prevMonthEndBalance > 0) {
      pct = ((totalBalance - prevMonthEndBalance) / prevMonthEndBalance) * 100;
    } else if (prevMonthEndBalance === 0 && totalBalance > 0) {
      pct = 100;
    } else if (totalBalance === prevMonthEndBalance) {
      pct = 0;
    } else {
      pct = totalBalance >= prevMonthEndBalance ? 100 : -100;
    }

    const isUp = pct >= 0;
    const formatted = `${isUp ? "+" : "-"}${Math.abs(pct).toFixed(1)}%`;
    return { balanceTrend: formatted, isBalanceUp: isUp, hasPriorBalanceData: true };
  }, [hasPriorData, totalBalance, currInc, currExp]);

  // 4. Monthly Spending Trend
  const { currentExpense, expenseTrend, isExpenseDown, hasPriorExpenseData } = useMemo(() => {
    if (!hasPriorData) {
      return { currentExpense: currExp, expenseTrend: "—", isExpenseDown: true, hasPriorExpenseData: false };
    }

    let pct = 0;
    if (prevExp > 0) {
      pct = ((currExp - prevExp) / prevExp) * 100;
    } else if (prevExp === 0 && currExp > 0) {
      pct = 100;
    } else {
      pct = 0;
    }

    // Lower expense than last month is a positive (down) trend
    const isDown = pct <= 0;
    const formatted = `${pct <= 0 ? "-" : "+"}${Math.abs(pct).toFixed(1)}%`;
    return { currentExpense: currExp, expenseTrend: formatted, isExpenseDown: isDown, hasPriorExpenseData: true };
  }, [hasPriorData, currExp, prevExp]);

  // 4b. Monthly Income Trend
  const { currentIncome, incomeTrend, isIncomeUp, hasPriorIncomeData } = useMemo(() => {
    if (!hasPriorData) {
      return {
        currentIncome: currInc,
        incomeTrend: "—",
        isIncomeUp: true,
        hasPriorIncomeData: false,
      };
    }

    let pct = 0;
    if (prevInc > 0) {
      pct = ((currInc - prevInc) / prevInc) * 100;
    } else if (prevInc === 0 && currInc > 0) {
      pct = 100;
    } else {
      pct = 0;
    }

    const isUp = pct >= 0;
    return {
      currentIncome: currInc,
      incomeTrend: `${isUp ? "+" : "-"}${Math.abs(pct).toFixed(1)}%`,
      isIncomeUp: isUp,
      hasPriorIncomeData: true,
    };
  }, [hasPriorData, currInc, prevInc]);

  // 5. Monthly Income & Investments Trend
  const { investmentValue, investmentLabel, investmentTrend, isInvestmentUp, hasPriorInvestmentData } = useMemo(() => {
    const investmentAccounts = accounts.filter(
      (a) => !a.isArchived && a.type?.toLowerCase().includes("invest")
    );

    if (investmentAccounts.length > 0) {
      const totalInvCents = investmentAccounts.reduce((acc, a) => acc + (a.balance || 0), 0);

      if (!hasPriorData) {
        return {
          investmentValue: totalInvCents / 100,
          investmentLabel: "Investments",
          investmentTrend: "—",
          isInvestmentUp: true,
          hasPriorInvestmentData: false,
        };
      }

      let netInvChangeCents = 0;
      const investIds = new Set(investmentAccounts.map((a) => String(a.id)));
      if (aggregates?.monthlyBreakdowns?.length && periodType !== "last30days" && (!isCustomCycle || periodType === "ytd" || periodType === "all")) {
        for (const b of aggregates.monthlyBreakdowns) {
          const inWindow =
            periodType === "all" ||
            (periodType === "ytd" ? b.year === currentYear : b.year === currentYear && b.month === currentMonth);
          if (inWindow && b.accountId && investIds.has(String(b.accountId))) {
            netInvChangeCents += (b.incomeCents || 0) - (b.expenseCents || 0);
          }
        }
      } else if (aggregates?.dailyBreakdowns?.length && periodType === "last30days") {
        for (const b of aggregates.dailyBreakdowns) {
          if (b.date >= currentCycle.start && b.date <= currentCycle.end && b.accountId && investIds.has(String(b.accountId))) {
            netInvChangeCents += (b.incomeCents || 0) - (b.expenseCents || 0);
          }
        }
      } else if (aggregates && !isCustomCycle && periodType !== "last30days") {
        for (const f of aggregates.investmentFlows) {
          const inWindow =
            periodType === "all" ||
            (periodType === "ytd" ? f.year === currentYear : f.year === currentYear && f.month === currentMonth);
          if (inWindow) netInvChangeCents += (f.incomeCents || 0) - (f.expenseCents || 0);
        }
      } else if (fullTxList) {
        for (const t of fullTxList) {
          if (!t.date || t.type === "transfer" || Boolean(t.transferGroupId) || isIouTransactionType(t.type)) continue;
          if (periodType === "all" || isDateInCycle(t.date, currentCycle)) {
            const acc = accounts.find((a) => a.id === t.accountId);
            if (acc && acc.type?.toLowerCase().includes("invest")) {
              const amtCents = Math.abs(t.amount);
              if (t.type === "income") netInvChangeCents += amtCents;
              if (t.type === "expense") netInvChangeCents -= amtCents;
            }
          }
        }
      }
      const prevInvCents = totalInvCents - netInvChangeCents;
      let pct = 0;
      if (prevInvCents > 0) {
        pct = ((totalInvCents - prevInvCents) / prevInvCents) * 100;
      } else if (prevInvCents === 0 && totalInvCents > 0) {
        pct = 100;
      }

      const isUp = pct >= 0;
      return {
        investmentValue: totalInvCents / 100,
        investmentLabel: "Investments",
        investmentTrend: `${isUp ? "+" : "-"}${Math.abs(pct).toFixed(1)}%`,
        isInvestmentUp: isUp,
        hasPriorInvestmentData: true,
      };
    }

    if (!hasPriorData) {
      return {
        investmentValue: currInc,
        investmentLabel: "Monthly Income",
        investmentTrend: "—",
        isInvestmentUp: true,
        hasPriorInvestmentData: false,
      };
    }

    let pct = 0;
    if (prevInc > 0) {
      pct = ((currInc - prevInc) / prevInc) * 100;
    } else if (prevInc === 0 && currInc > 0) {
      pct = 100;
    } else {
      pct = 0;
    }

    const isUp = pct >= 0;
    return {
      investmentValue: currInc,
      investmentLabel: "Monthly Income",
      investmentTrend: `${isUp ? "+" : "-"}${Math.abs(pct).toFixed(1)}%`,
      isInvestmentUp: isUp,
      hasPriorInvestmentData: true,
    };
  }, [accounts, hasPriorData, fullTxList, currentMonth, currentYear, currInc, prevInc, aggregates, currentCycle, isCustomCycle]);

  return {
    totalBalance,
    balanceTrend,
    isBalanceUp,
    hasPriorBalanceData,
    currentExpense,
    expenseTrend,
    isExpenseDown,
    hasPriorExpenseData,
    currentIncome,
    incomeTrend,
    isIncomeUp,
    hasPriorIncomeData,
    investmentValue,
    investmentLabel,
    investmentTrend,
    isInvestmentUp,
    hasPriorInvestmentData,
    hasPriorData,
    isCustomCycle,
  };
}
