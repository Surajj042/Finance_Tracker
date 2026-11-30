"use client";

import React from "react";
import Link from "next/link";
import { 
  AreaChart, Area, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, ResponsiveContainer, Tooltip as RechartsTooltip, CartesianGrid 
} from "recharts";
import { Zap, TrendingDown, TrendingUp, Layers, ArrowUpRight } from "lucide-react";
import { WidgetConfig } from "../types";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
import { buildMonthlySeries } from "./widget-utils";
import type { DashboardAggregates } from "@/types/finance";
import { Money } from "@/components/ui/money";
import { cn } from "cn";

/**
 * 1. Net Worth History Widget (Image 1 Bottom-Left)
 */
export function NetWorthWidget({ 
  accounts = [], 
  transactions = [],
  aggregates,
  budgetCycle: propBudgetCycle,
}: { 
  widget: WidgetConfig; 
  accounts: any[]; 
  transactions: any[]; 
  aggregates?: DashboardAggregates | null;
  budgetCycle?: Partial<import("@/lib/budget-cycle").BudgetCycleConfig> | null;
}) {
  const { formatCurrency, currencySymbol, budgetCycle: ctxBudgetCycle } = usePreferences();
  const budgetCycle = propBudgetCycle ?? ctxBudgetCycle;
  const { isPrivacyMode, settings: privacySettings } = usePrivacy();
  const currentNetWorthCents = React.useMemo(() => {
    return accounts.filter(a => !a.isArchived).reduce((acc, a) => {
      const t = a.type?.toLowerCase() || '';
      const isLiability = t.includes('credit') || t.includes('loan') || t.includes('liab');
      return acc + (isLiability ? -Math.abs(a.balance || 0) : (a.balance || 0));
    }, 0);
  }, [accounts]);

  const yearlyData = React.useMemo(() => {
    const months = buildMonthlySeries(transactions, aggregates, 12, new Date(), false, budgetCycle);

    let runningNWCents = currentNetWorthCents;
    for (let i = months.length - 1; i >= 0; i--) {
      const m = months[i];
      m.netWorth = runningNWCents / 100;
      runningNWCents -= (m.incomeCents - m.expenseCents);
    }

    return months;
  }, [transactions, aggregates, currentNetWorthCents, budgetCycle]);

  return (
    <div className="w-full h-full flex flex-col justify-between">
      <div className="pb-2">
        <Link href="/dashboard/reports" className="group inline-block cursor-pointer" title="View Net Worth Report">
          <p className="text-2xl sm:text-3xl font-medium font-numbers tracking-tight text-foreground group-hover:text-primary transition-colors flex items-center gap-1.5">
            <Money cents={currentNetWorthCents} variant="display" />
            <ArrowUpRight size={16} className="opacity-0 group-hover:opacity-100 transition-opacity text-primary" />
          </p>
          <p className="text-[11px] text-muted-foreground uppercase tracking-widest mt-0.5 font-medium group-hover:text-foreground transition-colors">
            Current Net Worth
          </p>
        </Link>
      </div>

      <div className={cn("w-full flex-1 min-h-[180px] transition-[filter,opacity] duration-200 motion-reduce:transition-none", isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none")}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={yearlyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="colorNetWorth" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#818CF8" stopOpacity={0.35}/>
                <stop offset="95%" stopColor="#818CF8" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.4} />
            <XAxis 
              dataKey="monthName" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} 
              dy={8} 
            />
            <YAxis 
              axisLine={false} 
              tickLine={false} 
              width={isPrivacyMode ? 8 : undefined}
              tick={isPrivacyMode ? false : { fill: "var(--muted-foreground)", fontSize: 11 }} 
              tickFormatter={(val) => isPrivacyMode ? "" : `${currencySymbol}${currencySymbol.length > 1 ? ' ' : ''}${Math.round(val / 1000)}k`} 
            />
            {!isPrivacyMode && (
              <RechartsTooltip 
                contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px" }}
                itemStyle={{ color: "var(--foreground)" }}
                formatter={(value: any) => [formatCurrency(Math.round(Number(value) * 100)), "Net Worth"]}
              />
            )}
            <Area 
              type="monotone" 
              dataKey="netWorth" 
              stroke="#818CF8" 
              strokeWidth={2.5} 
              fillOpacity={1} 
              fill="url(#colorNetWorth)" 
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/**
 * 2. Savings Rate Widget (Image 1 Top-Right)
 */
export function SavingsRateWidget({ 
  transactions = [],
  aggregates,
  budgetCycle: propBudgetCycle,
}: { 
  widget: WidgetConfig; 
  transactions: any[]; 
  aggregates?: DashboardAggregates | null;
  budgetCycle?: Partial<import("@/lib/budget-cycle").BudgetCycleConfig> | null;
}) {
  const { budgetCycle: ctxBudgetCycle } = usePreferences();
  const budgetCycle = propBudgetCycle ?? ctxBudgetCycle;
  const { isPrivacyMode, settings: privacySettings } = usePrivacy();
  const { currentRate, yearlyData } = React.useMemo(() => {
    const months = buildMonthlySeries(transactions, aggregates, 12, new Date(), false, budgetCycle).map(m => {
      const income = m.incomeCents / 100;
      const expense = m.expenseCents / 100;
      return {
        ...m,
        income,
        expense,
        savingsRate: income > 0 ? Math.max(0, Math.min(100, ((income - expense) / income) * 100)) : 0,
      };
    });

    const latest = months[months.length - 1]?.savingsRate || 0;
    return { currentRate: latest, yearlyData: months };
  }, [transactions, aggregates, budgetCycle]);

  return (
    <div className="w-full h-full flex flex-col justify-between">
      <div className="pb-2">
        <Link href="/dashboard/reports" className="group inline-block cursor-pointer" title="View Savings Rate Report">
          <p className="text-2xl sm:text-3xl font-medium font-numbers tracking-tight text-foreground group-hover:text-primary transition-colors flex items-center gap-1.5">
            {currentRate.toFixed(1)}%
            <ArrowUpRight size={16} className="opacity-0 group-hover:opacity-100 transition-opacity text-primary" />
          </p>
          <p className="text-[11px] text-muted-foreground uppercase tracking-widest mt-0.5 font-medium group-hover:text-foreground transition-colors">
            Current Rate
          </p>
        </Link>
      </div>

      <div className={cn("w-full flex-1 min-h-[180px] transition-[filter,opacity] duration-200 motion-reduce:transition-none", isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none")}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={yearlyData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.4} />
            <XAxis 
              dataKey="monthName" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} 
              dy={8} 
            />
            <YAxis hide domain={[0, 100]} />
            <RechartsTooltip 
              contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px" }}
              itemStyle={{ color: "var(--foreground)" }}
              formatter={(value: any) => [`${Number(value).toFixed(1)}%`, "Savings Rate"]}
            />
            <Line 
              type="monotone" 
              dataKey="savingsRate" 
              stroke="#34D399" 
              strokeWidth={3} 
              dot={{ r: 3.5, fill: "#34D399", strokeWidth: 0 }} 
              activeDot={{ r: 5, strokeWidth: 0 }} 
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/**
 * 3. Category Breakdown Bars Widget (Image 1 Bottom-Right)
 */
export function CategoryBreakdownBarsWidget({ 
  transactions = [], 
  categories = [] 
}: { 
  widget: WidgetConfig; 
  transactions: any[]; 
  categories: any[]; 
}) {
  const breakdown = React.useMemo(() => {
    const map = new Map<string, number>();
    let totalCents = 0;

    transactions.forEach(t => {
      const categoryId = t.categoryId || t.category_id;
      const transferGroupId = t.transferGroupId || t.transfer_group_id;
      if (t.type === "transfer" || Boolean(transferGroupId) || t.type !== "expense") return;
      const cat = categories.find(c => c.id === categoryId);
      const name = cat?.name || "General";
      const valCents = Math.abs(t.amount);
      map.set(name, (map.get(name) || 0) + valCents);
      totalCents += valCents;
    });

    return Array.from(map.entries())
      .map(([name, amountCents]) => ({
        name,
        amount: amountCents / 100,
        amountCents,
        percentage: totalCents > 0 ? (amountCents / totalCents) * 100 : 0
      }))
      .sort((a, b) => b.amountCents - a.amountCents)
      .slice(0, 5);
  }, [transactions, categories]);

  if (breakdown.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-muted-foreground p-4">
        <Layers className="w-8 h-8 mb-2 opacity-30" />
        <p className="text-sm">No category expenses recorded</p>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col justify-between overflow-y-auto hide-scrollbar space-y-4">
      <div className="space-y-2.5 flex-1">
        {breakdown.map((item, i) => (
          <Link
            key={i}
            href="/dashboard/budgets"
            className="block space-y-1.5 p-1.5 -mx-1.5 rounded-lg hover:bg-accent/40 transition-colors group cursor-pointer"
            title="View in Budgets"
          >
            <div className="flex justify-between items-baseline gap-2 text-sm">
              <span className="font-medium text-foreground group-hover:text-primary transition-colors flex items-center gap-1 min-w-0 truncate">
                {item.name}
                <ArrowUpRight size={11} className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </span>
              <div className="flex items-center gap-2 font-numbers shrink-0">
                <span className="font-semibold text-foreground">
                  <Money cents={item.amountCents} />
                </span>
                <span className="text-xs text-muted-foreground w-9 text-right">
                  {item.percentage.toFixed(0)}%
                </span>
              </div>
            </div>
            <div className="h-2 w-full bg-accent/40 rounded-full overflow-hidden">
              <div 
                className="h-full bg-primary rounded-full transition-all duration-700" 
                style={{ width: `${Math.min(item.percentage, 100)}%` }} 
              />
            </div>
          </Link>
        ))}
      </div>

      <div className="pt-2 border-t border-border/40 text-center">
        <Link href="/dashboard/budgets" className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1">
          Manage Budgets & Targets <ArrowUpRight size={12} />
        </Link>
      </div>
    </div>
  );
}

/**
 * 4. Income vs Expenses Comparison Bars Widget (Image 1 Top-Left)
 */
export function IncomeVsExpenseWidget({ 
  transactions = [],
  aggregates,
  budgetCycle: propBudgetCycle,
}: { 
  widget: WidgetConfig; 
  transactions: any[]; 
  aggregates?: DashboardAggregates | null;
  budgetCycle?: Partial<import("@/lib/budget-cycle").BudgetCycleConfig> | null;
}) {
  const { formatCurrency, currencySymbol, budgetCycle: ctxBudgetCycle } = usePreferences();
  const budgetCycle = propBudgetCycle ?? ctxBudgetCycle;
  const { isPrivacyMode, settings: privacySettings } = usePrivacy();
  const data = React.useMemo(() => {
    return buildMonthlySeries(transactions, aggregates, 12, new Date(), false, budgetCycle).map(m => ({
      ...m,
      income: m.incomeCents / 100,
      expense: m.expenseCents / 100,
    }));
  }, [transactions, aggregates, budgetCycle]);

  return (
    <div className="w-full h-full flex flex-col justify-between">
      <div className={cn("w-full flex-1 min-h-[220px] transition-[filter,opacity] duration-200 motion-reduce:transition-none", isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none")}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }} barGap={3}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.4} />
            <XAxis 
              dataKey="monthName" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} 
              dy={8} 
            />
            <YAxis 
              axisLine={false} 
              tickLine={false} 
              width={isPrivacyMode ? 8 : undefined}
              tick={isPrivacyMode ? false : { fill: "var(--muted-foreground)", fontSize: 11 }} 
              tickFormatter={(val) => isPrivacyMode ? "" : `${currencySymbol}${currencySymbol.length > 1 ? ' ' : ''}${Math.round(val / 1000)}k`} 
            />
            {!isPrivacyMode && (
              <RechartsTooltip 
                contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px" }}
                itemStyle={{ color: "var(--foreground)" }}
                formatter={(value: any, name: any) => [formatCurrency(Math.round(Number(value) * 100)), name === 'income' ? 'Income' : 'Expense']}
              />
            )}
            <Bar dataKey="income" name="Income" fill="var(--chart-1, #5B8CFF)" radius={[3, 3, 0, 0]} maxBarSize={30} />
            <Bar dataKey="expense" name="Expense" fill="var(--muted-foreground)" opacity={0.45} radius={[3, 3, 0, 0]} maxBarSize={30} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="pt-2 border-t border-border/40 text-center">
        <Link href="/dashboard/reports" className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1">
          Detailed Income & Spending Trends <ArrowUpRight size={12} />
        </Link>
      </div>
    </div>
  );
}

/**
 * 5. Financial Intelligence / Insights Widget
 */
export function InsightsWidget({ 
  transactions = [] 
}: { 
  widget: WidgetConfig; 
  transactions: any[]; 
  categories?: any[]; 
}) {
  const { formatCurrency } = usePreferences();
  const insights = React.useMemo(() => {
    let incomeCents = 0;
    let expenseCents = 0;
    transactions.forEach(t => {
      if (t.type === "transfer" || Boolean(t.transferGroupId) || t.type?.startsWith("iou_")) return;
      if (t.type === "income") incomeCents += Math.abs(t.amount);
      else if (t.type === "expense") expenseCents += Math.abs(t.amount);
    });

    const savingsRate = incomeCents > 0 ? ((incomeCents - expenseCents) / incomeCents) * 100 : 0;

    if (incomeCents === 0 && expenseCents === 0) return [];

    return [
      {
        positive: savingsRate >= 20,
        text: savingsRate >= 20 
          ? `Healthy savings rate of ${savingsRate.toFixed(1)}% maintained across accounts.`
          : `Savings rate is currently ${savingsRate.toFixed(1)}%. Aim for 20%+ to build wealth faster.`
      },
      {
        positive: incomeCents > expenseCents,
        text: incomeCents > expenseCents
          ? `Positive cash flow: income exceeds spending by ${formatCurrency(incomeCents - expenseCents)}.`
          : `Expenses exceed income by ${formatCurrency(expenseCents - incomeCents)}. Review discretionary budget.`
      }
    ];
  }, [transactions, formatCurrency]);

  return (
    <div className="w-full h-full flex flex-col justify-between space-y-3">
      <Link href="/dashboard/reports" className="flex items-center justify-between pb-1 border-b border-border/50 group/fi cursor-pointer" title="View in Financial Reports">
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4 text-primary" />
          <h4 className="text-xs font-semibold uppercase tracking-wider text-primary group-hover/fi:underline">Financial Intelligence</h4>
        </div>
        <ArrowUpRight size={13} className="text-muted-foreground/40 group-hover/fi:text-primary transition-colors" />
      </Link>

      <div className="space-y-3 flex-1 overflow-y-auto hide-scrollbar">
        {insights.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground py-6">
            <p className="text-sm font-medium">No insights yet</p>
            <p className="text-xs mt-1">Add income and expenses to see financial intelligence.</p>
          </div>
        ) : insights.map((insight, i) => (
          <Link 
            key={i} 
            href="/dashboard/reports"
            className="flex gap-3 p-3 rounded-xl bg-accent/30 border border-border/50 hover:border-primary/50 hover:bg-accent/50 transition-all group cursor-pointer"
            title="Explore full analytics in Reports"
          >
            <div className={`mt-0.5 shrink-0 ${insight.positive ? "text-emerald-500" : "text-amber-500"}`}>
              {insight.positive ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
            </div>
            <p className="text-xs text-foreground leading-relaxed font-medium flex-1">
              {insight.text}
            </p>
            <ArrowUpRight size={13} className="text-muted-foreground/30 group-hover:text-primary shrink-0 transition-colors" />
          </Link>
        ))}
      </div>

      <div className="pt-2 border-t border-border/40 text-center">
        <Link href="/dashboard/reports" className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1">
          Explore Full Analytics <ArrowUpRight size={12} />
        </Link>
      </div>
    </div>
  );
}
