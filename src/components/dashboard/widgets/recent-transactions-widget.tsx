import React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { WidgetConfig } from "../types";
import { usePreferences } from "@/components/providers/preferences-provider";
import { Money } from "@/components/ui/money";
import { 
  formatTransactionAmount, 
  getTransactionColors, 
  getTransactionCategoryName, 
  getTransactionIcon 
} from "@/lib/transaction-utils";

export function RecentTransactionsWidget({ 
  widget, 
  transactions, 
  categories 
}: { 
  widget: WidgetConfig; 
  transactions: any[]; 
  categories: any[];
}) {
  const { preferences } = usePreferences();
  const formatOpts = React.useMemo(() => ({
    isMinorUnits: true,
    currency: preferences?.currency,
    numberFormatting: preferences?.numberFormatting,
    decimalPrecision: preferences?.decimalPrecision,
  }), [preferences?.currency, preferences?.numberFormatting, preferences?.decimalPrecision]);

  const recent = React.useMemo(() => {
    const max = widget.settings?.maxItems || 4;
    return [...transactions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, max);
  }, [transactions, widget.settings?.maxItems]);

  return (
    <div className="w-full h-full flex flex-col justify-between">
      <div className="pb-3">
        <p className="text-xs text-muted-foreground">Latest transactions across accounts</p>
      </div>

      <div className="space-y-2.5 flex-1">
        {recent.map((tx) => {
          const colors = getTransactionColors(tx);
          const amountInfo = formatTransactionAmount(tx, formatOpts);
          const categoryName = getTransactionCategoryName(tx, categories);
          const Icon = getTransactionIcon(tx, categories);
          const dateStr = new Date(tx.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

          return (
            <Link 
              key={tx.id} 
              href="/dashboard/transactions"
              className="flex items-center justify-between group/item cursor-pointer hover:bg-accent/40 p-2 -mx-2 rounded-xl transition-all duration-200"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center transition-all duration-300 group-hover/item:scale-105 shrink-0 ${colors.iconBg}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground line-clamp-1 group-hover/item:text-primary transition-colors">
                    {tx.merchant || 'Transaction'}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {categoryName} • {dateStr}
                  </p>
                </div>
              </div>
              <span className={`text-sm font-medium font-numbers shrink-0 pl-2 ${colors.text}`}>
                <Money
                  cents={amountInfo.cents}
                  sign={amountInfo.sign as "+" | "-"}
                  currency={formatOpts.currency || (tx as any)?.currency}
                  numberFormatting={formatOpts.numberFormatting}
                  decimalPrecision={formatOpts.decimalPrecision}
                  absolute
                />
              </span>
            </Link>
          );
        })}

        {recent.length === 0 && (
          <div className="text-center text-muted-foreground py-8 text-sm">No recent transactions recorded</div>
        )}
      </div>

      <div className="pt-3 border-t border-border/50 mt-2">
        <Link href="/dashboard/transactions" className="w-full block">
          <Button variant="ghost" size="sm" className="w-full text-xs text-muted-foreground hover:text-foreground">
            View All Transactions
          </Button>
        </Link>
      </div>
    </div>
  );
}
