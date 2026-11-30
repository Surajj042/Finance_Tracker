"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { CalendarClock, Settings2 } from "lucide-react";
import { Money } from "@/components/ui/money";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  DEFAULT_BUDGET_CYCLE,
  getCurrentCycle,
  getCycleProgress,
  isDateInCycle,
  normalizeBudgetCycleConfig,
} from "@/lib/budget-cycle";
import type { Budget, DashboardAggregates } from "@/types/finance";
import type { PeriodFilter } from "./DashboardDateFilter";
import { cn } from "cn";

interface CycleProgressCardProps {
  transactions: any[];
  budgets?: Budget[];
  aggregates?: DashboardAggregates | null;
  selectedPeriod?: PeriodFilter;
  className?: string;
}

export function CycleProgressCard({
  transactions = [],
  budgets = [],
  aggregates,
  selectedPeriod,
  className,
}: CycleProgressCardProps) {
  const prefs = usePreferences();
  const budgetCycle = useMemo(
    () => normalizeBudgetCycleConfig(prefs?.budgetCycle ?? DEFAULT_BUDGET_CYCLE),
    [prefs?.budgetCycle]
  );

  const activeCycle = useMemo(() => {
    if (
      selectedPeriod &&
      (selectedPeriod.type === "cycle" || selectedPeriod.type === "month") &&
      selectedPeriod.start &&
      selectedPeriod.end
    ) {
      return {
        start: selectedPeriod.start,
        end: selectedPeriod.end,
        label: selectedPeriod.label,
        rangeLabel: selectedPeriod.label,
        shortLabel: selectedPeriod.label,
        anchorYear: selectedPeriod.year,
        anchorMonth: selectedPeriod.month,
        totalDays: Math.max(
          1,
          differenceInCalendarDays(parseISO(selectedPeriod.end), parseISO(selectedPeriod.start)) + 1
        ),
      };
    }
    return getCurrentCycle(budgetCycle);
  }, [selectedPeriod, budgetCycle]);

  const progress = useMemo(
    () => getCycleProgress(budgetCycle, new Date(), activeCycle),
    [budgetCycle, activeCycle]
  );

  const { spentCents, targetCents, targetLabel } = useMemo(() => {
    let spent = 0;
    let income = 0;

    if (aggregates?.dailyFlows?.length) {
      for (const f of aggregates.dailyFlows) {
        if (f.date >= activeCycle.start && f.date <= activeCycle.end) {
          spent += f.expenseCents;
          income += f.incomeCents;
        }
      }
    } else {
      for (const t of transactions) {
        if (!t.date || t.type === "transfer" || t.transferGroupId || t.type?.startsWith("iou_")) continue;
        if (!isDateInCycle(t.date, activeCycle)) continue;
        if (t.type === "expense") spent += Math.abs(t.amount);
        else if (t.type === "income") income += Math.abs(t.amount);
      }
    }

    const totalBudget = budgets.reduce((sum, b) => sum + (b.amount || 0), 0);
    if (totalBudget > 0) {
      return { spentCents: spent, targetCents: totalBudget, targetLabel: "of cycle budget" };
    }
    return {
      spentCents: spent,
      targetCents: income,
      targetLabel: income > 0 ? "of cycle income" : "spent in cycle",
    };
  }, [aggregates, transactions, budgets, activeCycle]);

  const spendPct =
    targetCents > 0 ? Math.min(100, Math.round((spentCents / targetCents) * 100)) : 0;

  const overPace =
    targetCents > 0 && spendPct > progress.timeProgressPct + 5;
  const overBudget = targetCents > 0 && spentCents > targetCents;

  const daysText = `${progress.daysLeft} ${progress.daysLeft === 1 ? "day" : "days"} left in cycle`;

  return (
    <div
      data-testid="cycle-progress-card"
      className={cn(
        "mb-4 sm:mb-6 rounded-xl border border-border bg-card/80 p-3.5 sm:p-4 shadow-xs",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-lg bg-primary/10 text-primary shrink-0">
            <CalendarClock size={16} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs sm:text-sm font-semibold text-foreground">
                {daysText}
              </span>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-accent text-muted-foreground">
                {activeCycle.rangeLabel}
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Day {progress.daysElapsed} of {progress.totalDays} ({progress.timeProgressPct}% elapsed)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="text-right font-numbers">
            <span className="font-semibold text-foreground">
              <Money cents={spentCents} />
            </span>
            {targetCents > 0 ? (
              <span className="text-muted-foreground">
                {" "}
                / <Money cents={targetCents} /> {targetLabel}
              </span>
            ) : (
              <span className="text-muted-foreground"> {targetLabel}</span>
            )}
          </div>
          <Link
            href="/settings/financial-preferences"
            title="Configure budget cycle dates"
            aria-label="Configure budget cycle dates"
            className="p-1.5 rounded-lg border border-border/70 hover:bg-accent text-muted-foreground hover:text-foreground transition-colors shrink-0"
          >
            <Settings2 size={14} />
          </Link>
        </div>
      </div>

      {/* Time vs Spend Comparison Progress Bars */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Time elapsed</span>
            <span className="font-numbers font-medium text-foreground">
              {progress.timeProgressPct}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-accent/60 overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300 motion-reduce:transition-none"
              style={{ width: `${progress.timeProgressPct}%` }}
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Spend pace</span>
            <span
              className={cn(
                "font-numbers font-medium",
                overBudget
                  ? "text-destructive"
                  : overPace
                    ? "text-amber-500"
                    : "text-foreground"
              )}
            >
              {targetCents > 0 ? `${spendPct}%` : "No budget target"}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-accent/60 overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-300 motion-reduce:transition-none",
                overBudget
                  ? "bg-destructive"
                  : overPace
                    ? "bg-amber-500"
                    : "bg-emerald-500"
              )}
              style={{ width: `${targetCents > 0 ? spendPct : 0}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
