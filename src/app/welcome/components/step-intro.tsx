"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  Sparkles,
  ArrowRight,
  Wallet,
  Tag,
  LayoutDashboard,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface StepIntroProps {
  onNext: () => void;
  onSkipToAuth: () => void;
}

export function StepIntro({ onNext, onSkipToAuth }: StepIntroProps) {
  return (
    <motion.div
      key="step-1"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.3 }}
      className="space-y-8 max-w-4xl mx-auto"
    >
      {/* Hero Banner */}
      <div className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold tracking-wider uppercase bg-primary/10 text-primary border border-primary/20">
          <Sparkles className="w-3.5 h-3.5" />
          Your Modern Wealth OS
        </div>
        <h1 className="text-3xl md:text-5xl font-semibold tracking-tight text-foreground max-w-2xl mx-auto leading-tight">
          Welcome to <span className="text-primary">FinSpace</span>. Total clarity over your money.
        </h1>
        <p className="text-muted-foreground text-sm md:text-base max-w-xl mx-auto font-light leading-relaxed">
          A high-aesthetic command center designed to give you effortless command over your net worth, 
          smart categories, accounts, and financial milestones.
        </p>
      </div>

      {/* Four Feature Highlight Pillars */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
        <div className="p-5 rounded-2xl border border-border/80 bg-card/50 hover:bg-card/80 transition-all hover:border-primary/40 group">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center mb-3.5 group-hover:scale-110 transition-transform">
            <Wallet className="w-5 h-5" />
          </div>
          <h3 className="font-semibold text-base mb-1.5">Multi-Account Aggregation</h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Track checking, high-yield savings, credit limits, crypto, and cash in one unified net worth timeline.
          </p>
        </div>

        <div className="p-5 rounded-2xl border border-border/80 bg-card/50 hover:bg-card/80 transition-all hover:border-emerald-500/40 group">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center mb-3.5 group-hover:scale-110 transition-transform">
            <Tag className="w-5 h-5" />
          </div>
          <h3 className="font-semibold text-base mb-1.5">Default Smart Categories</h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Zero setup required. 12 pre-loaded smart categories sort your income and expenses the moment you join.
          </p>
        </div>

        <div className="p-5 rounded-2xl border border-border/80 bg-card/50 hover:bg-card/80 transition-all hover:border-purple-500/40 group">
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center mb-3.5 group-hover:scale-110 transition-transform">
            <LayoutDashboard className="w-5 h-5" />
          </div>
          <h3 className="font-semibold text-base mb-1.5">Modular Dynamic Widgets</h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Drag, toggle, and personalize your dashboard widgets with donut spending charts and cash flow trends.
          </p>
        </div>

        <div className="p-5 rounded-2xl border border-border/80 bg-card/50 hover:bg-card/80 transition-all hover:border-amber-500/40 group">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center mb-3.5 group-hover:scale-110 transition-transform">
            <Target className="w-5 h-5" />
          </div>
          <h3 className="font-semibold text-base mb-1.5">Savings Goals & Budgets</h3>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Set target deadlines for dream vacations, emergency reserves, or debt payoff with visual milestone rings.
          </p>
        </div>
      </div>

      {/* Bottom Actions */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
        <Button
          onClick={onNext}
          size="lg"
          className="w-full sm:w-auto px-8 h-12 rounded-xl text-sm font-medium tracking-wide shadow-lg shadow-primary/20 hover:shadow-primary/30 gap-2 cursor-pointer"
        >
          <span>Start the Interactive Tour</span>
          <ArrowRight className="w-4 h-4" />
        </Button>
        <button
          type="button"
          onClick={onSkipToAuth}
          className="text-xs text-muted-foreground hover:text-foreground font-medium py-2 px-4 transition-colors"
        >
          Skip tour & jump directly to account setup →
        </button>
      </div>
    </motion.div>
  );
}
