import React from "react";
import { WidgetConfig } from "../types";
import { usePreferences } from "@/components/providers/preferences-provider";

export function SummaryWidget({ 
  accounts, 
  transactions 
}: { 
  widget?: WidgetConfig; 
  accounts: any[]; 
  transactions: any[];
}) {
  const { formatCurrency } = usePreferences();
  const totalBalanceCents = React.useMemo(() => {
    return accounts.filter(a => !a.isArchived).reduce((acc, a) => acc + a.balance, 0);
  }, [accounts]);

  let incomeCents = 0;
  let expenseCents = 0;
  for (const t of transactions) {
    if (t.type === 'transfer' || Boolean(t.transferGroupId)) continue;
    if (t.type === 'income') incomeCents += t.amount;
    else if (t.type === 'expense') expenseCents += Math.abs(t.amount);
  }
  const savingsRate = incomeCents > 0 
    ? Math.max(0, Math.min(100, ((incomeCents - expenseCents) / incomeCents) * 100)) 
    : 0;

  return (
    <div className="flex flex-col xl:flex-row justify-between items-start xl:items-end gap-6 w-full h-full">
      <div>
        <h2 className="text-xs font-medium text-muted-foreground uppercase tracking-widest mb-2">Total Balance</h2>
        <h1 className="text-4xl md:text-5xl lg:text-6xl font-medium tracking-tighter font-numbers">
          {formatCurrency(totalBalanceCents)}
        </h1>
      </div>
      
      <div className="flex w-full xl:w-auto gap-4 md:gap-8 overflow-x-auto hide-scrollbar">
        <div className="min-w-[90px]">
          <p className="text-[10px] md:text-xs text-muted-foreground uppercase tracking-widest mb-1">Income</p>
          <p className="text-xl md:text-2xl font-medium font-numbers">{formatCurrency(incomeCents)}</p>
        </div>
        <div className="w-px bg-border shrink-0"></div>
        <div className="min-w-[90px]">
          <p className="text-[10px] md:text-xs text-muted-foreground uppercase tracking-widest mb-1">Expenses</p>
          <p className="text-xl md:text-2xl font-medium font-numbers">{formatCurrency(expenseCents)}</p>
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
