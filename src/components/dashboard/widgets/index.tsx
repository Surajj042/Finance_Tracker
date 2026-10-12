import React, { useState } from "react";
import Link from "next/link";
import { 
  AreaChart, Area, XAxis, YAxis, ResponsiveContainer, 
  Tooltip as RechartsTooltip, PieChart, Pie, Cell,
  BarChart, Bar, Legend, CartesianGrid
} from "recharts";
import { TrendingUp, Coffee, Tag, CreditCard, DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WidgetConfig } from "../types";
import { KpiCardsWidget, SingleKpiWidget } from "./kpi-cards";
import { TextWidget } from "./text-widget";
import { GoalCardWidget } from "./goal-widget";
import { 
  NetWorthWidget, 
  SavingsRateWidget, 
  CategoryBreakdownBarsWidget, 
  IncomeVsExpenseWidget, 
  InsightsWidget 
} from "./report-widgets";
import { 
  DividerWidget, 
  SectionHeaderWidget, 
  QuickLinksWidget, 
  MilestoneCountdownWidget 
} from "./creative-widgets";
import { 
  formatTransactionAmount, 
  getTransactionColors, 
  getTransactionCategoryName, 
  getTransactionIcon 
} from "@/lib/transaction-utils";

export { 
  KpiCardsWidget, 
  SingleKpiWidget, 
  TextWidget,
  GoalCardWidget,
  NetWorthWidget,
  SavingsRateWidget,
  CategoryBreakdownBarsWidget,
  IncomeVsExpenseWidget,
  InsightsWidget,
  DividerWidget,
  SectionHeaderWidget,
  QuickLinksWidget,
  MilestoneCountdownWidget
};

const iconMap: Record<string, any> = {
  Coffee, TrendingUp, Tag
};

export function CashFlowWidget({ widget, transactions }: { widget: WidgetConfig, transactions: any[] }) {
  const [timeframe, setTimeframe] = useState<'1M' | '6M' | '1Y'>('6M');

  const data = React.useMemo(() => {
    const now = new Date();
    let monthsToShow = 6;
    if (timeframe === '1M') monthsToShow = 1;
    if (timeframe === '1Y') monthsToShow = 12;

    const dataMap = new Map<string, { income: number; expense: number; total: number }>();

    // Seed months if 6M or 1Y
    if (monthsToShow > 1) {
      for (let i = monthsToShow - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const monthName = d.toLocaleString('default', { month: 'short' });
        dataMap.set(monthName, { income: 0, expense: 0, total: 0 });
      }
    }

    const cutoffDate = new Date();
    cutoffDate.setMonth(cutoffDate.getMonth() - monthsToShow);

    const relevant = [...transactions].filter(t => new Date(t.date) >= cutoffDate && t.type !== 'transfer');

    for (const t of relevant) {
      const d = new Date(t.date);
      const key = monthsToShow === 1 
        ? `${d.toLocaleString('default', { month: 'short' })} ${d.getDate()}`
        : d.toLocaleString('default', { month: 'short' });

      if (!dataMap.has(key)) dataMap.set(key, { income: 0, expense: 0, total: 0 });
      const entry = dataMap.get(key)!;
      const amt = Math.abs(t.amount) / 100;
      if (t.type === 'income') {
        entry.income += amt;
        entry.total += amt;
      } else if (t.type === 'expense') {
        entry.expense += amt;
        entry.total = Math.max(0, entry.total - amt);
      }
    }

    const result = Array.from(dataMap.entries()).map(([name, val]) => ({
      name,
      total: val.total > 0 ? val.total : val.income,
      income: val.income,
      expense: val.expense
    }));

    // If completely empty, show smooth placeholder progression like in design system preview
    if (result.length === 0 || result.every(r => r.total === 0)) {
      return [
        { name: "Jan", total: 1200 },
        { name: "Feb", total: 2100 },
        { name: "Mar", total: 1800 },
        { name: "Apr", total: 2400 },
        { name: "May", total: 2800 },
        { name: "Jun", total: 3200 },
      ];
    }

    return result;
  }, [transactions, timeframe]);

  return (
    <div className="w-full h-full flex flex-col justify-between">
      <div className="flex items-center justify-between pb-3">
        <p className="text-xs text-muted-foreground">Income vs Expenses over time</p>
        <div className="flex items-center gap-1 bg-background/80 border border-border rounded-lg p-0.5">
          {(['1M', '6M', '1Y'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setTimeframe(tab)}
              className={`text-xs px-2.5 py-1 rounded-md font-medium transition-colors ${
                timeframe === tab 
                  ? 'bg-card text-foreground shadow-xs' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="w-full flex-1 min-h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#2563FF" stopOpacity={0.35}/>
                <stop offset="95%" stopColor="#2563FF" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.4} />
            <XAxis 
              dataKey="name" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} 
              dy={10} 
            />
            <YAxis 
              axisLine={false} 
              tickLine={false} 
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} 
              tickFormatter={(val) => `$${val}`} 
            />
            <RechartsTooltip 
              contentStyle={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderRadius: '8px' }}
              itemStyle={{ color: 'var(--foreground)' }}
              cursor={{ stroke: '#2563FF', strokeWidth: 1, strokeDasharray: '4 4' }}
            />
            <Area 
              type="monotone" 
              dataKey="total" 
              stroke="#2563FF" 
              strokeWidth={2.5} 
              fillOpacity={1} 
              fill="url(#colorTotal)" 
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function CategorySpendingWidget({ widget, transactions, categories }: { widget: WidgetConfig, transactions: any[], categories: any[] }) {
  const data = React.useMemo(() => {
    const catMap = new Map<string, { value: number; color: string; name: string }>();
    let total = 0;
    for (const t of transactions) {
      if (t.type !== 'expense' || !t.categoryId) continue;
      const category = categories.find(c => c.id === t.categoryId);
      if (!category) continue;
      if (!catMap.has(category.id)) {
        catMap.set(category.id, { name: category.name, value: 0, color: category.color || "#A0AEC0" });
      }
      catMap.get(category.id)!.value += Math.abs(t.amount) / 100;
      total += Math.abs(t.amount) / 100;
    }
    return { 
      items: Array.from(catMap.values()).sort((a, b) => b.value - a.value).slice(0, 6),
      total 
    };
  }, [transactions, categories]);

  if (data.items.length === 0) {
    return <div className="flex items-center justify-center h-full text-muted-foreground">No expenses found</div>;
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto hide-scrollbar">
      <div className="relative mb-4 flex-shrink-0">
        <div className="h-[150px] w-[150px] mx-auto">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={data.items} cx="50%" cy="50%" innerRadius={50} outerRadius={70} dataKey="value">
                {data.items.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <p className="text-2xl font-medium font-numbers">${data.total.toLocaleString(undefined, {maximumFractionDigits: 0})}</p>
        </div>
      </div>
      <div className="space-y-3 flex-1">
        {data.items.map((cat, i) => (
          <div key={i} className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.color }}></div>
              <span className="text-xs font-medium">{cat.name}</span>
            </div>
            <span className="text-xs font-numbers text-muted-foreground">${cat.value.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RecentTransactionsWidget({ widget, transactions, categories }: { widget: WidgetConfig, transactions: any[], categories: any[] }) {
  const recent = React.useMemo(() => {
    const max = widget.settings?.maxItems || 4;
    return [...transactions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, max);
  }, [transactions, widget.settings?.maxItems]);

  return (
    <div className="w-full h-full flex flex-col justify-between">
      <div className="pb-3">
        <p className="text-xs text-muted-foreground">Latest transactions across accounts</p>
      </div>

      <div className="space-y-2.5 flex-1">
        {recent.map((tx) => {
          const colors = getTransactionColors(tx);
          const amountInfo = formatTransactionAmount(tx, { isMinorUnits: true });
          const categoryName = getTransactionCategoryName(tx, categories);
          const Icon = getTransactionIcon(tx, categories);
          const dateStr = new Date(tx.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

          return (
            <Link 
              key={tx.id} 
              href="/dashboard/transactions"
              className="flex items-center justify-between group/item cursor-pointer hover:bg-accent/40 p-2 -mx-2 rounded-xl transition-all duration-200"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center transition-all duration-300 group-hover/item:scale-105 shrink-0 ${colors.iconBg}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground line-clamp-1 group-hover/item:text-primary transition-colors">
                    {tx.merchant || 'Transaction'}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {categoryName} • {dateStr}
                  </p>
                </div>
              </div>
              <span className={`text-sm font-medium font-numbers shrink-0 pl-2 ${colors.text}`}>
                {amountInfo.formatted}
              </span>
            </Link>
          );
        })}

        {recent.length === 0 && (
          <div className="text-center text-muted-foreground py-8 text-sm">No recent transactions recorded</div>
        )}
      </div>

      <div className="pt-3 border-t border-border/50 mt-2">
        <Link href="/dashboard/transactions" className="w-full block">
          <Button variant="ghost" size="sm" className="w-full text-xs text-muted-foreground hover:text-foreground">
            View All Transactions
          </Button>
        </Link>
      </div>
    </div>
  );
}

export function GoalsWidget({ widget, goals }: { widget: WidgetConfig, goals: any[] }) {
  const activeGoals = React.useMemo(() => {
    return goals.filter(g => g.status !== 'completed' && g.currentAmount < g.targetAmount).slice(0, widget.settings?.maxItems || 3);
  }, [goals, widget.settings?.maxItems]);

  if (activeGoals.length === 0) {
    return <div className="flex items-center justify-center h-full text-muted-foreground">No active goals</div>;
  }

  return (
    <div className="w-full h-full overflow-y-auto hide-scrollbar space-y-4">
      {activeGoals.map((goal, i) => {
        const percent = goal.targetAmount > 0 ? Math.min((goal.currentAmount / goal.targetAmount) * 100, 100) : 0;
        return (
          <div key={i}>
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-sm font-medium">{goal.name}</span>
              <span className="text-xs font-numbers text-muted-foreground">
                ${(goal.currentAmount / 100).toLocaleString(undefined, {maximumFractionDigits:0})} / ${(goal.targetAmount / 100).toLocaleString(undefined, {maximumFractionDigits:0})}
              </span>
            </div>
            <div className="h-1.5 w-full bg-accent/50 rounded-full overflow-hidden">
              <div className="h-full bg-primary rounded-full transition-all duration-1000" style={{ width: `${percent}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SummaryWidget({ widget, accounts, transactions }: { widget: WidgetConfig, accounts: any[], transactions: any[] }) {
  const totalBalance = React.useMemo(() => {
    return accounts.filter(a => !a.isArchived).reduce((acc, a) => acc + (a.balance / 100), 0);
  }, [accounts]);

  let income = 0;
  let expense = 0;
  for (const t of transactions) {
    if (t.type === 'income') income += t.amount / 100;
    else if (t.type === 'expense') expense += Math.abs(t.amount) / 100;
  }
  const savingsRate = income > 0 ? ((income - expense) / income) * 100 : 0;

  return (
    <div className="flex flex-col xl:flex-row justify-between items-start xl:items-end gap-6 w-full h-full">
      <div>
        <h2 className="text-xs font-medium text-muted-foreground uppercase tracking-widest mb-2">Total Balance</h2>
        <h1 className="text-4xl md:text-5xl lg:text-6xl font-medium tracking-tighter font-numbers">
          ${totalBalance.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
        </h1>
      </div>
      
      <div className="flex w-full xl:w-auto gap-4 md:gap-8 overflow-x-auto hide-scrollbar">
          <div className="min-w-[90px]">
            <p className="text-[10px] md:text-xs text-muted-foreground uppercase tracking-widest mb-1">Income</p>
            <p className="text-xl md:text-2xl font-medium font-numbers">${income.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</p>
          </div>
          <div className="w-px bg-border shrink-0"></div>
          <div className="min-w-[90px]">
            <p className="text-[10px] md:text-xs text-muted-foreground uppercase tracking-widest mb-1">Expenses</p>
            <p className="text-xl md:text-2xl font-medium font-numbers">${expense.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}</p>
          </div>
          <div className="w-px bg-border shrink-0"></div>
          <div className="min-w-[90px]">
            <p className="text-[10px] md:text-xs text-muted-foreground uppercase tracking-widest mb-1">Savings Rate</p>
            <p className="text-xl md:text-2xl font-medium font-numbers text-primary">{savingsRate.toFixed(1)}%</p>
          </div>
      </div>
    </div>
  );
}

export function BarChartWidget({ widget, transactions }: { widget: WidgetConfig, transactions: any[] }) {
  const data = React.useMemo(() => {
    const dataMap = new Map<string, { income: number; expense: number }>();
    const sorted = [...transactions].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    
    for (const t of sorted) {
      if (t.type === 'transfer') continue;
      const d = new Date(t.date);
      const key = `${d.toLocaleString('default', { month: 'short' })} ${d.getDate()}`;
      if (!dataMap.has(key)) dataMap.set(key, { income: 0, expense: 0 });
      const entry = dataMap.get(key)!;
      if (t.type === 'income') entry.income += t.amount / 100;
      else if (t.type === 'expense') entry.expense += Math.abs(t.amount) / 100;
    }
    return Array.from(dataMap.entries()).map(([date, data]) => ({ date, ...data }));
  }, [transactions]);

  return (
    <div className="w-full h-full min-h-[250px] flex-1">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.5} />
          <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} dy={10} />
          <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} tickFormatter={(val) => `$${val}`} />
          <RechartsTooltip 
            contentStyle={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderRadius: '8px' }}
            itemStyle={{ color: 'var(--foreground)' }}
            cursor={{ fill: 'var(--accent)' }}
          />
          <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
          <Bar dataKey="income" name="Income" fill="#2563FF" radius={[4, 4, 0, 0]} maxBarSize={40} />
          <Bar dataKey="expense" name="Expense" fill="hsl(var(--muted-foreground))" opacity={0.5} radius={[4, 4, 0, 0]} maxBarSize={40} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PieChartWidget({ widget, transactions, categories }: { widget: WidgetConfig, transactions: any[], categories: any[] }) {
  const data = React.useMemo(() => {
    const catMap = new Map<string, { value: number; color: string; name: string }>();
    let total = 0;
    for (const t of transactions) {
      if (t.type !== 'expense' || !t.categoryId) continue;
      const category = categories.find(c => c.id === t.categoryId);
      if (!category) continue;
      if (!catMap.has(category.id)) {
        catMap.set(category.id, { name: category.name, value: 0, color: category.color || "#A0AEC0" });
      }
      catMap.get(category.id)!.value += Math.abs(t.amount) / 100;
      total += Math.abs(t.amount) / 100;
    }
    return { 
      items: Array.from(catMap.values()).sort((a, b) => b.value - a.value).slice(0, 6),
      total 
    };
  }, [transactions, categories]);

  if (data.items.length === 0) {
    return <div className="flex items-center justify-center h-full text-muted-foreground">No expenses found</div>;
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto hide-scrollbar">
      <div className="relative mb-4 flex-shrink-0">
        <div className="h-[200px] w-full mx-auto">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={data.items} cx="50%" cy="50%" outerRadius={80} dataKey="value" label={({name, percent}: any) => `${name} ${((percent || 0) * 100).toFixed(0)}%`}>
                {data.items.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

export function DonutChartWidget({ widget, transactions, categories }: { widget: WidgetConfig, transactions: any[], categories: any[] }) {
  return <CategorySpendingWidget widget={widget} transactions={transactions} categories={categories} />;
}
