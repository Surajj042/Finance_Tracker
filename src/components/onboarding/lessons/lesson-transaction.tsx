"use client";

import React from "react";
import { motion } from "framer-motion";
import { ArrowRight, ArrowLeft, Sparkles, ShoppingBag, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface LessonTransactionProps {
  txType: "expense" | "income";
  setTxType: (val: "expense" | "income") => void;
  txAmount: string;
  setTxAmount: (val: string) => void;
  txMerchant: string;
  setTxMerchant: (val: string) => void;
  selectedCatId: string;
  setSelectedCatId: (val: string) => void;
  activeAccount: any | null;
  localAccounts: any[];
  categories: any[];
  categoryIcons: Record<string, React.ElementType>;
  isRecordingTx: boolean;
  txSuccess: boolean;
  onApplyTemplate: (tpl: { type: "expense" | "income"; amount: string; merchant: string; catName: string }) => void;
  onRecordTransaction: () => void;
  onPrev: () => void;
  onNext: () => void;
}

export function LessonTransaction({
  txType,
  setTxType,
  txAmount,
  setTxAmount,
  txMerchant,
  setTxMerchant,
  selectedCatId,
  setSelectedCatId,
  activeAccount,
  localAccounts,
  categories,
  categoryIcons,
  isRecordingTx,
  txSuccess,
  onApplyTemplate,
  onRecordTransaction,
  onPrev,
  onNext,
}: LessonTransactionProps) {
  return (
    <motion.div
      key="step-2"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <div>
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-xs font-semibold mb-2">
          <span>Lesson 2 of 3</span>
          <span>•</span>
          <span>Recording Money In & Out</span>
        </div>
        <h3 className="text-xl font-semibold text-foreground tracking-tight">
          How to Add a Transaction
        </h3>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
          Recording expenses deducts money from your account balance, while income adds to it.
          Tagging a category allows FinSpace to analyze your monthly spending charts.
        </p>
      </div>

      {/* 1-Click Practice Scenarios */}
      <div className="p-4 rounded-2xl bg-card/60 border border-border/80 space-y-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
          ⚡ 1-Click Practice Scenarios
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { type: "expense" as const, amount: "65.00", merchant: "Whole Foods Market", catName: "Groceries", label: "🛒 Groceries (-$65.00)" },
            { type: "expense" as const, amount: "5.50", merchant: "Blue Bottle Coffee", catName: "Food & Dining", label: "☕ Coffee (-$5.50)" },
            { type: "expense" as const, amount: "45.00", merchant: "Uber Rides", catName: "Transportation", label: "🚗 Transport (-$45.00)" },
            { type: "income" as const, amount: "3200.00", merchant: "Monthly Salary", catName: "Salary", label: "💰 Salary (+$3,200.00)" },
          ].map((sc) => (
            <button
              key={sc.label}
              type="button"
              onClick={() => onApplyTemplate(sc)}
              className="px-3 py-2 rounded-xl text-xs font-medium bg-background/90 hover:bg-primary/15 hover:text-primary border border-border hover:border-primary/40 transition-all cursor-pointer text-center"
            >
              {sc.label}
            </button>
          ))}
        </div>
      </div>

      {/* Two-Column Split: Form (Left) & Dynamic Balance Preview (Right) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        {/* Left Form */}
        <div className="md:col-span-7 p-4.5 rounded-2xl bg-accent/15 border border-border/80 space-y-3.5">
          {/* Expense / Income Toggle */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTxType("expense")}
              className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer border text-center ${
                txType === "expense"
                  ? "bg-rose-500/15 text-rose-500 border-rose-500/40 shadow-xs"
                  : "bg-background/80 text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              Expense (Money Out -)
            </button>
            <button
              type="button"
              onClick={() => setTxType("income")}
              className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer border text-center ${
                txType === "income"
                  ? "bg-emerald-500/15 text-emerald-500 border-emerald-500/40 shadow-xs"
                  : "bg-background/80 text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              Income (Money In +)
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Target Account</label>
              <div className="h-10 px-3 rounded-lg border border-border bg-background/90 flex items-center justify-between text-xs">
                <span className="font-medium text-foreground truncate max-w-[120px]">
                  {activeAccount?.name || localAccounts[0]?.name || "Main Checking"}
                </span>
                <span className="text-[10px] text-muted-foreground font-mono">
                  ${(((activeAccount?.balance ?? localAccounts[0]?.balance) || 250000) / 100).toLocaleString()}
                </span>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Amount ($)</label>
              <Input
                type="number"
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                placeholder="65.00"
                className="h-10 text-xs bg-background/90 font-mono"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Merchant / Payee</label>
            <Input
              value={txMerchant}
              onChange={(e) => setTxMerchant(e.target.value)}
              placeholder="e.g. Trader Joe's"
              className="h-10 text-xs bg-background/90"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Category</label>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1.5 rounded-xl border border-border/80 bg-background/60">
              {categories.slice(0, 10).map((cat) => {
                const IconComp = categoryIcons[cat.name] || Tag;
                const isSel = selectedCatId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCatId(cat.id)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer border ${
                      isSel
                        ? "bg-primary text-primary-foreground border-primary shadow-xs font-semibold"
                        : "bg-background/80 text-muted-foreground border-border hover:text-foreground"
                    }`}
                  >
                    <IconComp size={12} />
                    <span>{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Live Canvas */}
        <div className="md:col-span-5 p-4.5 rounded-2xl bg-card/70 border border-border/80 flex flex-col justify-between min-h-[220px]">
          <div className="space-y-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
              <Sparkles size={13} />
              <span>Live Real-Time Impact</span>
            </span>

            {/* Before / After Balance Box */}
            <div className="p-3.5 rounded-xl bg-background/90 border border-border shadow-sm space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Original Balance:</span>
                <span className="font-mono font-medium text-foreground">
                  ${(((activeAccount?.balance ?? localAccounts[0]?.balance) || 250000) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Entry:</span>
                <span className={`font-mono font-bold ${txType === "expense" ? "text-rose-500" : "text-emerald-500"}`}>
                  {txType === "expense" ? `-$${txAmount || "0"}` : `+$${txAmount || "0"}`}
                </span>
              </div>
              <div className="pt-2 border-t border-border flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">Updated Balance:</span>
                <span className="text-sm font-bold text-foreground font-mono">
                  ${(
                    (((activeAccount?.balance ?? localAccounts[0]?.balance) || 250000) / 100) +
                    (txType === "expense" ? -parseFloat(txAmount || "0") : parseFloat(txAmount || "0"))
                  ).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Transaction item preview */}
            <div className="p-3 rounded-xl bg-accent/20 border border-border/70 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${txType === "expense" ? "bg-rose-500/15 text-rose-500" : "bg-emerald-500/15 text-emerald-500"}`}>
                  <ShoppingBag size={14} />
                </div>
                <div className="min-w-0">
                  <span className="font-medium text-foreground truncate block">{txMerchant || "Merchant"}</span>
                  <span className="text-[10px] text-muted-foreground truncate block">
                    {categories.find((c) => c.id === selectedCatId)?.name || "Category"}
                  </span>
                </div>
              </div>
              <span className={`font-mono font-bold shrink-0 ${txType === "expense" ? "text-rose-500" : "text-emerald-500"}`}>
                {txType === "expense" ? `-$${txAmount || "0"}` : `+$${txAmount || "0"}`}
              </span>
            </div>
          </div>

          <p className="text-[11px] text-muted-foreground pt-2">
            Categorized spending feeds your monthly budget widgets.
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
        <div className="flex items-center gap-3">
          <Button
            onClick={onRecordTransaction}
            disabled={isRecordingTx}
            className="rounded-xl px-5 py-2.5 bg-primary text-primary-foreground font-semibold text-xs shadow-md shadow-primary/20 hover:bg-primary/90 cursor-pointer"
          >
            {isRecordingTx ? "Recording..." : txSuccess ? "Record Another" : "Record Transaction (Practice)"}
          </Button>
          <Button
            variant={txSuccess ? "default" : "outline"}
            onClick={onNext}
            className="rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <span>Next: Remove Transaction</span>
            <ArrowRight size={14} />
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
