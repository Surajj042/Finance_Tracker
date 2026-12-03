import React, { useState } from "react";
import Link from "next/link";
import {
  AreaChart, Area, XAxis, YAxis, ResponsiveContainer,
  Tooltip as RechartsTooltip, CartesianGrid
} from "recharts";
import { WidgetConfig } from "../types";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
import { formatCompactAxisTick } from "@/lib/currency";
import { buildDailySeries, buildMonthlySeries } from "./widget-utils";
import type { DashboardAggregates } from "@/types/finance";
import { cn } from "cn";

export function CashFlowWidget({ 
  transactions,
  aggregates,
  budgetCycle: propBudgetCycle,
}: { 
  widget?: WidgetConfig; 
  transactions: any[]; 
  aggregates?: DashboardAggregates | null;
  budgetCycle?: Partial<import("@/lib/budget-cycle").BudgetCycleConfig> | null;
}) {
  const { currencySymbol, formatCurrency, budgetCycle: ctxBudgetCycle } = usePreferences();
  const budgetCycle = propBudgetCycle ?? ctxBudgetCycle;
  const { isPrivacyMode, settings: privacySettings } = usePrivacy();
  const [timeframe, setTimeframe] = useState<'1M' | '6M' | '1Y'>('6M');

  const data = React.useMemo(() => {
    const buckets = timeframe === '1M'
      ? buildDailySeries(transactions, aggregates, 30)
      : buildMonthlySeries(transactions, aggregates, timeframe === '1Y' ? 12 : 6, new Date(), timeframe === '1Y', budgetCycle)
          .map((m) => ({ ...m, name: m.monthName }));

    return buckets.map(val => {
      const income = val.incomeCents / 100;
      const expense = val.expenseCents / 100;
      return {
        name: val.name,
        total: (val.incomeCents - val.expenseCents) / 100,
        income,
        expense
      };
    });
  }, [timeframe, transactions, aggregates, budgetCycle]);

  return (
    <div className="flex flex-col h-full justify-between">
      {/* No internal title — WidgetWrapper already renders the widget title
          (it was duplicated before). Subtitle + timeframe toggle remain. */}
      <div className="flex flex-col gap-2 pb-2 border-b border-border/50 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/dashboard/reports" className="group/cf cursor-pointer min-w-0" title="View in Financial Reports">
          <p className="text-xs text-muted-foreground truncate">Net cash generated over time</p>
        </Link>
        <div className="flex items-center gap-2 lg:gap-1 bg-accent/30 p-0.5 rounded-lg border border-border/40 shrink-0 self-end sm:self-auto">
          {(['1M', '6M', '1Y'] as const).map(tf => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`max-lg:min-w-[44px] px-2.5 lg:px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors ${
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
        {data.every(d => d.income === 0 && d.expense === 0) ? (
          <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground">
            <p className="text-sm font-medium">No cash flow recorded</p>
            <p className="text-xs mt-1">Income and expenses for this period will appear here.</p>
          </div>
        ) : (
        <div className={cn("h-full w-full transition-[filter,opacity] duration-200 motion-reduce:transition-none", isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none")}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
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
              width={isPrivacyMode ? 8 : 54}
              tick={isPrivacyMode ? false : { fontSize: 11, fill: "currentColor" }} 
              className="text-muted-foreground"
              tickFormatter={(v) => isPrivacyMode ? "" : formatCompactAxisTick(Number(v || 0), currencySymbol)}
            />
            {!isPrivacyMode && (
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
            )}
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
        )}
      </div>
    </div>
  );
}
