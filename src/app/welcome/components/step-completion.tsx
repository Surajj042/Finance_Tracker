"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface StepCompletionProps {
  categoriesCount: number;
  selectedCurrency: string;
  onLaunch: () => void;
}

export function StepCompletion({
  categoriesCount,
  selectedCurrency,
  onLaunch,
}: StepCompletionProps) {
  return (
    <motion.div
      key="step-5"
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.3 }}
      className="space-y-6 max-w-xl mx-auto w-full text-center"
    >
      <div className="w-16 h-16 rounded-3xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center mx-auto shadow-xl shadow-primary/20">
        <Sparkles className="w-8 h-8" />
      </div>

      <div className="space-y-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Setup Complete
        </div>
        <h2 className="text-3xl font-bold tracking-tight text-foreground">
          You&apos;re all set! Welcome to FinSpace.
        </h2>
        <p className="text-xs md:text-sm text-muted-foreground max-w-md mx-auto">
          Your private wealth operating system is primed. Here is a quick snapshot of what is ready:
        </p>
      </div>

      {/* Summary Checklist */}
      <div className="p-5 rounded-2xl border border-border/80 bg-card/60 backdrop-blur-sm text-left space-y-3">
        <div className="flex items-center gap-3 text-xs">
          <div className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5" />
          </div>
          <div>
            <span className="font-semibold text-foreground">Vault Secured</span>
            <span className="text-muted-foreground ml-1.5">— Encrypted profile & credentials active.</span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5" />
          </div>
          <div>
            <span className="font-semibold text-foreground">Smart Categories Ready</span>
            <span className="text-muted-foreground ml-1.5">— {categoriesCount} categories loaded for instant tagging.</span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5" />
          </div>
          <div>
            <span className="font-semibold text-foreground">Currency Configured</span>
            <span className="text-muted-foreground ml-1.5">— All balances formatted in {selectedCurrency}.</span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5" />
          </div>
          <div>
            <span className="font-semibold text-foreground">Dashboard Personalized</span>
            <span className="text-muted-foreground ml-1.5">— Modular layout ready for your first account & transaction.</span>
          </div>
        </div>
      </div>

      {/* Next Steps Quick Guide */}
      <div className="p-4 rounded-xl border border-border/60 bg-muted/20 text-left text-xs space-y-2">
        <div className="font-semibold text-foreground text-[11px] uppercase tracking-wider">
          Recommended First 3 Steps:
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-muted-foreground text-[11px]">
          <div className="p-2 rounded-lg bg-background/50 border border-border/40">
            <span className="font-medium text-foreground block">1. Add an Account</span>
            Set up your checking or cash stash.
          </div>
          <div className="p-2 rounded-lg bg-background/50 border border-border/40">
            <span className="font-medium text-foreground block">2. Log First Tx</span>
            Tap &quot;+ Add Transaction&quot; in the sidebar.
          </div>
          <div className="p-2 rounded-lg bg-background/50 border border-border/40">
            <span className="font-medium text-foreground block">3. Set a Goal</span>
            Pick a savings milestone to track.
          </div>
        </div>
      </div>

      {/* Launch CTA */}
      <div className="pt-2">
        <Button
          onClick={onLaunch}
          size="lg"
          className="w-full h-12 rounded-xl text-sm font-semibold tracking-wide shadow-xl shadow-primary/25 hover:shadow-primary/35 gap-2 cursor-pointer"
        >
          <span>Launch FinSpace Command Center</span>
          <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    </motion.div>
  );
}
