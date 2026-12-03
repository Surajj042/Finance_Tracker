"use client";

import Link from "next/link";
import { Wallet, CreditCard, Activity, ArrowUpRight, ArrowDownRight, ChevronRight } from "lucide-react";
import { Money } from "@/components/ui/money";
import type { WidgetConfig } from "../types";
import type { DashboardAggregates } from "@/types/finance";
import { useKpiCalculations } from "./kpi-calculations";

export { useKpiCalculations } from "./kpi-calculations";
export { SingleKpiWidget } from "./single-kpi-widget";

interface KpiCardsWidgetProps {
  widget?: WidgetConfig;
  accounts: any[];
  transactions: any[];
  allTransactions?: any[];
  selectedPeriod?: any;
  aggregates?: DashboardAggregates | null;
  isEditing?: boolean;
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
      trendColor: isBalanceUp ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400",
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
      trendColor: isExpenseDown ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400",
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
      trendColor: (isInvestCard ? isInvestmentUp : isIncomeUp) ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400",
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
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p className="text-sm font-medium text-muted-foreground group-hover:text-foreground transition-colors truncate">{card.label}</p>
                    <ArrowUpRight size={13} className="text-muted-foreground/40 group-hover:text-primary group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                  </div>
                  <p className="text-2xl sm:text-3xl font-medium tracking-tight font-numbers break-words leading-tight">
                    <Money cents={card.cents} variant="display" />
                  </p>
                </div>
                <div className="p-2 rounded-lg bg-background border border-border group-hover:border-primary/50 text-muted-foreground group-hover:text-primary group-hover:bg-primary/10 transition-colors">
                  <Icon className="w-5 h-5" />
                </div>
              </div>
              <div className="mt-4 sm:mt-6 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-sm">
                <div className="flex items-center gap-2 min-w-0">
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
