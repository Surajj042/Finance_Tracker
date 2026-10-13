"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { CheckCircle2, Building, Plus, Trash2, Command, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

interface LessonCompletionProps {
  displayName: string;
  isFinishing: boolean;
  onFinishTraining: () => void;
}

export function LessonCompletion({
  displayName,
  isFinishing,
  onFinishTraining,
}: LessonCompletionProps) {
  const router = useRouter();

  return (
    <motion.div
      key="step-4"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <div className="text-center max-w-lg mx-auto space-y-2">
        <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/10">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <h3 className="text-2xl font-bold text-foreground tracking-tight">
          Training Completed, {displayName}!
        </h3>
        <p className="text-xs text-muted-foreground leading-relaxed">
          You have mastered the core mechanics of FinSpace. You are now ready to track and grow your wealth.
        </p>
      </div>

      {/* 3 Core Skills Mastered Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {[
          {
            icon: Building,
            title: "1. Account Created",
            desc: "Understood how checking, savings, and cash accounts hold balances.",
          },
          {
            icon: Plus,
            title: "2. Transactions Logged",
            desc: "Tagged spending to 12 default smart categories with live balance deductions.",
          },
          {
            icon: Trash2,
            title: "3. Removing Mistakes",
            desc: "Experienced how deleting mistakes instantly restores account balances.",
          },
        ].map((item) => {
          return (
            <div
              key={item.title}
              className="p-4 rounded-2xl bg-accent/20 border border-border/80 flex flex-col justify-between"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-emerald-500">
                  <CheckCircle2 size={16} />
                  <span className="text-xs font-semibold text-foreground">{item.title}</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {item.desc}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Power User Tip Card */}
      <div className="p-4 rounded-2xl bg-card/70 border border-border/80 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Command className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs font-semibold text-foreground block">
              Power User Tip: Press ⌘K or Ctrl+K
            </span>
            <span className="text-xs text-muted-foreground">
              Jump to any account, search transactions, or change preferences instantly.
            </span>
          </div>
        </div>
        <kbd className="hidden sm:inline-flex items-center gap-0.5 text-xs font-mono bg-background border border-border px-2.5 py-1 rounded text-muted-foreground shadow-xs">
          ⌘K
        </kbd>
      </div>

      {/* Launch Workspace CTA Bar */}
      <div className="pt-4 flex flex-col sm:flex-row items-center justify-end gap-3 border-t border-border/60">
        <Button
          variant="outline"
          onClick={() => {
            onFinishTraining();
            router.push("/dashboard/transactions");
          }}
          className="w-full sm:w-auto rounded-xl text-xs cursor-pointer"
        >
          View Transactions List
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            onFinishTraining();
            router.push("/dashboard/accounts");
          }}
          className="w-full sm:w-auto rounded-xl text-xs cursor-pointer"
        >
          Manage Accounts
        </Button>
        <Button
          onClick={onFinishTraining}
          disabled={isFinishing}
          className="w-full sm:w-auto rounded-xl px-6 py-2.5 bg-primary text-primary-foreground font-semibold text-xs shadow-lg shadow-primary/25 hover:bg-primary/90 flex items-center justify-center gap-2 cursor-pointer"
        >
          <Sparkles size={15} />
          <span>Launch My Workspace</span>
        </Button>
      </div>
    </motion.div>
  );
}
