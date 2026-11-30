"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { Wallet, CreditCard, Activity, ArrowUpRight, ArrowDownRight, ChevronRight } from "lucide-react";
import { WidgetConfig } from "../types";
import { cn } from "cn";
import { Money } from "@/components/ui/money";
import { usePreferences } from "@/components/providers/preferences-provider";
import { isIouTransactionType } from "@/lib/ious";
import {
  DEFAULT_BUDGET_CYCLE,
  getCurrentCycle,
  getCycleFor,
  isDateInCycle,
  normalizeBudgetCycleConfig,
  shiftCycle,
  type BudgetCycle,
} from "@/lib/budget-cycle";
import type { DashboardAggregates } from "@/types/finance";

interface KpiCardsWidgetProps {
  widget?: WidgetConfig;
  accounts: any[];
  transactions: any[];
  allTransactions?: any[];
  selectedPeriod?: any;
  aggregates?: DashboardAggregates | null;
  isEditing?: boolean;
}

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

  // Resolve target & previous cycles cleanly (supports legacy month objects & explicit cycle start/end bounds)
  const { currentCycle, prevCycle, currentMonth, currentYear, prevMonth, prevYear } = useMemo(() => {
    let cur: BudgetCycle;
    if (
      selectedPeriod &&
      (selectedPeriod.type === "cycle" || selectedPeriod.type === "month") &&
      typeof selectedPeriod.month === "number" &&
      typeof selectedPeriod.year === "number"
    ) {
      if (selectedPeriod.start && selectedPeriod.end) {
        cur = {
          start: selectedPeriod.start,
          end: selectedPeriod.end,
          label: selectedPeriod.label || "",
          rangeLabel: selectedPeriod.label || "",
          shortLabel: selectedPeriod.label || "",
          anchorYear: selectedPeriod.year,
          anchorMonth: selectedPeriod.month,
          totalDays: 30,
        };
      } else {
        const anchorRef = new Date(Date.UTC(selectedPeriod.year, selectedPeriod.month, 15));
        const anchorDateStr = anchorRef.toISOString().slice(0, 10);
        cur = getCycleFor(anchorDateStr, isCustomCycle ? budgetCycle : 1);
      }
    } else {
      cur = getCurrentCycle(budgetCycle);
    }

    const prev = shiftCycle(cur, -1, budgetCycle);

    return {
      currentCycle: cur,
      prevCycle: prev,
      currentMonth: cur.anchorMonth,
      currentYear: cur.anchorYear,
      prevMonth: prev.anchorMonth,
      prevYear: prev.anchorYear,
    };
  }, [selectedPeriod, budgetCycle, isCustomCycle]);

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
      const created = new Date(a.createdAt);
      return !isNaN(created.getTime()) && created < startOfTargetMonth;
    });
  }, [accounts, startOfTargetMonth]);

  // Check if any transaction exists prior to the target cycle
  const hasPriorTx = useMemo(() => {
    if (aggregates) {
      if (!aggregates.earliestTransactionDate) return false;
      const d = new Date(aggregates.earliestTransactionDate);
      return !isNaN(d.getTime()) && d < startOfTargetMonth;
    }
    return (fullTxList || []).some((t) => {
      if (!t.date) return false;
      const d = new Date(t.date);
      return !isNaN(d.getTime()) && d < startOfTargetMonth;
    });
  }, [fullTxList, startOfTargetMonth, aggregates]);

  // If all accounts were created this cycle and there are no prior transactions,
  // there is no true historical baseline for "vs last month/cycle".
  const hasPriorData = hasPriorAccount || hasPriorTx;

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

    if (!isCustomCycle && aggregates?.monthlyFlows?.length) {
      const current = aggregates.monthlyFlows.find((f) => f.year === currentYear && f.month === currentMonth);
      const previous = aggregates.monthlyFlows.find((f) => f.year === prevYear && f.month === prevMonth);
      return {
        currExp: (current?.expenseCents || 0) / 100,
        prevExp: (previous?.expenseCents || 0) / 100,
        currInc: (current?.incomeCents || 0) / 100,
        prevInc: (previous?.incomeCents || 0) / 100,
      };
    }

    if (aggregates?.dailyFlows?.length) {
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

        if (isDateInCycle(t.date, currentCycle)) {
          if (t.type === "expense") ceCents += amtCents;
          if (t.type === "income") ciCents += amtCents;
        } else if (isDateInCycle(t.date, prevCycle)) {
          if (t.type === "expense") peCents += amtCents;
          if (t.type === "income") piCents += amtCents;
        }
      }
    }

    // Ensure current cycle values capture filtered transactions if passed
    if (ceCents === 0 && transactions && transactions.length > 0) {
      const expInFilteredCents = transactions
        .filter((t: any) => t.type === "expense" && !t.transferGroupId)
        .reduce((sum: number, t: any) => sum + Math.abs(t.amount), 0);
      if (expInFilteredCents > 0) ceCents = expInFilteredCents;
    }

    if (ciCents === 0 && transactions && transactions.length > 0) {
      const incInFilteredCents = transactions
        .filter((t: any) => t.type === "income" && !t.transferGroupId)
        .reduce((sum: number, t: any) => sum + Math.abs(t.amount), 0);
      if (incInFilteredCents > 0) ciCents = incInFilteredCents;
    }

    return { 
      currExp: ceCents / 100, 
      prevExp: peCents / 100, 
      currInc: ciCents / 100, 
      prevInc: piCents / 100 
    };
  }, [fullTxList, transactions, currentCycle, prevCycle, currentMonth, currentYear, prevMonth, prevYear, aggregates, isCustomCycle]);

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
      if (aggregates && !isCustomCycle) {
        const currentInv = aggregates.investmentFlows.find(
          (f) => f.year === currentYear && f.month === currentMonth
        );
        netInvChangeCents = (currentInv?.incomeCents || 0) - (currentInv?.expenseCents || 0);
      } else if (fullTxList) {
        for (const t of fullTxList) {
          if (!t.date || t.type === "transfer" || Boolean(t.transferGroupId) || isIouTransactionType(t.type)) continue;
          if (isDateInCycle(t.date, currentCycle)) {
            const acc = accounts.find((a) => a.id === t.accountId);
            if (acc && (acc.type?.toLowerCase().includes("invest") || acc.type?.toLowerCase().includes("saving"))) {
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

interface SingleKpiWidgetProps {
  type: "balance" | "spending" | "income" | "investments" | "investment";
  widget: WidgetConfig;
  accounts: any[];
  transactions: any[];
  allTransactions?: any[];
  selectedPeriod?: any;
  aggregates?: DashboardAggregates | null;
  isEditing?: boolean;
}

export function SingleKpiWidget({
  type,
  widget,
  accounts,
  transactions,
  allTransactions,
  selectedPeriod,
  aggregates,
  isEditing,
}: SingleKpiWidgetProps) {
  const {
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
    isCustomCycle,
  } = useKpiCalculations(accounts, transactions, allTransactions, selectedPeriod, aggregates);
  const vsPrevLabel = isCustomCycle ? "vs last cycle" : "vs last month";

  let label = widget.title;
  let valueCents = 0;
  let trend = "+0.0%";
  let isUp = true;
  let hasPrior = true;
  let trendColor = "text-emerald-500";
  let Icon = Wallet;
  let targetHref = "/dashboard/accounts";
  let targetLabel = "Accounts";

  if (type === "balance") {
    label = widget.title || "Total Balance";
    valueCents = Math.round(totalBalance * 100);
    trend = balanceTrend;
    isUp = isBalanceUp;
    hasPrior = hasPriorBalanceData;
    trendColor = isBalanceUp ? "text-emerald-500" : "text-rose-500";
    Icon = Wallet;
    targetHref = "/dashboard/accounts";
    targetLabel = "Accounts";
  } else if (type === "spending") {
    label = widget.title || (isCustomCycle ? "Cycle Spending" : "Monthly Spending");
    valueCents = Math.round(currentExpense * 100);
    trend = expenseTrend;
    isUp = !isExpenseDown;
    hasPrior = hasPriorExpenseData;
    trendColor = isExpenseDown ? "text-emerald-500" : "text-rose-500";
    Icon = CreditCard;
    targetHref = "/dashboard/transactions";
    targetLabel = "Transactions";
  } else if (type === "income") {
    label = widget.title || (isCustomCycle ? "Cycle Income" : "Monthly Income");
    valueCents = Math.round(currentIncome * 100);
    trend = incomeTrend;
    isUp = isIncomeUp;
    hasPrior = hasPriorIncomeData;
    trendColor = isIncomeUp ? "text-emerald-500" : "text-rose-500";
    Icon = Activity;
    targetHref = "/dashboard/reports";
    targetLabel = "Reports";
  } else if (type === "investments" || type === "investment") {
    label = widget.title || "Investments";
    valueCents = Math.round(investmentValue * 100);
    trend = investmentTrend;
    isUp = isInvestmentUp;
    hasPrior = hasPriorInvestmentData;
    trendColor = isInvestmentUp ? "text-emerald-500" : "text-rose-500";
    Icon = Activity;
    targetHref = "/dashboard/investments";
    targetLabel = "Investments";
  }

  const cardContent = (
    <div
      className={cn(
        "flex flex-col justify-between h-full w-full",
        !isEditing && "bg-card border border-border rounded-xl p-4 sm:p-6 shadow-sm hover:border-primary/50 hover:shadow-md transition-all group cursor-pointer"
      )}
    >
      <div className="flex justify-between items-start">
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors">{label}</p>
            {!isEditing && (
              <ArrowUpRight size={13} className="text-muted-foreground/40 group-hover:text-primary group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
            )}
          </div>
          <p className="text-2xl md:text-3xl font-medium tracking-tight font-numbers">
            <Money cents={valueCents} variant="display" />
          </p>
        </div>
        <div className="p-2 rounded-lg bg-background border border-border group-hover:border-primary/50 text-muted-foreground group-hover:text-primary group-hover:bg-primary/10 transition-colors hidden sm:block">
          <Icon className="w-5 h-5" />
        </div>
      </div>
      <div className="mt-4 sm:mt-6 flex items-center justify-between text-sm">
        <div className="flex items-center gap-2">
          {hasPrior ? (
            <>
              <span className={`flex items-center font-medium ${trendColor}`}>
                {isUp ? (
                  <ArrowUpRight className="w-4 h-4 mr-1" />
                ) : (
                  <ArrowDownRight className="w-4 h-4 mr-1" />
                )}
                {trend}
              </span>
              <span className="text-muted-foreground text-xs">{vsPrevLabel}</span>
            </>
          ) : (
            <span className="text-muted-foreground text-xs flex items-center gap-1.5 font-medium">
              <span className="text-muted-foreground/50">—</span> No prior data
            </span>
          )}
        </div>
        {!isEditing && (
          <span className="text-xs font-medium text-muted-foreground group-hover:text-primary flex items-center gap-0.5 transition-colors">
            <span className="hidden sm:inline">{targetLabel}</span>
            <ChevronRight size={13} />
          </span>
        )}
      </div>
    </div>
  );

  if (!isEditing) {
    return <Link href={targetHref} className="block h-full w-full">{cardContent}</Link>;
  }

  return cardContent;
}

export function KpiCardsWidget({ accounts, transactions, allTransactions, selectedPeriod, aggregates }: KpiCardsWidgetProps) {
  const {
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
    isCustomCycle,
  } = useKpiCalculations(accounts, transactions, allTransactions, selectedPeriod, aggregates);
  const vsPrevLabel = isCustomCycle ? "vs last cycle" : "vs last month";

  const isInvestCard = investmentLabel === "Investments";
  const cards = [
    {
      label: "Total Balance",
      cents: Math.round(totalBalance * 100),
      trend: balanceTrend,
      hasPrior: hasPriorBalanceData,
      isUp: isBalanceUp,
      icon: Wallet,
      trendColor: isBalanceUp ? "text-emerald-500" : "text-rose-500",
      href: "/dashboard/accounts",
      actionLabel: "Accounts",
    },
    {
      label: isCustomCycle ? "Cycle Spending" : "Monthly Spending",
      cents: Math.round(currentExpense * 100),
      trend: expenseTrend,
      hasPrior: hasPriorExpenseData,
      isUp: !isExpenseDown,
      icon: CreditCard,
      trendColor: isExpenseDown ? "text-emerald-500" : "text-rose-500",
      href: "/dashboard/transactions",
      actionLabel: "Transactions",
    },
    {
      label: isInvestCard ? "Investments" : isCustomCycle ? "Cycle Income" : "Monthly Income",
      cents: Math.round((isInvestCard ? investmentValue : currentIncome) * 100),
      trend: isInvestCard ? investmentTrend : incomeTrend,
      hasPrior: isInvestCard ? hasPriorInvestmentData : hasPriorIncomeData,
      isUp: isInvestCard ? isInvestmentUp : isIncomeUp,
      icon: Activity,
      trendColor: (isInvestCard ? isInvestmentUp : isIncomeUp) ? "text-emerald-500" : "text-rose-500",
      href: isInvestCard ? "/dashboard/investments" : "/dashboard/reports",
      actionLabel: isInvestCard ? "Investments" : "Reports",
    },
  ];

  return (
    <div className="w-full space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-6">
        {cards.map((card, i) => {
          const Icon = card.icon;
          return (
            <Link
              key={i}
              href={card.href}
              className="bg-card border border-border rounded-xl p-4 sm:p-6 shadow-sm hover:border-primary/50 hover:shadow-md transition-all group flex flex-col justify-between cursor-pointer"
            >
              <div className="flex justify-between items-start">
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors">{card.label}</p>
                    <ArrowUpRight size={13} className="text-muted-foreground/40 group-hover:text-primary group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                  </div>
                  <p className="text-3xl font-medium tracking-tight font-numbers">
                    <Money cents={card.cents} variant="display" />
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-background border border-border group-hover:border-primary/50 text-muted-foreground group-hover:text-primary group-hover:bg-primary/10 transition-colors">
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-4 sm:mt-6 flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  {card.hasPrior ? (
                    <>
                      <span className={`flex items-center font-medium ${card.trendColor}`}>
                        {card.isUp ? (
                          <ArrowUpRight className="w-4 h-4 mr-1" />
                        ) : (
                          <ArrowDownRight className="w-4 h-4 mr-1" />
                        )}
                        {card.trend}
                      </span>
                      <span className="text-muted-foreground text-xs">{vsPrevLabel}</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground text-xs flex items-center gap-1.5 font-medium">
                      <span className="text-muted-foreground/50">—</span> No prior data
                    </span>
                  )}
                </div>
                <span className="text-xs font-medium text-muted-foreground group-hover:text-primary flex items-center gap-0.5 transition-colors">
                  <span className="hidden sm:inline">{card.actionLabel}</span>
                  <ChevronRight size={13} />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

