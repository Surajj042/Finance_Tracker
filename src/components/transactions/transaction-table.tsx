"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, Check, CreditCard, Edit2, Minus, MoreHorizontal, Users, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { 
  formatTransactionAmount, 
  getTransactionColors, 
  getTransactionCategoryName, 
  getTransactionIcon 
} from "@/lib/transaction-utils";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
import { Money } from "@/components/ui/money";
import { redactMonetaryText } from "@/lib/currency";

const HOLD_DURATION_MS = 450;
const MOVE_THRESHOLD_PX = 8;

interface TransactionTableProps {
  transactions: any[];
  categories: any[];
  searchQuery: string;
  onSelectTransaction: (tx: any) => void;
  /** Transaction ids the AI anomaly engine has flagged (Feature 3). */
  flaggedIds?: string[];
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
  onToggleSelectAll?: () => void;
  onMakePreset?: (tx: any) => void;
  onSplitToIou?: (tx: any) => void;
}

export function TransactionTable({
  transactions,
  categories,
  searchQuery,
  onSelectTransaction,
  flaggedIds = [],
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onMakePreset,
  onSplitToIou,
}: TransactionTableProps) {
  const flagged = React.useMemo(() => new Set(flaggedIds), [flaggedIds]);
  const { preferences } = usePreferences();
  const { isPrivacyMode } = usePrivacy();
  const formatOpts = {
    isMinorUnits: false,
    currency: preferences.currency,
    numberFormatting: preferences.numberFormatting,
    decimalPrecision: preferences.decimalPrecision,
  };

  const isSelectionMode = Boolean(selectedIds && selectedIds.size > 0);
  const allSelected =
    isSelectionMode &&
    transactions.length > 0 &&
    transactions.every((tx) => selectedIds!.has(tx.id));
  const someSelected =
    isSelectionMode && !allSelected && transactions.some((tx) => selectedIds!.has(tx.id));

  const [holdingId, setHoldingId] = useState<string | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);

  const clearHold = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    startPosRef.current = null;
    setHoldingId(null);
  };

  useEffect(() => clearHold, []);

  const handlePointerDown = (txId: string, e: React.PointerEvent) => {
    longPressTriggeredRef.current = false;
    if (!onToggleSelect) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (isSelectionMode) return;

    clearHold();
    startPosRef.current = { x: e.clientX, y: e.clientY };
    setHoldingId(txId);

    holdTimerRef.current = setTimeout(() => {
      longPressTriggeredRef.current = true;
      holdTimerRef.current = null;
      startPosRef.current = null;
      setHoldingId(null);
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(15);
      }
      onToggleSelect(txId);
    }, HOLD_DURATION_MS);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!startPosRef.current || !holdTimerRef.current) return;
    const dx = e.clientX - startPosRef.current.x;
    const dy = e.clientY - startPosRef.current.y;
    if (Math.hypot(dx, dy) > MOVE_THRESHOLD_PX) {
      clearHold();
    }
  };

  const handleRowClick = (tx: any) => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    if (isSelectionMode && onToggleSelect) {
      onToggleSelect(tx.id);
      return;
    }
    onSelectTransaction(tx);
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    if (onToggleSelect && (isSelectionMode || holdingId !== null || longPressTriggeredRef.current)) {
      e.preventDefault();
    }
  };

  return (
    <>
      <div className="hidden md:block bg-card/20 border border-border rounded-xl flex-1 overflow-hidden">
        <div className="overflow-auto h-full">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground uppercase tracking-widest bg-card sticky top-0 z-10">
              <tr>
                {isSelectionMode && (
                  <th className="pl-4 lg:pl-6 pr-2 py-4 font-medium border-b border-border w-10">
                    <button
                      type="button"
                      onClick={onToggleSelectAll}
                      aria-label={allSelected ? "Deselect all transactions" : "Select all transactions"}
                      className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                        allSelected || someSelected
                          ? "bg-primary border-primary text-primary-foreground"
                          : "border-muted-foreground/50 hover:border-primary"
                      }`}
                    >
                      {allSelected ? <Check size={13} strokeWidth={3} /> : someSelected ? <Minus size={13} strokeWidth={3} /> : null}
                    </button>
                  </th>
                )}
                <th className="px-4 lg:px-6 py-4 font-medium border-b border-border font-sans">Transaction</th>
                <th className="px-4 lg:px-6 py-4 font-medium border-b border-border font-sans">Category</th>
                <th className="px-4 lg:px-6 py-4 font-medium border-b border-border font-sans">Account</th>
                <th className="px-4 lg:px-6 py-4 font-medium border-b border-border font-sans">Date</th>
                <th className="px-4 lg:px-6 py-4 font-medium border-b border-border text-right font-sans">Amount</th>
                {(onMakePreset || onSplitToIou) && (
                  <th className="pr-4 py-4 font-medium border-b border-border w-12 text-right font-sans">
                    <span className="sr-only">Actions</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              <AnimatePresence>
                {transactions.map((tx, i) => {
                  const colors = getTransactionColors(tx);
                  const amountInfo = formatTransactionAmount(tx, formatOpts);
                  const categoryName = getTransactionCategoryName(tx, categories);
                  const Icon = getTransactionIcon(tx, categories);
                  const isSelected = Boolean(selectedIds?.has(tx.id));
                  const isHolding = holdingId === tx.id;

                  return (
                    <motion.tr 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i, 8) * 0.02, duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      key={tx.id}
                      data-selected={isSelected ? "true" : "false"}
                      onPointerDown={(e) => handlePointerDown(tx.id, e)}
                      onPointerMove={handlePointerMove}
                      onPointerUp={clearHold}
                      onPointerCancel={clearHold}
                      onPointerLeave={clearHold}
                      onContextMenu={handleContextMenu}
                      onClick={() => handleRowClick(tx)}
                      style={{ WebkitTouchCallout: "none" }}
                      className={`border-b border-border/50 transition-colors group/tx cursor-pointer select-none ${
                        isSelected
                          ? "bg-primary/10 hover:bg-primary/15"
                          : isHolding
                            ? "bg-accent/60"
                            : "hover:bg-accent/40"
                      }`}
                    >
                      {isSelectionMode && (
                        <td className="pl-4 lg:pl-6 pr-2 py-4 w-10">
                          <span
                            role="checkbox"
                            aria-checked={isSelected}
                            className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                              isSelected
                                ? "bg-primary border-primary text-primary-foreground"
                                : "border-muted-foreground/50 bg-background/60"
                            }`}
                          >
                            {isSelected && <Check size={13} strokeWidth={3} />}
                          </span>
                        </td>
                      )}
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
                            {tx.notes && <p className="text-xs text-muted-foreground truncate max-w-[200px] mt-0.5">{isPrivacyMode ? redactMonetaryText(tx.notes) : tx.notes}</p>}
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
                        <p className="text-xs text-muted-foreground mt-0.5">{tx.time}</p>
                      </td>
                      <td className={`px-4 lg:px-6 py-4 text-right font-medium font-numbers text-base ${colors.text}`}>
                        <Money
                          cents={amountInfo.cents}
                          sign={amountInfo.sign as "+" | "-"}
                          currency={formatOpts.currency || (tx as any)?.currency}
                          numberFormatting={formatOpts.numberFormatting}
                          decimalPrecision={formatOpts.decimalPrecision}
                          absolute
                        />
                      </td>
                      {(onMakePreset || onSplitToIou) && (
                        <td
                          className="pr-3 py-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => e.stopPropagation()}
                        >
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                aria-label={`Actions for ${tx.merchant || categoryName || "Transaction"}`}
                                className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent/60 cursor-pointer"
                              >
                                <MoreHorizontal size={16} />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                              <DropdownMenuItem onClick={() => onSelectTransaction(tx)}>
                                <Edit2 size={14} className="mr-2" />
                                Edit transaction
                              </DropdownMenuItem>
                              {onMakePreset && !tx.isTransfer && !tx.isIou && !tx.isInvestment && (
                                <DropdownMenuItem onClick={() => onMakePreset(tx)}>
                                  <Zap size={14} className="mr-2 text-primary" />
                                  Make preset from this transaction
                                </DropdownMenuItem>
                              )}
                              {onSplitToIou && !tx.isTransfer && !tx.isIou && !tx.isInvestment && !tx.isIncome && (
                                <DropdownMenuItem onClick={() => onSplitToIou(tx)}>
                                  <Users size={14} className="mr-2 text-primary" />
                                  Split &amp; Create IOUs
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      )}
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
          {transactions.length === 0 && (
            <div className="p-12 flex flex-col items-center justify-center text-center text-muted-foreground">
              <Image src={searchQuery ? "/illustrations/no-search-results.svg" : "/illustrations/empty-transactions.svg"} alt="No transactions" width={160} height={160} className="mb-4 opacity-80" />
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
            const isSelected = Boolean(selectedIds?.has(tx.id));
            const isHolding = holdingId === tx.id;

            return (
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: Math.min(i, 8) * 0.02, duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                key={tx.id}
                data-selected={isSelected ? "true" : "false"}
                onPointerDown={(e) => handlePointerDown(tx.id, e)}
                onPointerMove={handlePointerMove}
                onPointerUp={clearHold}
                onPointerCancel={clearHold}
                onPointerLeave={clearHold}
                onContextMenu={handleContextMenu}
                onClick={() => handleRowClick(tx)}
                style={{ WebkitTouchCallout: "none" }}
                className={`border rounded-xl p-4 flex items-center justify-between active:scale-[0.98] transition-all cursor-pointer select-none ${
                  isSelected
                    ? "bg-primary/10 border-primary/50"
                    : isHolding
                      ? "bg-accent/60 border-primary/30 scale-[0.98]"
                      : "bg-card/30 border-border"
                }`}
              >
                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                  {isSelectionMode && (
                    <span
                      role="checkbox"
                      aria-checked={isSelected}
                      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? "bg-primary border-primary text-primary-foreground"
                          : "border-muted-foreground/50 bg-background/60"
                      }`}
                    >
                      {isSelected && <Check size={12} strokeWidth={3} />}
                    </span>
                  )}
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${colors.iconBg}`}>
                    <Icon size={20} />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <p className="font-medium text-foreground truncate">{tx.merchant || categoryName || 'Transaction'}</p>
                    <p className="text-sm text-muted-foreground truncate">{categoryName} • {tx.date}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0 pl-2">
                  <div className={`text-right font-medium font-numbers ${colors.text}`}>
                    <Money
                      cents={amountInfo.cents}
                      sign={amountInfo.sign as "+" | "-"}
                      currency={formatOpts.currency || (tx as any)?.currency}
                      numberFormatting={formatOpts.numberFormatting}
                      decimalPrecision={formatOpts.decimalPrecision}
                      absolute
                    />
                  </div>
                  {(onMakePreset || onSplitToIou) && (
                    <div onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label={`Actions for ${tx.merchant || categoryName || "Transaction"}`}
                            className="min-h-[44px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent/60 cursor-pointer"
                          >
                            <MoreHorizontal size={16} />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                          <DropdownMenuItem onClick={() => onSelectTransaction(tx)}>
                            <Edit2 size={14} className="mr-2" />
                            Edit transaction
                          </DropdownMenuItem>
                          {onMakePreset && !tx.isTransfer && !tx.isIou && !tx.isInvestment && (
                            <DropdownMenuItem onClick={() => onMakePreset(tx)}>
                              <Zap size={14} className="mr-2 text-primary" />
                              Make preset from this transaction
                            </DropdownMenuItem>
                          )}
                          {onSplitToIou && !tx.isTransfer && !tx.isIou && !tx.isInvestment && !tx.isIncome && (
                            <DropdownMenuItem onClick={() => onSplitToIou(tx)}>
                              <Users size={14} className="mr-2 text-primary" />
                              Split &amp; Create IOUs
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
        {transactions.length === 0 && (
          <div className="p-8 flex flex-col items-center justify-center text-center text-muted-foreground">
            <Image src={searchQuery ? "/illustrations/no-search-results.svg" : "/illustrations/empty-transactions.svg"} alt="No transactions" width={140} height={140} className="mb-4 opacity-80" />
            <p className="text-sm">{searchQuery ? "No results found for your search." : "No transactions found."}</p>
          </div>
        )}
      </div>
    </>
  );
}
