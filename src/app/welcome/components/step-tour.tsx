"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Shield,
  Lock,
  LayoutDashboard,
  Target,
  Tag,
  Briefcase,
  TrendingUp,
  Home,
  Coffee,
  Sparkles,
  BarChart3,
  Flame,
  KeyRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface StepTourProps {
  onNext: () => void;
  onBack: () => void;
}

export function StepTour({ onNext, onBack }: StepTourProps) {
  const [activeTourTab, setActiveTourTab] = useState<"dashboard" | "categories" | "goals" | "security">("dashboard");
  const [tourTimeframe, setTourTimeframe] = useState<"monthly" | "weekly">("monthly");

  return (
    <motion.div
      key="step-2"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.3 }}
      className="space-y-6 max-w-4xl mx-auto"
    >
      <div className="text-center space-y-2">
        <div className="text-xs font-semibold tracking-wider uppercase text-primary">
          Interactive Preview
        </div>
        <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-foreground">
          See how FinSpace works in action
        </h2>
        <p className="text-xs md:text-sm text-muted-foreground max-w-lg mx-auto">
          Click through the interactive capabilities below to explore the dashboard, smart categories, and goals.
        </p>
      </div>

      {/* Interactive Tabs */}
      <div className="flex flex-wrap items-center justify-center gap-2 p-1.5 bg-card/60 border border-border/80 rounded-2xl max-w-xl mx-auto">
        <button
          type="button"
          onClick={() => setActiveTourTab("dashboard")}
          className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTourTab === "dashboard"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
          }`}
        >
          <LayoutDashboard className="w-3.5 h-3.5" />
          Command Dashboard
        </button>
        <button
          type="button"
          onClick={() => setActiveTourTab("categories")}
          className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTourTab === "categories"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
          }`}
        >
          <Tag className="w-3.5 h-3.5" />
          Smart Categories
        </button>
        <button
          type="button"
          onClick={() => setActiveTourTab("goals")}
          className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTourTab === "goals"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
          }`}
        >
          <Target className="w-3.5 h-3.5" />
          Milestones & Goals
        </button>
        <button
          type="button"
          onClick={() => setActiveTourTab("security")}
          className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
            activeTourTab === "security"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
          }`}
        >
          <Shield className="w-3.5 h-3.5" />
          Security
        </button>
      </div>

      {/* Tour Tab Content Preview */}
      <div className="p-6 md:p-8 rounded-2xl border border-border/80 bg-card/40 backdrop-blur-sm relative overflow-hidden min-h-[340px] flex flex-col justify-between">
        {activeTourTab === "dashboard" && (
          <div className="space-y-6 animate-in fade-in-50 duration-300">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border/50">
              <div>
                <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                  Live Financial Metric Demo
                </div>
                <div className="text-2xl font-bold text-foreground flex items-baseline gap-2 mt-0.5">
                  <span>$142,850.00</span>
                  <span className="text-xs font-semibold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                    +12.4% this quarter
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 bg-muted/40 p-1 rounded-xl text-xs">
                <button
                  type="button"
                  onClick={() => setTourTimeframe("monthly")}
                  className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                    tourTimeframe === "monthly" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setTourTimeframe("weekly")}
                  className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                    tourTimeframe === "weekly" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
                  }`}
                >
                  Weekly
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Income Card */}
              <div className="p-4 rounded-xl border border-border/60 bg-card/60">
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span>Inflow</span>
                  <TrendingUp className="w-4 h-4 text-emerald-500" />
                </div>
                <div className="text-lg font-semibold text-emerald-500">
                  +$8,450.00
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">Salary & Freelance</div>
              </div>

              {/* Outflow Card */}
              <div className="p-4 rounded-xl border border-border/60 bg-card/60">
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span>Outflow</span>
                  <BarChart3 className="w-4 h-4 text-rose-500" />
                </div>
                <div className="text-lg font-semibold text-rose-500">
                  -$3,180.00
                </div>
                <div className="text-[11px] text-muted-foreground mt-1">Under 40% threshold</div>
              </div>

              {/* Free Cashflow Card */}
              <div className="p-4 rounded-xl border border-border/60 bg-card/60">
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                  <span>Net Cashflow</span>
                  <Sparkles className="w-4 h-4 text-primary" />
                </div>
                <div className="text-lg font-semibold text-foreground">
                  +$5,270.00
                </div>
                <div className="text-[11px] text-primary mt-1 font-medium">Ready for savings goals</div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/20 text-xs text-muted-foreground flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-primary shrink-0" />
              <span>
                Widgets on your dashboard can be reordered, hidden, or added in 1 click to match your daily workflow.
              </span>
            </div>
          </div>
        )}

        {activeTourTab === "categories" && (
          <div className="space-y-4 animate-in fade-in-50 duration-300">
            <div>
              <h4 className="text-base font-semibold mb-1">Automatic Category Intelligence</h4>
              <p className="text-xs text-muted-foreground">
                Every transaction is paired with a clear, colorful category. Default categories are populated the moment you register!
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="p-3 rounded-xl border border-border/60 bg-card/60 flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-500">
                  <Briefcase className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-medium">Salary & Wages</div>
                  <div className="text-[10px] text-emerald-500 uppercase tracking-wider font-semibold">Income</div>
                </div>
              </div>

              <div className="p-3 rounded-xl border border-border/60 bg-card/60 flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-blue-500/10 text-blue-500">
                  <Home className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-medium">Housing & Rent</div>
                  <div className="text-[10px] text-rose-500 uppercase tracking-wider font-semibold">Expense</div>
                </div>
              </div>

              <div className="p-3 rounded-xl border border-border/60 bg-card/60 flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-sky-500/10 text-sky-500">
                  <Coffee className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-medium">Groceries & Food</div>
                  <div className="text-[10px] text-rose-500 uppercase tracking-wider font-semibold">Expense</div>
                </div>
              </div>

              <div className="p-3 rounded-xl border border-border/60 bg-card/60 flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-purple-500/10 text-purple-500">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-medium">Investments</div>
                  <div className="text-[10px] text-emerald-500 uppercase tracking-wider font-semibold">Income</div>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-border/60 bg-muted/20 text-xs space-y-1.5">
              <div className="font-medium text-foreground flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
                <span>Instant Category Breakdown in Reports</span>
              </div>
              <p className="text-muted-foreground text-[11px] leading-relaxed">
                Donut charts, percentage bars, and spending trends reflect your categories in real-time. You can also customize, rename, or add new categories anytime in your profile.
              </p>
            </div>
          </div>
        )}

        {activeTourTab === "goals" && (
          <div className="space-y-4 animate-in fade-in-50 duration-300">
            <div>
              <h4 className="text-base font-semibold mb-1">Financial Milestones & Savings Goals</h4>
              <p className="text-xs text-muted-foreground">
                Transform long-term aspirations into tangible weekly and monthly targets.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              {/* Goal 1 */}
              <div className="p-4 rounded-xl border border-border/60 bg-card/60 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-emerald-500" />
                    Emergency Safety Vault
                  </div>
                  <span className="text-[10px] font-semibold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                    82% Reached
                  </span>
                </div>
                <div className="w-full bg-muted/60 h-2 rounded-full overflow-hidden">
                  <div className="bg-emerald-500 h-full rounded-full w-[82%]" />
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>$12,400 saved</span>
                  <span className="font-medium text-foreground">$15,000 target</span>
                </div>
              </div>

              {/* Goal 2 */}
              <div className="p-4 rounded-xl border border-border/60 bg-card/60 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-amber-500" />
                    Summer Alpine Expedition
                  </div>
                  <span className="text-[10px] font-semibold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full">
                    70% Reached
                  </span>
                </div>
                <div className="w-full bg-muted/60 h-2 rounded-full overflow-hidden">
                  <div className="bg-amber-500 h-full rounded-full w-[70%]" />
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>$3,500 saved</span>
                  <span className="font-medium text-foreground">$5,000 target</span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-card/60 border border-border/60 text-xs text-muted-foreground flex items-center gap-2">
              <Target className="w-4 h-4 text-primary shrink-0" />
              <span>Goals automatically calculate estimated completion dates based on your savings pace.</span>
            </div>
          </div>
        )}

        {activeTourTab === "security" && (
          <div className="space-y-4 animate-in fade-in-50 duration-300">
            <div>
              <h4 className="text-base font-semibold mb-1">Uncompromising Privacy & Architecture</h4>
              <p className="text-xs text-muted-foreground">
                Your finances are nobody else&apos;s business. Here is how FinSpace protects your vault:
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="p-4 rounded-xl border border-border/60 bg-card/60 space-y-1.5">
                <Lock className="w-5 h-5 text-primary mb-2" />
                <div className="text-xs font-semibold">Row-Level Security (RLS)</div>
                <p className="text-[11px] text-muted-foreground">
                  PostgreSQL row-level isolation guarantees only you can query your records.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-border/60 bg-card/60 space-y-1.5">
                <Shield className="w-5 h-5 text-emerald-500 mb-2" />
                <div className="text-xs font-semibold">Zero Ads & Tracking</div>
                <p className="text-[11px] text-muted-foreground">
                  We never monetize or sell your financial habits. Clean, private, respectful.
                </p>
              </div>

              <div className="p-4 rounded-xl border border-border/60 bg-card/60 space-y-1.5">
                <KeyRound className="w-5 h-5 text-purple-500 mb-2" />
                <div className="text-xs font-semibold">Encrypted Sessions</div>
                <p className="text-[11px] text-muted-foreground">
                  Tokens are stored in secure httpOnly server cookies to prevent client-side hijacking.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Step 2 Bottom Navigation */}
        <div className="pt-6 border-t border-border/50 flex items-center justify-between">
          <Button
            variant="outline"
            onClick={onBack}
            size="sm"
            className="rounded-xl text-xs gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </Button>

          <Button
            onClick={onNext}
            size="default"
            className="rounded-xl text-xs font-medium gap-2 shadow-md shadow-primary/20 hover:shadow-primary/30 cursor-pointer"
          >
            <span>Create Your Account</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
