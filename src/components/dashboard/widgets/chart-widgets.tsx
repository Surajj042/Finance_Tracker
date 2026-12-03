import React from "react";
import Link from "next/link";
import {
  BarChart, Bar, XAxis, YAxis, ResponsiveContainer,
  Tooltip as RechartsTooltip, PieChart, Pie, Cell,
  Legend, CartesianGrid
} from "recharts";
import { ArrowUpRight } from "lucide-react";
import { WidgetConfig } from "../types";
import { CategorySpendingWidget } from "./category-spending-widget";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
import { formatCompactAxisTick } from "@/lib/currency";
import { cn } from "cn";

/** Match Tailwind's sm breakpoint — used to simplify chart chrome on phones. */
function useIsCompactViewport() {
  const [isCompact, setIsCompact] = React.useState(false);
  React.useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setIsCompact(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return isCompact;
}

export function BarChartWidget({ 
  transactions 
}: { 
  widget?: WidgetConfig; 
  transactions: any[]; 
}) {
  const { currencySymbol, formatCurrency } = usePreferences();
  const { isPrivacyMode, settings: privacySettings } = usePrivacy();
  const data = React.useMemo(() => {
    const dataMap = new Map<string, { label: string; incomeCents: number; expenseCents: number }>();
    const sorted = [...transactions].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    
    for (const t of sorted) {
      if (t.type === 'transfer' || Boolean(t.transferGroupId) || t.type?.startsWith('iou_')) continue;
      const d = new Date(t.date);
      if (isNaN(d.getTime())) continue;
      // Full ISO date keeps same-day transactions from different years apart.
      const key = d.toISOString().slice(0, 10);
      if (!dataMap.has(key)) {
        dataMap.set(key, {
          label: `${d.toLocaleString('default', { month: 'short', timeZone: 'UTC' })} ${d.getUTCDate()}`,
          incomeCents: 0,
          expenseCents: 0,
        });
      }
      const entry = dataMap.get(key)!;
      if (t.type === 'income') entry.incomeCents += Math.abs(t.amount);
      else if (t.type === 'expense') entry.expenseCents += Math.abs(t.amount);
    }
    return Array.from(dataMap.values()).map((d) => ({ 
      date: d.label, 
      income: d.incomeCents / 100, 
      expense: d.expenseCents / 100 
    }));
  }, [transactions]);

  const isCompact = useIsCompactViewport();

  return (
    <div className="w-full h-full min-h-[250px] flex flex-col justify-between">
      <div className={cn("flex-1 w-full min-h-[190px] transition-[filter,opacity] duration-200 motion-reduce:transition-none", isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none")}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.5} />
            <XAxis
              dataKey="date"
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
              tick={{ fill: 'var(--muted-foreground)', fontSize: isCompact ? 10 : 12 }}
              dy={10}
            />
            <YAxis axisLine={false} tickLine={false} width={isPrivacyMode ? 8 : isCompact ? 48 : 56} tick={isPrivacyMode ? false : { fill: 'var(--muted-foreground)', fontSize: isCompact ? 10 : 12 }} tickFormatter={(val) => isPrivacyMode ? "" : formatCompactAxisTick(Number(val || 0), currencySymbol)} />
            {!isPrivacyMode && (
              <RechartsTooltip 
                contentStyle={{ backgroundColor: 'var(--card)', borderColor: 'var(--border)', borderRadius: '8px' }}
                itemStyle={{ color: 'var(--foreground)' }}
                cursor={{ fill: 'var(--accent)' }}
                formatter={(value: any, name: any) => [
                  formatCurrency(Math.round(Number(value || 0) * 100)),
                  name === 'income' ? 'Income' : name === 'expense' ? 'Expense' : name
                ]}
              />
            )}
            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
            <Bar dataKey="income" name="Income" fill="var(--chart-1, #5B8CFF)" radius={[4, 4, 0, 0]} maxBarSize={40} />
            <Bar dataKey="expense" name="Expense" fill="var(--muted-foreground)" opacity={0.5} radius={[4, 4, 0, 0]} maxBarSize={40} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="pt-2 border-t border-border/40 text-center mt-2">
        <Link href="/dashboard/reports" className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1">
          Detailed Analytics <ArrowUpRight size={12} />
        </Link>
      </div>
    </div>
  );
}

export function PieChartWidget({ 
  transactions, 
  categories 
}: { 
  widget?: WidgetConfig; 
  transactions: any[]; 
  categories: any[];
}) {
  const data = React.useMemo(() => {
    const catMap = new Map<string, { valueCents: number; color: string; name: string }>();
    let totalCents = 0;
    for (const t of transactions) {
      const categoryId = t.categoryId || t.category_id;
      const transferGroupId = t.transferGroupId || t.transfer_group_id;
      if (t.type !== 'expense' || !categoryId || Boolean(transferGroupId)) continue;
      const category = categories.find(c => c.id === categoryId);
      if (!category) continue;
      if (!catMap.has(category.id)) {
        catMap.set(category.id, { name: category.name, valueCents: 0, color: category.color || "#A0AEC0" });
      }
      const amtCents = Math.abs(t.amount);
      catMap.get(category.id)!.valueCents += amtCents;
      totalCents += amtCents;
    }
    return { 
      items: Array.from(catMap.values())
        .sort((a, b) => b.valueCents - a.valueCents)
        .slice(0, 6)
        .map(item => ({
          name: item.name,
          color: item.color,
          value: item.valueCents / 100
        })),
      total: totalCents / 100 
    };
  }, [transactions, categories]);

  const isCompact = useIsCompactViewport();
  const { isPrivacyMode, settings: privacySettings } = usePrivacy();

  if (data.items.length === 0) {
    return <div className="flex items-center justify-center h-full text-muted-foreground">No expenses found</div>;
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto hide-scrollbar justify-between">
      <div className="relative mb-2 flex-shrink-0">
        <div className={cn("h-[180px] w-full mx-auto transition-[filter,opacity] duration-200 motion-reduce:transition-none", isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none")}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              {/* Full "name %" labels clip on narrow cards — phones get short % labels */}
              <Pie
                data={data.items}
                cx="50%"
                cy="50%"
                outerRadius={isCompact ? 62 : 75}
                dataKey="value"
                label={isCompact
                  ? ({ percent }: any) => `${((percent || 0) * 100).toFixed(0)}%`
                  : ({ name, percent }: any) => `${name} ${((percent || 0) * 100).toFixed(0)}%`}
                labelLine={isCompact ? false : undefined}
              >
                {data.items.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="pt-2 border-t border-border/40 text-center">
        <Link href="/dashboard/reports" className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1">
          Detailed Analytics <ArrowUpRight size={12} />
        </Link>
      </div>
    </div>
  );
}

export function DonutChartWidget({ 
  widget, 
  transactions, 
  categories 
}: { 
  widget?: WidgetConfig; 
  transactions: any[]; 
  categories: any[];
}) {
  return <CategorySpendingWidget widget={widget} transactions={transactions} categories={categories} />;
}
