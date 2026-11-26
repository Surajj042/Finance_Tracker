import React from "react";
import Link from "next/link";
import { ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { WidgetConfig } from "../types";
import { usePrivacy } from "@/hooks/use-privacy";
import { Money } from "@/components/ui/money";
import { cn } from "cn";

export function CategorySpendingWidget({ 
  transactions, 
  categories 
}: { 
  widget?: WidgetConfig; 
  transactions: any[]; 
  categories: any[];
}) {
  const { isPrivacyMode, settings: privacySettings } = usePrivacy();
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

    const items = Array.from(catMap.values())
      .sort((a, b) => b.valueCents - a.valueCents)
      .slice(0, 6)
      .map(item => ({
        name: item.name,
        color: item.color,
        value: item.valueCents / 100,
        valueCents: item.valueCents
      }));

    return { 
      items, 
      total: totalCents / 100,
      totalCents
    };
  }, [transactions, categories]);

  if (data.items.length === 0) {
    return <div className="flex items-center justify-center h-full text-muted-foreground">No expenses found</div>;
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto hide-scrollbar justify-between">
      <div>
        <Link href="/dashboard/budgets" className="block relative mb-4 flex-shrink-0 group cursor-pointer" title="View in Budgets">
          <div className={cn("h-[150px] w-[150px] mx-auto transition-[filter,opacity] duration-200 motion-reduce:transition-none", isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none")}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.items} cx="50%" cy="50%" innerRadius={50} outerRadius={70} dataKey="value">
                  {data.items.map((entry) => (
                    <Cell key={`cell-${entry.name}`} fill={entry.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <p className="text-2xl font-medium font-numbers group-hover:text-primary transition-colors"><Money cents={data.totalCents} variant="display" /></p>
            <span className="text-[10px] text-muted-foreground group-hover:text-primary transition-colors flex items-center gap-0.5">
              Budgets <ArrowUpRight size={10} />
            </span>
          </div>
        </Link>
        <div className="space-y-2 flex-1">
          {data.items.map((cat) => (
            <Link 
              key={cat.name} 
              href="/dashboard/budgets"
              className="flex items-center justify-between p-1.5 -mx-1.5 rounded-lg hover:bg-accent/40 transition-colors group/row cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }}></div>
                <span className="text-xs font-medium truncate group-hover/row:text-primary transition-colors">{cat.name}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-xs font-numbers text-muted-foreground"><Money cents={cat.valueCents} /></span>
                <ChevronRight size={11} className="text-muted-foreground/40 group-hover/row:text-primary transition-colors" />
              </div>
            </Link>
          ))}
        </div>
      </div>

      <div className="pt-2 border-t border-border/40 mt-3 text-center">
        <Link href="/dashboard/budgets" className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-1">
          Manage Category Budgets <ArrowUpRight size={12} />
        </Link>
      </div>
    </div>
  );
}
