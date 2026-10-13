import React from "react";
import { ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { WidgetConfig } from "../types";

export function CategorySpendingWidget({ 
  widget, 
  transactions, 
  categories 
}: { 
  widget?: WidgetConfig; 
  transactions: any[]; 
  categories: any[];
}) {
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
