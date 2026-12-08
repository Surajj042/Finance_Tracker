"use client";

import React from "react";
import { parseISO } from "date-fns";
import { RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Money } from "@/components/ui/money";
import { usePreferences } from "@/components/providers/preferences-provider";
import { toLocalDateString } from "@/lib/budget-cycle";

interface RecurringTransactionsGridProps {
  recurringTransactions: any[];
  categories: any[];
  onSelectRecurring: (rt: any) => void;
}

function formatNextDueDate(raw: Date | string | null | undefined, timezone?: string): string {
  if (!raw) return "";
  try {
    return parseISO(toLocalDateString(raw, timezone)).toLocaleDateString();
  } catch {
    return "";
  }
}

export function RecurringTransactionsGrid({
  recurringTransactions,
  categories,
  onSelectRecurring,
}: RecurringTransactionsGridProps) {
  const { timezone } = usePreferences();

  return (
    <div className="bg-card/20 border border-border rounded-xl flex-1 overflow-hidden p-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {recurringTransactions.map(rt => {
          const cName = categories.find(c => c.id === rt.categoryId)?.name || 'Uncategorized';
          const isIncome = rt.type === 'income';
          return (
            <div 
              key={rt.id} 
              onClick={() => onSelectRecurring(rt)} 
              className="bg-background border border-border rounded-xl p-5 hover:border-primary/50 transition-colors cursor-pointer group relative"
            >
              <div className="flex justify-between items-start mb-4">
                <div className="w-10 h-10 rounded-full bg-accent text-muted-foreground flex items-center justify-center group-hover:text-primary group-hover:bg-primary/10 transition-colors">
                  <RefreshCw size={18} />
                </div>
                <Badge variant="outline" className={rt.status === 'active' ? 'text-emerald-500 border-emerald-500/30 bg-emerald-500/5' : 'text-muted-foreground'}>
                  {rt.status}
                </Badge>
              </div>
              <h3 className="font-medium text-lg truncate mb-1">{rt.merchant}</h3>
              <p className="text-xs text-muted-foreground mb-4">{cName} • {rt.frequency}</p>
              <div className="flex items-end justify-between mt-auto">
                <div>
                  <p className="text-xs text-muted-foreground">Next payment</p>
                  <p className="text-sm">{formatNextDueDate(rt.nextDate, timezone)}</p>
                </div>
                <p className={`font-medium font-numbers text-lg ${isIncome ? 'text-emerald-500' : ''}`}>
                  <Money cents={rt.amount} absolute sign={isIncome ? "+" : "-"} />
                </p>
              </div>
            </div>
          );
        })}
        {recurringTransactions.length === 0 && (
          <div className="col-span-full p-12 text-center text-muted-foreground">
            No recurring transactions set up yet.
          </div>
        )}
      </div>
    </div>
  );
}
