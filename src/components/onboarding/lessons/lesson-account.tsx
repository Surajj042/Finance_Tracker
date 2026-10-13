"use client";

import React from "react";
import { motion } from "framer-motion";
import { ArrowRight, Sparkles, Building } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface LessonAccountProps {
  accName: string;
  setAccName: (val: string) => void;
  accBalance: string;
  setAccBalance: (val: string) => void;
  accType: string;
  setAccType: (val: string) => void;
  accInstitution: string;
  setAccInstitution: (val: string) => void;
  isCreatingAccount: boolean;
  accountCreatedSuccess: boolean;
  onApplyTemplate: (tpl: { name: string; type: string; balance: string; institution: string }) => void;
  onCreateAccount: () => void;
  onNext: () => void;
}

export function LessonAccount({
  accName,
  setAccName,
  accBalance,
  setAccBalance,
  accType,
  setAccType,
  accInstitution,
  setAccInstitution,
  isCreatingAccount,
  accountCreatedSuccess,
  onApplyTemplate,
  onCreateAccount,
  onNext,
}: LessonAccountProps) {
  return (
    <motion.div
      key="step-1"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <div>
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-xs font-semibold mb-2">
          <span>Lesson 1 of 3</span>
          <span>•</span>
          <span>Account Foundations</span>
        </div>
        <h3 className="text-xl font-semibold text-foreground tracking-tight">
          How to Set Up an Account
        </h3>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
          Every transaction in FinSpace belongs to an account (Checking, Savings, Cash, Credit Card).
          Without an account, you cannot track where money lives or goes.
        </p>
      </div>

      {/* 1-Click Practice Templates */}
      <div className="p-4 rounded-2xl bg-card/60 border border-border/80 space-y-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
          ⚡ 1-Click Practice Templates
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { name: "Main Checking", type: "checking", balance: "2500", institution: "Chase Bank", label: "🏦 Checking ($2,500)" },
            { name: "Cash Wallet", type: "cash", balance: "250", institution: "Cash on Hand", label: "💵 Cash ($250)" },
            { name: "High-Yield Savings", type: "savings", balance: "5000", institution: "Marcus / Ally", label: "💰 Savings ($5,000)" },
            { name: "Rewards Credit Card", type: "credit", balance: "0", institution: "Amex / Visa", label: "💳 Credit Card ($0)" },
          ].map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() => onApplyTemplate(tpl)}
              className="px-3 py-2 rounded-xl text-xs font-medium bg-background/90 hover:bg-primary/15 hover:text-primary border border-border hover:border-primary/40 transition-all cursor-pointer text-center"
            >
              {tpl.label}
            </button>
          ))}
        </div>
      </div>

      {/* Two-Column Split: Form (Left) & Live Canvas (Right) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        {/* Left Form */}
        <div className="md:col-span-7 p-4.5 rounded-2xl bg-accent/15 border border-border/80 space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Account Name</label>
              <Input
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                placeholder="e.g. Primary Checking"
                className="h-10 text-xs bg-background/90"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Starting Balance ($)</label>
              <Input
                type="number"
                value={accBalance}
                onChange={(e) => setAccBalance(e.target.value)}
                placeholder="2500.00"
                className="h-10 text-xs bg-background/90 font-mono"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Account Type</label>
            <div className="grid grid-cols-5 gap-1.5">
              {[
                { id: "checking", label: "Checking" },
                { id: "savings", label: "Savings" },
                { id: "credit", label: "Credit" },
                { id: "cash", label: "Cash" },
                { id: "investment", label: "Invest" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAccType(t.id)}
                  className={`py-1.5 px-1 rounded-lg text-xs font-medium transition-all border cursor-pointer text-center truncate ${
                    accType === t.id
                      ? "bg-primary text-primary-foreground border-primary shadow-xs font-semibold"
                      : "bg-background/80 text-muted-foreground border-border hover:text-foreground"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-foreground">Institution (Optional)</label>
            <Input
              value={accInstitution}
              onChange={(e) => setAccInstitution(e.target.value)}
              placeholder="e.g. Chase, Wells Fargo, Cash"
              className="h-10 text-xs bg-background/90"
            />
          </div>
        </div>

        {/* Right Live Canvas */}
        <div className="md:col-span-5 p-4.5 rounded-2xl bg-card/70 border border-border/80 flex flex-col justify-between min-h-[220px]">
          <div className="space-y-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
              <Sparkles size={13} />
              <span>Live Account Card Preview</span>
            </span>
            <div className="p-4 rounded-xl bg-background/90 border border-border shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center font-bold">
                  <Building size={18} />
                </div>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                  {accType}
                </span>
              </div>
              <div>
                <h4 className="text-sm font-semibold text-foreground">{accName || "Untitled Account"}</h4>
                <p className="text-[11px] text-muted-foreground">{accInstitution || "Personal"}</p>
              </div>
              <div className="pt-2 border-t border-border/60 flex items-center justify-between">
                <span className="text-[11px] text-muted-foreground">Balance</span>
                <span className="text-base font-bold text-foreground font-mono">
                  ${parseFloat(accBalance || "0").toLocaleString("en-US", { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-muted-foreground pt-3">
            Balances reflect automatically across Net Worth and Analytics.
          </p>
        </div>
      </div>

      {/* Bottom Actions Bar */}
      <div className="pt-4 flex items-center justify-between gap-4 border-t border-border/60">
        <p className="text-xs text-muted-foreground hidden sm:block">
          Click &apos;Create Account&apos; to practice, then proceed to add transactions.
        </p>
        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
          <Button
            onClick={onCreateAccount}
            disabled={isCreatingAccount}
            className="rounded-xl px-5 py-2.5 bg-primary text-primary-foreground font-semibold text-xs shadow-md shadow-primary/20 hover:bg-primary/90 cursor-pointer"
          >
            {isCreatingAccount ? "Creating..." : accountCreatedSuccess ? "Update Account" : "Create Account (Practice)"}
          </Button>
          <Button
            variant={accountCreatedSuccess ? "default" : "outline"}
            onClick={onNext}
            className="rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <span>Next: Add Transaction</span>
            <ArrowRight size={14} />
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
