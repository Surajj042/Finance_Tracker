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

/**
 * 1. Net Worth History Widget (Image 1 Bottom-Left)
 */
export function NetWorthWidget({ 
  accounts = [], 
  transactions = [] 
}: { 
  widget: WidgetConfig; 
  accounts: any[]; 
  transactions: any[]; 
}) {
  const { formatCurrency, currencySymbol } = usePreferences();
  const currentNetWorthCents = React.useMemo(() => {
    return accounts.filter(a => !a.isArchived).reduce((acc, a) => acc + (a.balance || 0), 0);
  }, [accounts]);

  const yearlyData = React.useMemo(() => {
    const months: any[] = [];
    const now = new Date();

    for (let i = 11; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      months.push({
        year: d.getUTCFullYear(),
        month: d.getUTCMonth(),
        monthName: d.toLocaleString("default", { month: "short", timeZone: "UTC" }),
        incomeCents: 0,
        expenseCents: 0,
        income: 0,
        expense: 0,
        netWorth: 0
      });
    }

    transactions.forEach(t => {
      if (t.type === "transfer" || Boolean(t.transferGroupId)) return;
      const d = new Date(t.date);
      const m = months.find(item => item.year === d.getUTCFullYear() && item.month === d.getUTCMonth());
      if (m) {
        if (t.type === "income") {
          m.incomeCents += Math.abs(t.amount);
          m.income = m.incomeCents / 100;
        } else if (t.type === "expense") {
          m.expenseCents += Math.abs(t.amount);
          m.expense = m.expenseCents / 100;
        }
      }
    });

    let runningNWCents = currentNetWorthCents;
    for (let i = 11; i >= 0; i--) {
      const m = months[i];
      m.netWorth = runningNWCents / 100;
      runningNWCents -= (m.incomeCents - m.expenseCents);
    }

    return months;
  }, [transactions, currentNetWorthCents]);

  return (
    <div className="w-full h-full flex flex-col justify-between">
      <div className="pb-2">
        <Link href="/dashboard/reports" className="group inline-block cursor-pointer" title="View Net Worth Report">
          <p className="text-2xl sm:text-3xl font-medium font-numbers tracking-tight text-foreground group-hover:text-primary transition-colors flex items-center gap-1.5">
            {formatCurrency(currentNetWorthCents)}
            <ArrowUpRight size={16} className="opacity-0 group-hover:opacity-100 transition-opacity text-primary" />
          </p>
          <p className="text-[11px] text-muted-foreground uppercase tracking-widest mt-0.5 font-medium group-hover:text-foreground transition-colors">
            Current Net Worth
          </p>
        </Link>
      </div>

      <div className="w-full flex-1 min-h-[180px]">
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
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} 
              tickFormatter={(val) => `${currencySymbol}${Math.round(val / 1000)}k`} 
            />
            <RechartsTooltip 
              contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px" }}
              itemStyle={{ color: "var(--foreground)" }}
              formatter={(value: any) => [formatCurrency(Math.round(Number(value) * 100)), "Net Worth"]}
            />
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
  transactions = [] 
}: { 
  widget: WidgetConfig; 
  transactions: any[]; 
}) {
  const { currentRate, yearlyData } = React.useMemo(() => {
    const months: any[] = [];
    const now = new Date();

    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        year: d.getFullYear(),
        month: d.getMonth(),
        monthName: d.toLocaleString("default", { month: "short" }),
        income: 0,
        expense: 0,
        savingsRate: 0
      });
    }

    transactions.forEach(t => {
      if (t.type === "transfer") return;
      const d = new Date(t.date);
      const m = months.find(item => item.year === d.getFullYear() && item.month === d.getMonth());
      if (m) {
        if (t.type === "income" || t.amount > 0) m.income += Math.abs(t.amount) / 100;
        else m.expense += Math.abs(t.amount) / 100;
      }
    });

    months.forEach(m => {
      m.savingsRate = m.income > 0 ? Math.max(0, Math.min(100, ((m.income - m.expense) / m.income) * 100)) : 0;
    });

    const latest = months[11]?.savingsRate || 0;
    return { currentRate: latest, yearlyData: months };
  }, [transactions]);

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

      <div className="w-full flex-1 min-h-[180px]">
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
  const { formatCurrency } = usePreferences();
  const breakdown = React.useMemo(() => {
    const map = new Map<string, number>();
    let totalCents = 0;

    transactions.forEach(t => {
      if (t.type === "transfer" || Boolean(t.transferGroupId) || t.type !== "expense") return;
      const cat = categories.find(c => c.id === t.categoryId);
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
            <div className="flex justify-between items-baseline text-sm">
              <span className="font-medium text-foreground group-hover:text-primary transition-colors flex items-center gap-1">
                {item.name}
                <ArrowUpRight size={11} className="opacity-0 group-hover:opacity-100 transition-opacity" />
              </span>
              <div className="flex items-center gap-2 font-numbers">
                <span className="font-semibold text-foreground">
                  {formatCurrency(item.amountCents)}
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
  transactions = [] 
}: { 
  widget: WidgetConfig; 
  transactions: any[]; 
}) {
  const { formatCurrency, currencySymbol } = usePreferences();
  const data = React.useMemo(() => {
    const months: any[] = [];
    const now = new Date();

    for (let i = 11; i >= 0; i--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      months.push({
        year: d.getUTCFullYear(),
        month: d.getUTCMonth(),
        monthName: d.toLocaleString("default", { month: "short", timeZone: "UTC" }),
        incomeCents: 0,
        expenseCents: 0,
        income: 0,
        expense: 0
      });
    }

    transactions.forEach(t => {
      if (t.type === "transfer" || Boolean(t.transferGroupId)) return;
      const d = new Date(t.date);
      const m = months.find(item => item.year === d.getUTCFullYear() && item.month === d.getUTCMonth());
      if (m) {
        if (t.type === "income") {
          m.incomeCents += Math.abs(t.amount);
          m.income = m.incomeCents / 100;
        } else if (t.type === "expense") {
          m.expenseCents += Math.abs(t.amount);
          m.expense = m.expenseCents / 100;
        }
      }
    });

    return months;
  }, [transactions]);

  return (
    <div className="w-full h-full flex flex-col justify-between">
      <div className="w-full flex-1 min-h-[220px]">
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
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} 
              tickFormatter={(val) => `${currencySymbol}${Math.round(val / 1000)}k`} 
            />
            <RechartsTooltip 
              contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px" }}
              itemStyle={{ color: "var(--foreground)" }}
              formatter={(value: any, name: any) => [formatCurrency(Math.round(Number(value) * 100)), name === 'income' ? 'Income' : 'Expense']}
            />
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
      if (t.type === "transfer" || Boolean(t.transferGroupId)) return;
      if (t.type === "income") incomeCents += Math.abs(t.amount);
      else if (t.type === "expense") expenseCents += Math.abs(t.amount);
    });

    const savingsRate = incomeCents > 0 ? ((incomeCents - expenseCents) / incomeCents) * 100 : 0;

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
        {insights.map((insight, i) => (
          <Link 
            key={i} 
            href="/dashboard/reports"
            className="flex gap-3 p-3 rounded-xl bg-accent/30 border border-border/50 hover:border-primary/50 hover:bg-accent/50 transition-all group cursor-pointer"
            title="Explore full analytics in Reports"
          >
            <div className={`mt-0.5 shrink-0 ${insight.positive ? "text-emerald-500" : "text-amber-500"}`}>
              {insight.positive ? <TrendingDown size={16} /> : <TrendingUp size={16} />}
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
