"use client";

import React, { useMemo } from "react";
import { Wallet, CreditCard, Activity, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { WidgetConfig } from "../types";
import { cn } from "cn";
import { usePreferences } from "@/components/providers/preferences-provider";

interface KpiCardsWidgetProps {
  widget: WidgetConfig;
  accounts: any[];
  transactions: any[];
  allTransactions?: any[];
  selectedPeriod?: any;
  isEditing?: boolean;
}

export function useKpiCalculations(
  accounts: any[],
  transactions: any[],
  allTransactions?: any[],
  selectedPeriod?: any
) {
  // Use allTransactions if provided so historical months are accessible
  const fullTxList = allTransactions && allTransactions.length > 0 ? allTransactions : transactions;

  // Determine target month & year (from selectedPeriod or current date)
  const { currentMonth, currentYear, prevMonth, prevYear } = useMemo(() => {
    let m: number;
    let y: number;

    if (selectedPeriod && selectedPeriod.type === "month" && typeof selectedPeriod.month === "number") {
      m = selectedPeriod.month;
      y = selectedPeriod.year;
    } else {
      const now = new Date();
      m = now.getMonth();
      y = now.getFullYear();
    }

    const pm = m === 0 ? 11 : m - 1;
    const py = m === 0 ? y - 1 : y;

    return { currentMonth: m, currentYear: y, prevMonth: pm, prevYear: py };
  }, [selectedPeriod]);

  // 1. Total Balance Calculation
  const totalBalance = useMemo(() => {
    if (!accounts || accounts.length === 0) return 0;
    const totalCents = accounts
      .filter((a) => !a.isArchived)
      .reduce((acc, a) => acc + (a.balance || 0), 0);
    return totalCents / 100;
  }, [accounts]);

  // 2. Aggregate Income & Expense for Target Month and Previous Month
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

    if (fullTxList && fullTxList.length > 0) {
      for (const t of fullTxList) {
        if (!t.date || t.type === "transfer" || Boolean(t.transferGroupId)) continue;
        const d = new Date(t.date);
        const m = d.getUTCMonth();
        const y = d.getUTCFullYear();
        const amtCents = Math.abs(t.amount);

        if (m === currentMonth && y === currentYear) {
          if (t.type === "expense") ceCents += amtCents;
          if (t.type === "income") ciCents += amtCents;
        } else if (m === prevMonth && y === prevYear) {
          if (t.type === "expense") peCents += amtCents;
          if (t.type === "income") piCents += amtCents;
        }
      }
    }

    // Ensure current month values capture filtered transactions if passed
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
  }, [fullTxList, transactions, currentMonth, currentYear, prevMonth, prevYear]);

  // 3. Balance Trend (vs start of month / end of last month)
  const { balanceTrend, isBalanceUp } = useMemo(() => {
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
    return { balanceTrend: formatted, isBalanceUp: isUp };
  }, [totalBalance, currInc, currExp]);

  // 4. Monthly Spending Trend
  const { currentExpense, expenseTrend, isExpenseDown } = useMemo(() => {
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
    return { currentExpense: currExp, expenseTrend: formatted, isExpenseDown: isDown };
  }, [currExp, prevExp]);

  // 5. Monthly Income & Investments Trend
  const { investmentValue, investmentLabel, investmentTrend, isInvestmentUp } = useMemo(() => {
    const investmentAccounts = accounts.filter(
      (a) => !a.isArchived && (a.type === "investment" || a.type === "savings")
    );

    if (investmentAccounts.length > 0) {
      const totalInvCents = investmentAccounts.reduce((acc, a) => acc + (a.balance || 0), 0);
      let netInvChangeCents = 0;
      if (fullTxList) {
        for (const t of fullTxList) {
          if (!t.date || t.type === "transfer" || Boolean(t.transferGroupId)) continue;
          const d = new Date(t.date);
          if (d.getUTCMonth() === currentMonth && d.getUTCFullYear() === currentYear) {
            const acc = accounts.find((a) => a.id === t.accountId);
            if (acc && (acc.type === "investment" || acc.type === "savings")) {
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
    };
  }, [accounts, fullTxList, currentMonth, currentYear, currInc, prevInc]);

  return {
    totalBalance,
    balanceTrend,
    isBalanceUp,
    currentExpense,
    expenseTrend,
    isExpenseDown,
    investmentValue,
    investmentLabel,
    investmentTrend,
    isInvestmentUp,
  };
}

interface SingleKpiWidgetProps {
  type: "balance" | "spending" | "income";
  widget: WidgetConfig;
  accounts: any[];
  transactions: any[];
  allTransactions?: any[];
  selectedPeriod?: any;
  isEditing?: boolean;
}

export function SingleKpiWidget({
  type,
  widget,
  accounts,
  transactions,
  allTransactions,
  selectedPeriod,
  isEditing,
}: SingleKpiWidgetProps) {
  const {
    totalBalance,
    balanceTrend,
    isBalanceUp,
    currentExpense,
    expenseTrend,
    isExpenseDown,
    investmentValue,
    investmentLabel,
    investmentTrend,
    isInvestmentUp,
  } = useKpiCalculations(accounts, transactions, allTransactions, selectedPeriod);

  const { formatCurrency } = usePreferences();

  let label = widget.title;
  let formattedValue = "$0.00";
  let trend = "+0.0%";
  let isUp = true;
  let trendColor = "text-emerald-500";
  let Icon = Wallet;

  if (type === "balance") {
    label = widget.title || "Total Balance";
    formattedValue = formatCurrency(Math.round(totalBalance * 100));
    trend = balanceTrend;
    isUp = isBalanceUp;
    trendColor = isBalanceUp ? "text-emerald-500" : "text-rose-500";
    Icon = Wallet;
  } else if (type === "spending") {
    label = widget.title || "Monthly Spending";
    formattedValue = formatCurrency(Math.round(currentExpense * 100));
    trend = expenseTrend;
    isUp = !isExpenseDown;
    trendColor = isExpenseDown ? "text-emerald-500" : "text-rose-500";
    Icon = CreditCard;
  } else if (type === "income") {
    label = widget.title || investmentLabel || "Monthly Income";
    formattedValue = formatCurrency(Math.round(investmentValue * 100));
    trend = investmentTrend;
    isUp = isInvestmentUp;
    trendColor = isInvestmentUp ? "text-emerald-500" : "text-rose-500";
    Icon = Activity;
  }

  return (
    <div
      className={cn(
        "flex flex-col justify-between h-full w-full",
        !isEditing && "bg-card border border-border rounded-xl p-6 shadow-sm hover:border-border/80 transition-colors group"
      )}
    >
      <div className="flex justify-between items-start">
        <div className="space-y-2">
          <p className="text-sm font-medium text-muted-foreground">{label}</p>
          <p className="text-3xl font-medium tracking-tight font-numbers">{formattedValue}</p>
        </div>
        <div className="p-2 rounded-lg bg-background border border-border group-hover:border-primary/50 text-muted-foreground group-hover:text-primary transition-colors">
          <Icon className="w-5 h-5" />
        </div>
      </div>
      <div className="mt-6 flex items-center gap-2 text-sm">
        <span className={`flex items-center font-medium ${trendColor}`}>
          {isUp ? (
            <ArrowUpRight className="w-4 h-4 mr-1" />
          ) : (
            <ArrowDownRight className="w-4 h-4 mr-1" />
          )}
          {trend}
        </span>
        <span className="text-muted-foreground text-xs">vs last month</span>
      </div>
    </div>
  );
}

export function KpiCardsWidget({ accounts, transactions, allTransactions, selectedPeriod }: KpiCardsWidgetProps) {
  const { formatCurrency } = usePreferences();
  const {
    totalBalance,
    balanceTrend,
    isBalanceUp,
    currentExpense,
    expenseTrend,
    isExpenseDown,
    investmentValue,
    investmentLabel,
    investmentTrend,
    isInvestmentUp,
  } = useKpiCalculations(accounts, transactions, allTransactions, selectedPeriod);

  const cards = [
    {
      label: "Total Balance",
      value: formatCurrency(Math.round(totalBalance * 100)),
      trend: balanceTrend,
      isUp: isBalanceUp,
      icon: Wallet,
      trendColor: isBalanceUp ? "text-emerald-500" : "text-rose-500",
    },
    {
      label: "Monthly Spending",
      value: formatCurrency(Math.round(currentExpense * 100)),
      trend: expenseTrend,
      isUp: !isExpenseDown,
      icon: CreditCard,
      trendColor: isExpenseDown ? "text-emerald-500" : "text-rose-500",
    },
    {
      label: investmentLabel,
      value: formatCurrency(Math.round(investmentValue * 100)),
      trend: investmentTrend,
      isUp: isInvestmentUp,
      icon: Activity,
      trendColor: isInvestmentUp ? "text-emerald-500" : "text-rose-500",
    },
  ];

  return (
    <div className="w-full space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {cards.map((card, i) => {
          const Icon = card.icon;
          return (
            <div
              key={i}
              className="bg-card border border-border rounded-xl p-6 shadow-sm hover:border-border/80 transition-colors group flex flex-col justify-between"
            >
              <div className="flex justify-between items-start">
                <div className="space-y-2">
                  <p className="text-sm font-medium text-muted-foreground">{card.label}</p>
                  <p className="text-3xl font-medium tracking-tight font-numbers">{card.value}</p>
                </div>
                <div className="p-2 rounded-lg bg-background border border-border group-hover:border-primary/50 text-muted-foreground group-hover:text-primary transition-colors">
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-6 flex items-center gap-2 text-sm">
                <span className={`flex items-center font-medium ${card.trendColor}`}>
                  {card.isUp ? (
                    <ArrowUpRight className="w-4 h-4 mr-1" />
                  ) : (
                    <ArrowDownRight className="w-4 h-4 mr-1" />
                  )}
                  {card.trend}
                </span>
                <span className="text-muted-foreground text-xs">vs last month</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

