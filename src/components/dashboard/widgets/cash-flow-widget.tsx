import React, { useState } from "react";
import { 
  AreaChart, Area, XAxis, YAxis, ResponsiveContainer, 
  Tooltip as RechartsTooltip, CartesianGrid
} from "recharts";
import { WidgetConfig } from "../types";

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
