import React from "react";
import { ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { WidgetConfig } from "../types";
import { usePreferences } from "@/components/providers/preferences-provider";

export function CategorySpendingWidget({ 
  transactions, 
  categories 
}: { 
  widget?: WidgetConfig; 
  transactions: any[]; 
  categories: any[];
}) {
  const { formatCurrency } = usePreferences();
  const data = React.useMemo(() => {
    const catMap = new Map<string, { valueCents: number; color: string; name: string }>();
    let totalCents = 0;

    for (const t of transactions) {
      if (t.type !== 'expense' || !t.categoryId || Boolean(t.transferGroupId)) continue;
      const category = categories.find(c => c.id === t.categoryId);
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
    <div className="flex flex-col h-full overflow-y-auto hide-scrollbar">
      <div className="relative mb-4 flex-shrink-0">
        <div className="h-[150px] w-[150px] mx-auto">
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
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <p className="text-2xl font-medium font-numbers">{formatCurrency(data.totalCents)}</p>
        </div>
      </div>
      <div className="space-y-3 flex-1">
        {data.items.map((cat) => (
          <div key={cat.name} className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.color }}></div>
              <span className="text-xs font-medium">{cat.name}</span>
            </div>
            <span className="text-xs font-numbers text-muted-foreground">{formatCurrency(cat.valueCents)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
