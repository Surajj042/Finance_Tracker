"use client";

import Link from "next/link";
import { Wallet, CreditCard, Activity, ArrowUpRight, ArrowDownRight, ChevronRight } from "lucide-react";
import { cn } from "cn";
import { Money } from "@/components/ui/money";
import type { WidgetConfig } from "../types";
import type { DashboardAggregates } from "@/types/finance";
import { useKpiCalculations } from "./kpi-calculations";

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
  let trendColor = "text-emerald-700 dark:text-emerald-400";
  let Icon = Wallet;
  let targetHref = "/dashboard/accounts";
  let targetLabel = "Accounts";

  if (type === "balance") {
    label = widget.title || "Total Balance";
    valueCents = Math.round(totalBalance * 100);
    trend = balanceTrend;
    isUp = isBalanceUp;
    hasPrior = hasPriorBalanceData;
    trendColor = isBalanceUp ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400";
    Icon = Wallet;
    targetHref = "/dashboard/accounts";
    targetLabel = "Accounts";
  } else if (type === "spending") {
    label = widget.title || (isCustomCycle ? "Cycle Spending" : "Monthly Spending");
    valueCents = Math.round(currentExpense * 100);
    trend = expenseTrend;
    isUp = !isExpenseDown;
    hasPrior = hasPriorExpenseData;
    trendColor = isExpenseDown ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400";
    Icon = CreditCard;
    targetHref = "/dashboard/transactions";
    targetLabel = "Transactions";
  } else if (type === "income") {
    label = widget.title || (isCustomCycle ? "Cycle Income" : "Monthly Income");
    valueCents = Math.round(currentIncome * 100);
    trend = incomeTrend;
    isUp = isIncomeUp;
    hasPrior = hasPriorIncomeData;
    trendColor = isIncomeUp ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400";
    Icon = Activity;
    targetHref = "/dashboard/reports";
    targetLabel = "Reports";
  } else if (type === "investments" || type === "investment") {
    label = widget.title || "Investments";
    valueCents = Math.round(investmentValue * 100);
    trend = investmentTrend;
    isUp = isInvestmentUp;
    hasPrior = hasPriorInvestmentData;
    trendColor = isInvestmentUp ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400";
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
      <div className="flex justify-between items-start gap-2">
        <div className="space-y-1.5 sm:space-y-2 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <p className="text-xs sm:text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors truncate">{label}</p>
            {!isEditing && (
              <ArrowUpRight size={13} className="text-muted-foreground/40 group-hover:text-primary group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
            )}
          </div>
          <p className="text-xl min-[380px]:text-2xl md:text-3xl font-medium tracking-tight font-numbers break-words leading-tight">
            <Money cents={valueCents} variant="display" />
          </p>
        </div>
        <div className={cn(
          "p-2 rounded-lg bg-background border border-border group-hover:border-primary/50 text-muted-foreground group-hover:text-primary group-hover:bg-primary/10 transition-colors shrink-0",
          widget.size === "full" ? "block" : "hidden sm:block"
        )}>
          <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
        </div>
      </div>
      <div className="mt-3 sm:mt-5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-sm">
        <div className="flex items-center gap-2 min-w-0">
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
