"use client";

import React from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, CreditCard } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { 
  formatTransactionAmount, 
  getTransactionColors, 
  getTransactionCategoryName, 
  getTransactionIcon 
} from "@/lib/transaction-utils";
import { usePreferences } from "@/components/providers/preferences-provider";

interface TransactionTableProps {
  transactions: any[];
  categories: any[];
  searchQuery: string;
  onSelectTransaction: (tx: any) => void;
  /** Transaction ids the AI anomaly engine has flagged (Feature 3). */
  flaggedIds?: string[];
}

export function TransactionTable({
  transactions,
  categories,
  searchQuery,
  onSelectTransaction,
  flaggedIds = [],
}: TransactionTableProps) {
  const flagged = React.useMemo(() => new Set(flaggedIds), [flaggedIds]);
  const { preferences } = usePreferences();
  const formatOpts = {
    isMinorUnits: false,
    currency: preferences.currency,
    numberFormatting: preferences.numberFormatting,
    decimalPrecision: preferences.decimalPrecision,
  };

  return (
    <>
      <div className="hidden md:block bg-card/20 border border-border rounded-xl flex-1 overflow-hidden">
        <div className="overflow-auto h-full">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground uppercase tracking-widest bg-card sticky top-0 z-10">
              <tr>
                <th className="px-4 lg:px-4 lg:px-6 py-4 font-medium border-b border-border font-sans">Transaction</th>
                <th className="px-4 lg:px-4 lg:px-6 py-4 font-medium border-b border-border font-sans">Category</th>
                <th className="px-4 lg:px-4 lg:px-6 py-4 font-medium border-b border-border font-sans">Account</th>
                <th className="px-4 lg:px-4 lg:px-6 py-4 font-medium border-b border-border font-sans">Date</th>
                <th className="px-4 lg:px-4 lg:px-6 py-4 font-medium border-b border-border text-right font-sans">Amount</th>
              </tr>
            </thead>
            <tbody>
              <AnimatePresence>
                {transactions.map((tx, i) => {
                  const colors = getTransactionColors(tx);
                  const amountInfo = formatTransactionAmount(tx, formatOpts);
                  const categoryName = getTransactionCategoryName(tx, categories);
                  const Icon = getTransactionIcon(tx, categories);

                  return (
                    <motion.tr 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i, 8) * 0.02, duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      key={tx.id} 
                      onClick={() => onSelectTransaction(tx)}
                      className="border-b border-border/50 hover:bg-accent/40 transition-colors group/tx cursor-pointer"
                    >
                      <td className="px-4 lg:px-6 py-4 font-medium">
                        <div className="flex items-center gap-4">
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 group-hover/tx:scale-110 shrink-0 ${colors.iconBg}`}>
                            <Icon size={16} />
                          </div>
                          <div>
                            <p className="text-foreground flex items-center gap-1.5">
                              {tx.merchant || categoryName || 'Transaction'}
                              {flagged.has(tx.id) && (
                                <span title="Flagged as unusual by AI anomaly detection">
                                  <AlertTriangle size={13} className="text-amber-500 shrink-0" />
                                </span>
                              )}
                            </p>
                            {tx.notes && <p className="text-xs text-muted-foreground truncate max-w-[200px] mt-0.5">{tx.notes}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 lg:px-6 py-4 text-muted-foreground">
                        <Badge variant="outline" className={`font-normal text-xs ${colors.badge}`}>
                          {categoryName}
                        </Badge>
                      </td>
                      <td className="px-4 lg:px-6 py-4 text-muted-foreground">
                        <div className="flex items-center gap-2">
                          <CreditCard size={14} /> {tx.account}
                        </div>
                      </td>
                      <td className="px-4 lg:px-6 py-4 text-muted-foreground">
                        <p>{tx.date}</p>
                        <p className="text-xs opacity-70 mt-0.5">{tx.time}</p>
                      </td>
                      <td className={`px-4 lg:px-6 py-4 text-right font-medium font-numbers text-base ${colors.text}`}>
                        {amountInfo.formatted}
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
          {transactions.length === 0 && (
            <div className="p-12 flex flex-col items-center justify-center text-center text-muted-foreground">
              <Image src={searchQuery ? "/illustrations/empty-search.svg" : "/illustrations/empty-transactions.svg"} alt="No transactions" width={160} height={160} className="mb-4 opacity-80" />
              <p>{searchQuery ? "No results found for your search." : "No transactions found."}</p>
            </div>
          )}
        </div>
      </div>

      <div className="md:hidden space-y-4">
        <AnimatePresence>
          {transactions.map((tx, i) => {
            const colors = getTransactionColors(tx);
            const amountInfo = formatTransactionAmount(tx, formatOpts);
            const categoryName = getTransactionCategoryName(tx, categories);
            const Icon = getTransactionIcon(tx, categories);

            return (
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: Math.min(i, 8) * 0.02, duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                key={tx.id}
                onClick={() => onSelectTransaction(tx)}
                className="bg-card/30 border border-border rounded-xl p-4 flex items-center justify-between active:scale-[0.98] transition-transform cursor-pointer"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${colors.iconBg}`}>
                    <Icon size={20} />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <p className="font-medium text-foreground truncate">{tx.merchant || categoryName || 'Transaction'}</p>
                    <p className="text-sm text-muted-foreground truncate">{categoryName} • {tx.date}</p>
                  </div>
                </div>
                <div className={`text-right font-medium font-numbers pl-4 shrink-0 ${colors.text}`}>
                  {amountInfo.formatted}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
        {transactions.length === 0 && (
          <div className="p-8 flex flex-col items-center justify-center text-center text-muted-foreground">
            <Image src={searchQuery ? "/illustrations/empty-search.svg" : "/illustrations/empty-transactions.svg"} alt="No transactions" width={140} height={140} className="mb-4 opacity-80" />
            <p className="text-sm">{searchQuery ? "No results found for your search." : "No transactions found."}</p>
          </div>
        )}
      </div>
    </>
  );
}
