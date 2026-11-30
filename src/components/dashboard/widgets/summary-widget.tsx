import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { WidgetConfig } from "../types";
import { Money } from "@/components/ui/money";

export function SummaryWidget({ 
  accounts, 
  transactions 
}: { 
  widget?: WidgetConfig; 
  accounts: any[]; 
  transactions: any[];
}) {
  const totalBalanceCents = React.useMemo(() => {
    return accounts.filter(a => !a.isArchived).reduce((acc, a) => {
      const t = a.type?.toLowerCase() || '';
      const isLiability = t.includes('credit') || t.includes('loan') || t.includes('liab');
      return acc + (isLiability ? -Math.abs(a.balance || 0) : (a.balance || 0));
    }, 0);
  }, [accounts]);

  let incomeCents = 0;
  let expenseCents = 0;
  for (const t of transactions) {
    if (t.type === 'transfer' || Boolean(t.transferGroupId) || t.type?.startsWith('iou_')) continue;
    if (t.type === 'income') incomeCents += Math.abs(t.amount);
    else if (t.type === 'expense') expenseCents += Math.abs(t.amount);
  }
  const savingsRate = incomeCents > 0 
    ? Math.max(0, Math.min(100, ((incomeCents - expenseCents) / incomeCents) * 100)) 
    : 0;

  return (
    <div className="flex flex-col xl:flex-row justify-between items-start xl:items-end gap-6 w-full h-full">
      <Link
        href="/dashboard/accounts"
        className="group cursor-pointer p-2 -m-2 rounded-xl hover:bg-accent/40 transition-all block"
        title="Manage accounts and view balances in detail"
      >
        <div className="flex items-center gap-1.5 mb-1.5">
          <h2 className="text-xs font-medium text-muted-foreground uppercase tracking-widest group-hover:text-primary transition-colors">
            Total Balance
          </h2>
          <ArrowUpRight size={13} className="text-muted-foreground/40 group-hover:text-primary group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
        </div>
        <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-medium tracking-tighter font-numbers break-words group-hover:text-primary transition-colors">
          <Money cents={totalBalanceCents} variant="display" />
        </h1>
      </Link>
      
      <div className="flex w-full xl:w-auto gap-4 md:gap-8 overflow-x-auto hide-scrollbar">
        <Link
          href="/dashboard/transactions"
          className="min-w-[90px] group cursor-pointer p-2 -m-2 rounded-xl hover:bg-accent/40 transition-all block"
          title="View income transactions in detail"
        >
          <div className="flex items-center gap-1 mb-1">
            <p className="text-[10px] md:text-xs text-muted-foreground uppercase tracking-widest group-hover:text-primary transition-colors">
              Income
            </p>
            <ArrowUpRight size={11} className="text-muted-foreground/30 group-hover:text-primary transition-colors" />
          </div>
          <p className="text-xl md:text-2xl font-medium font-numbers group-hover:text-primary transition-colors">
            <Money cents={incomeCents} variant="display" />
          </p>
        </Link>
        <div className="w-px bg-border shrink-0"></div>
        <Link
          href="/dashboard/transactions"
          className="min-w-[90px] group cursor-pointer p-2 -m-2 rounded-xl hover:bg-accent/40 transition-all block"
          title="View expense transactions in detail"
        >
          <div className="flex items-center gap-1 mb-1">
            <p className="text-[10px] md:text-xs text-muted-foreground uppercase tracking-widest group-hover:text-primary transition-colors">
              Expenses
            </p>
            <ArrowUpRight size={11} className="text-muted-foreground/30 group-hover:text-primary transition-colors" />
          </div>
          <p className="text-xl md:text-2xl font-medium font-numbers group-hover:text-primary transition-colors">
            <Money cents={expenseCents} variant="display" />
          </p>
        </Link>
        <div className="w-px bg-border shrink-0"></div>
        <Link
          href="/dashboard/reports"
          className="min-w-[90px] group cursor-pointer p-2 -m-2 rounded-xl hover:bg-accent/40 transition-all block"
          title="View savings rate in Financial Reports"
        >
          <div className="flex items-center gap-1 mb-1">
            <p className="text-[10px] md:text-xs text-muted-foreground uppercase tracking-widest group-hover:text-primary transition-colors">
              Savings Rate
            </p>
            <ArrowUpRight size={11} className="text-muted-foreground/30 group-hover:text-primary transition-colors" />
          </div>
          <p className="text-xl md:text-2xl font-medium font-numbers text-primary group-hover:underline">
            {savingsRate.toFixed(1)}%
          </p>
        </Link>
      </div>
    </div>
  );
}
