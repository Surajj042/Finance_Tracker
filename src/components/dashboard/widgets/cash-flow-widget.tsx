import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { 
  AreaChart, Area, XAxis, YAxis, ResponsiveContainer, 
  Tooltip as RechartsTooltip, CartesianGrid
} from "recharts";
import { WidgetConfig } from "../types";
import { usePreferences } from "@/components/providers/preferences-provider";

export function CashFlowWidget({ 
  transactions 
}: { 
  widget?: WidgetConfig; 
  transactions: any[]; 
}) {
  const { currencySymbol, formatCurrency } = usePreferences();
  const [timeframe, setTimeframe] = useState<'1M' | '6M' | '1Y'>('6M');

  const data = React.useMemo(() => {
    const now = new Date();
    let monthsToShow = 6;
    if (timeframe === '1M') monthsToShow = 1;
    if (timeframe === '1Y') monthsToShow = 12;

    interface CashFlowEntry {
      key: string;
      name: string;
      incomeCents: number;
      expenseCents: number;
    }

    const entries: CashFlowEntry[] = [];

    // Seed historical chronological buckets
    if (monthsToShow > 1) {
      for (let i = monthsToShow - 1; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const name = monthsToShow === 12 && d.getFullYear() !== now.getFullYear()
          ? `${d.toLocaleString('default', { month: 'short' })} '${String(d.getFullYear()).slice(-2)}`
          : d.toLocaleString('default', { month: 'short' });
        const key = `${d.getFullYear()}-${d.getMonth()}`;
        entries.push({ key, name, incomeCents: 0, expenseCents: 0 });
      }
    }

    const cutoffDate = new Date();
    cutoffDate.setMonth(cutoffDate.getMonth() - monthsToShow);

    const relevant = [...transactions].filter(t => new Date(t.date) >= cutoffDate && t.type !== 'transfer' && !t.transferGroupId);

    for (const t of relevant) {
      const d = new Date(t.date);
      const key = monthsToShow === 1 
        ? `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`
        : `${d.getUTCFullYear()}-${d.getUTCMonth()}`;

      let entry = entries.find(e => e.key === key);
      if (!entry) {
        const name = monthsToShow === 1 
          ? `${d.toLocaleString('default', { month: 'short', timeZone: 'UTC' })} ${d.getUTCDate()}`
          : d.toLocaleString('default', { month: 'short', timeZone: 'UTC' });
        entry = { key, name, incomeCents: 0, expenseCents: 0 };
        entries.push(entry);
      }

      const amtCents = Math.abs(t.amount);
      if (t.type === 'income') {
        entry.incomeCents += amtCents;
      } else if (t.type === 'expense') {
        entry.expenseCents += amtCents;
      }
    }

    const result = entries.map(val => {
      const income = val.incomeCents / 100;
      const expense = val.expenseCents / 100;
      const net = (val.incomeCents - val.expenseCents) / 100;
      return {
        name: val.name,
        total: net,
        income,
        expense
      };
    });

    // If completely empty, show smooth placeholder progression like in design system preview
    if (result.length === 0 || result.every(r => r.income === 0 && r.expense === 0)) {
      return [
        { name: "Jan", total: 1200, income: 1500, expense: 300 },
        { name: "Feb", total: 2100, income: 2600, expense: 500 },
        { name: "Mar", total: 1800, income: 2400, expense: 600 },
        { name: "Apr", total: 2400, income: 3000, expense: 600 },
        { name: "May", total: 2800, income: 3500, expense: 700 },
        { name: "Jun", total: 3200, income: 4000, expense: 800 }
      ];
    }

    return result;
  }, [timeframe, transactions]);

  return (
    <div className="flex flex-col h-full justify-between">
      <div className="flex items-center justify-between pb-2 border-b border-border/50">
        <Link href="/dashboard/reports" className="group/cf cursor-pointer" title="View in Financial Reports">
          <h4 className="text-sm font-semibold tracking-tight text-foreground group-hover/cf:text-primary transition-colors flex items-center gap-1">
            Cash Flow <ArrowUpRight size={13} className="text-muted-foreground/40 group-hover/cf:text-primary group-hover/cf:translate-x-0.5 group-hover/cf:-translate-y-0.5 transition-all" />
          </h4>
          <p className="text-xs text-muted-foreground">Net cash generated over time</p>
        </Link>
        <div className="flex items-center gap-1 bg-accent/30 p-0.5 rounded-lg border border-border/40">
          {(['1M', '6M', '1Y'] as const).map(tf => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors ${
                timeframe === tf 
                  ? 'bg-background text-foreground shadow-xs font-semibold' 
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      <div className="w-full flex-1 min-h-[160px] pt-3">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="cashFlowGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10B981" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#10B981" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="currentColor" className="text-border/40" />
            <XAxis 
              dataKey="name" 
              axisLine={false} 
              tickLine={false} 
              tick={{ fontSize: 11, fill: "currentColor" }} 
              className="text-muted-foreground"
            />
            <YAxis 
              axisLine={false} 
              tickLine={false} 
              tick={{ fontSize: 11, fill: "currentColor" }} 
              className="text-muted-foreground"
              tickFormatter={(v) => `${currencySymbol}${v}`}
            />
            <RechartsTooltip 
              contentStyle={{ 
                backgroundColor: "var(--card)", 
                borderColor: "var(--border)",
                borderRadius: "8px",
                fontSize: "12px",
                boxShadow: "0 4px 12px rgba(0,0,0,0.1)"
              }}
              formatter={(value: any, name: any) => [
                formatCurrency(Math.round(Number(value || 0) * 100)),
                name === 'total' ? 'Net Cash Flow' : name === 'income' ? 'Income' : 'Expense'
              ]}
            />
            <Area 
              type="monotone" 
              dataKey="total" 
              stroke="#10B981" 
              strokeWidth={2} 
              fillOpacity={1} 
              fill="url(#cashFlowGrad)" 
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
