"use client";

import React, { useMemo } from "react";
import { Wallet, CreditCard, Activity, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { WidgetConfig } from "../types";
import { cn } from "cn";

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
    return accounts
      .filter((a) => !a.isArchived)
      .reduce((acc, a) => acc + a.balance / 100, 0);
  }, [accounts]);

  // 2. Aggregate Income & Expense for Target Month and Previous Month
  const {
    currExp,
    prevExp,
    currInc,
    prevInc,
  } = useMemo(() => {
    let ce = 0;
    let pe = 0;
    let ci = 0;
    let pi = 0;

    if (fullTxList && fullTxList.length > 0) {
      for (const t of fullTxList) {
        if (!t.date || t.type === "transfer") continue;
        const d = new Date(t.date);
        const m = d.getMonth();
        const y = d.getFullYear();
        const amt = Math.abs(t.amount) / 100;

        if (m === currentMonth && y === currentYear) {
          if (t.type === "expense") ce += amt;
          if (t.type === "income") ci += amt;
        } else if (m === prevMonth && y === prevYear) {
          if (t.type === "expense") pe += amt;
          if (t.type === "income") pi += amt;
        }
      }
    }

    // Ensure current month values capture filtered transactions if passed
    if (ce === 0 && transactions && transactions.length > 0) {
      const expInFiltered = transactions
        .filter((t: any) => t.type === "expense")
        .reduce((sum: number, t: any) => sum + Math.abs(t.amount) / 100, 0);
      if (expInFiltered > 0) ce = expInFiltered;
    }

    if (ci === 0 && transactions && transactions.length > 0) {
      const incInFiltered = transactions
        .filter((t: any) => t.type === "income")
        .reduce((sum: number, t: any) => sum + Math.abs(t.amount) / 100, 0);
      if (incInFiltered > 0) ci = incInFiltered;
    }

    return { currExp: ce, prevExp: pe, currInc: ci, prevInc: pi };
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
      const totalInv = investmentAccounts.reduce((acc, a) => acc + a.balance / 100, 0);
      let netInvChange = 0;
      if (fullTxList) {
        for (const t of fullTxList) {
          const d = new Date(t.date);
          if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
            const acc = accounts.find((a) => a.id === t.accountId);
            if (acc && (acc.type === "investment" || acc.type === "savings")) {
              const amt = Math.abs(t.amount) / 100;
              if (t.type === "income") netInvChange += amt;
              if (t.type === "expense") netInvChange -= amt;
            }
          }
        }
      }
      const prevInv = totalInv - netInvChange;
      let pct = 0;
      if (prevInv > 0) {
        pct = ((totalInv - prevInv) / prevInv) * 100;
      } else if (prevInv === 0 && totalInv > 0) {
        pct = 100;
      }

      const isUp = pct >= 0;
      return {
        investmentValue: totalInv,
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

  let label = widget.title;
  let formattedValue = "$0.00";
  let trend = "+0.0%";
  let isUp = true;
  let trendColor = "text-emerald-500";
  let Icon = Wallet;

  if (type === "balance") {
    label = widget.title || "Total Balance";
    formattedValue = `$${totalBalance.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
    trend = balanceTrend;
    isUp = isBalanceUp;
    trendColor = isBalanceUp ? "text-emerald-500" : "text-rose-500";
    Icon = Wallet;
  } else if (type === "spending") {
    label = widget.title || "Monthly Spending";
    formattedValue = `$${currentExpense.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
    trend = expenseTrend;
    isUp = !isExpenseDown;
    trendColor = isExpenseDown ? "text-emerald-500" : "text-rose-500";
    Icon = CreditCard;
  } else if (type === "income") {
    label = widget.title || investmentLabel || "Monthly Income";
    formattedValue = `$${investmentValue.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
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

export function KpiCardsWidget({ accounts, transactions, allTransactions, selectedPeriod, widget }: KpiCardsWidgetProps) {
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
      value: `$${totalBalance.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
      trend: balanceTrend,
      isUp: isBalanceUp,
      icon: Wallet,
      trendColor: isBalanceUp ? "text-emerald-500" : "text-rose-500",
    },
    {
      label: "Monthly Spending",
      value: `$${currentExpense.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
      trend: expenseTrend,
      isUp: !isExpenseDown,
      icon: CreditCard,
      trendColor: isExpenseDown ? "text-emerald-500" : "text-rose-500",
    },
    {
      label: investmentLabel,
      value: `$${investmentValue.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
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

