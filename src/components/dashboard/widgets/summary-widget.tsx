import React from "react";
import { WidgetConfig } from "../types";

export function SummaryWidget({ 
  widget, 
  accounts, 
  transactions 
}: { 
  widget?: WidgetConfig; 
  accounts: any[]; 
  transactions: any[];
}) {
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
