"use client";

import React from "react";
import { motion } from "framer-motion";
import { ArrowRight, ArrowLeft, Sparkles, RotateCcw, ShoppingBag, Trash2, CheckCircle2, AlertCircle, Check } from "lucide-react";
import { Button } from "@/components/ui/button";

interface LessonDeleteTxProps {
  txDeletedSuccess: boolean;
  showDeleteConfirm: boolean;
  setShowDeleteConfirm: (val: boolean) => void;
  isDeletingTx: boolean;
  createdTx: any | null;
  txMerchant: string;
  txAmount: string;
  activeAccount: any | null;
  categories: any[];
  balanceAfterTx: number | null;
  restoredBalance: number | null;
  formatMoney: (val: number) => string;
  onDeleteTransaction: () => void;
  onPrev: () => void;
  onNext: () => void;
}

export function LessonDeleteTx({
  txDeletedSuccess,
  showDeleteConfirm,
  setShowDeleteConfirm,
  isDeletingTx,
  createdTx,
  txMerchant,
  txAmount,
  activeAccount,
  categories,
  balanceAfterTx,
  restoredBalance,
  formatMoney,
  onDeleteTransaction,
  onPrev,
  onNext,
}: LessonDeleteTxProps) {
  return (
    <motion.div
      key="step-3"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <div>
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-xs font-semibold mb-2">
          <span>Lesson 3 of 3</span>
          <span>•</span>
          <span>Fixing Mistakes & Reversals</span>
        </div>
        <h3 className="text-xl font-semibold text-foreground tracking-tight">
          How to Remove a Transaction
        </h3>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
          Entered an expense twice or received a refund? Deleting a transaction in FinSpace
          automatically reverses the deduction and restores the balance to your account.
        </p>
      </div>

      {/* Two-Column Split: Target Item (Left) & Spring Back Balance (Right) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        {/* Left Column: Transaction Target */}
        <div className="md:col-span-7 p-4.5 rounded-2xl bg-accent/15 border-2 border-primary/30 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
              <Sparkles size={13} />
              <span>Practice Target: Delete This Entry</span>
            </span>
            <span className="text-[10px] text-muted-foreground">
              Click &apos;Remove&apos; below
            </span>
          </div>

          {!txDeletedSuccess ? (
            <div className="p-4 rounded-xl bg-background border border-border shadow-md flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="font-semibold text-sm text-foreground truncate block">
                    {createdTx?.merchant || txMerchant || "Whole Foods Market"}
                  </span>
                  <span className="text-xs text-muted-foreground truncate block">
                    {categories.find((c) => c.id === createdTx?.categoryId)?.name || "Groceries"} • Today • {activeAccount?.name || "Checking"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="text-sm font-bold font-mono text-rose-500">
                  -${txAmount || "65.00"}
                </span>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setShowDeleteConfirm(true)}
                  className="rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 shadow-sm shadow-destructive/20 cursor-pointer"
                >
                  <Trash2 size={14} />
                  <span>Remove</span>
                </Button>
              </div>
            </div>
          ) : (
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-3 text-emerald-500"
            >
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <div>
                <span className="text-xs font-semibold block text-foreground">
                  Transaction Removed!
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Entry was deleted and deduction reversed.
                </span>
              </div>
            </motion.div>
          )}

          {/* Delete Confirmation Box */}
          {showDeleteConfirm && !txDeletedSuccess && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-2.5"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <p className="text-xs text-foreground font-medium">
                  Confirm removing this transaction? +${txAmount || "65.00"} will be restored to your balance.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="text-xs h-7.5 cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={isDeletingTx}
                  onClick={onDeleteTransaction}
                  className="text-xs h-7.5 px-3.5 cursor-pointer"
                >
                  {isDeletingTx ? "Removing..." : "Confirm & Delete"}
                </Button>
              </div>
            </motion.div>
          )}
        </div>

        {/* Right Column: Spring-Back Balance Canvas */}
        <div className="md:col-span-5 p-4.5 rounded-2xl bg-card/70 border border-border/80 flex flex-col justify-between min-h-[220px]">
          <div className="space-y-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
              <RotateCcw size={13} />
              <span>Spring-Back Balance Restoration</span>
            </span>

            <div className="p-3.5 rounded-xl bg-background/90 border border-border shadow-sm space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Before Deletion:</span>
                <span className="font-mono text-muted-foreground">
                  {formatMoney(balanceAfterTx ?? 2435)}
                </span>
              </div>

              {txDeletedSuccess && (
                <div className="flex items-center justify-between text-xs text-emerald-500">
                  <span className="font-semibold">Restored Amount:</span>
                  <span className="font-mono font-bold">
                    +${txAmount || "65.00"}
                  </span>
                </div>
              )}

              <div className="pt-2 border-t border-border flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">Active Account Balance:</span>
                <span className={`text-sm font-bold font-mono ${txDeletedSuccess ? "text-emerald-500" : "text-foreground"}`}>
                  {formatMoney(restoredBalance ?? (txDeletedSuccess ? 2500 : (balanceAfterTx ?? 2435)))}
                </span>
              </div>
            </div>

            {txDeletedSuccess && (
              <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-500 flex items-center gap-1.5 font-medium">
                <Check size={14} />
                <span>Balance restored back to original starting state!</span>
              </div>
            )}
          </div>

          <p className="text-[11px] text-muted-foreground pt-2">
            Deleting transactions preserves complete balance integrity.
          </p>
        </div>
      </div>

      {/* Bottom Actions Bar */}
      <div className="pt-4 flex items-center justify-between gap-4 border-t border-border/60">
        <Button
          variant="ghost"
          size="sm"
          onClick={onPrev}
          className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Back</span>
        </Button>
        <Button
          variant={txDeletedSuccess ? "default" : "outline"}
          onClick={onNext}
          className="rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <span>Next: Complete Training</span>
          <ArrowRight size={14} />
        </Button>
      </div>
    </motion.div>
  );
}
