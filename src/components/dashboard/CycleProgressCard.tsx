"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { CalendarClock, Settings2 } from "lucide-react";
import { Money } from "@/components/ui/money";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  type BudgetCycleConfig,
  DEFAULT_BUDGET_CYCLE,
  getCurrentCycle,
  getCycleProgress,
  isDateInCycle,
  normalizeBudgetCycleConfig,
} from "@/lib/budget-cycle";
import type { Budget, DashboardAggregates } from "@/types/finance";
import type { PeriodFilter } from "./DashboardDateFilter";
import { cn } from "cn";

export type CyclePaceStatus = "over_budget" | "over_pace" | "on_track" | "no_target";

export interface CyclePaceSummary {
  spendPct: number;
  overBudget: boolean;
  overPace: boolean;
  remainingCents: number;
  overspentCents: number;
  safePerDayCents: number | null;
  status: CyclePaceStatus;
}

export function computeCyclePace({
  spentCents,
  targetCents,
  timeProgressPct,
  daysLeft,
  isCurrentCycle,
}: {
  spentCents: number;
  targetCents: number;
  timeProgressPct: number;
  daysLeft: number;
  isCurrentCycle: boolean;
}): CyclePaceSummary {
  const spendPct =
    targetCents > 0 ? Math.round((spentCents / targetCents) * 100) : 0;
  const overBudget = targetCents > 0 && spentCents > targetCents;
  const overPace =
    targetCents > 0 && !overBudget && isCurrentCycle && spendPct > timeProgressPct + 5;
  const remainingCents = targetCents - spentCents;
  const overspentCents = Math.max(0, spentCents - targetCents);
  const safePerDayCents =
    isCurrentCycle && targetCents > 0
      ? Math.round(Math.max(0, remainingCents) / Math.max(1, daysLeft + 1))
      : null;
  const status: CyclePaceStatus =
    targetCents <= 0
      ? "no_target"
      : overBudget
        ? "over_budget"
        : overPace
          ? "over_pace"
          : "on_track";

  return {
    spendPct,
    overBudget,
    overPace,
    remainingCents,
    overspentCents,
    safePerDayCents,
    status,
  };
}

export function CyclePaceBar({
  spendPct,
  timeProgressPct,
  status,
  showTodayMarker = true,
  safePerDayCents = null,
}: {
  spendPct: number;
  timeProgressPct: number;
  status: CyclePaceStatus;
  showTodayMarker?: boolean;
  safePerDayCents?: number | null;
}) {
  const hasTarget = status !== "no_target";
  const statusLabel =
    status === "over_budget"
      ? "Over budget"
      : status === "over_pace"
        ? "Ahead of pace"
        : status === "on_track"
          ? "On track"
          : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-2">
          <span>
            Spend pace{" "}
            <span
              className={cn(
                "font-numbers font-semibold",
                status === "over_budget"
                  ? "text-destructive"
                  : status === "over_pace"
                    ? "text-amber-500"
                    : "text-foreground"
              )}
            >
              {hasTarget ? `${spendPct}%` : "No budget target"}
            </span>
          </span>
          {statusLabel && (
            <span
              className={cn(
                "px-2 py-0.5 rounded-full text-[10px] font-medium",
                status === "over_budget"
                  ? "bg-destructive/12 text-destructive"
                  : status === "over_pace"
                    ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
                    : "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
              )}
            >
              {statusLabel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {safePerDayCents !== null && (
            <span>
              Safe / day{" "}
              <span className="font-numbers font-semibold text-foreground">
                <Money cents={safePerDayCents} />
              </span>
            </span>
          )}
          <span>
            Time elapsed{" "}
            <span className="font-numbers font-medium text-foreground">
              {timeProgressPct}%
            </span>
          </span>
        </div>
      </div>

      <div className="relative h-2.5 w-full rounded-full bg-accent/60">
        <div className="h-full w-full rounded-full overflow-hidden">
          <div
            className={cn(
              "h-full rounded-full transition-all duration-300 motion-reduce:transition-none",
              status === "over_budget"
                ? "bg-destructive"
                : status === "over_pace"
                  ? "bg-amber-500"
                  : "bg-emerald-500"
            )}
            style={{ width: `${hasTarget ? Math.min(100, spendPct) : 0}%` }}
          />
        </div>
        {showTodayMarker && timeProgressPct > 0 && timeProgressPct < 100 && (
          <span
            aria-hidden="true"
            title={`Today (${timeProgressPct}% of cycle elapsed)`}
            className="absolute -top-0.5 -bottom-0.5 w-0.5 -translate-x-1/2 rounded-full bg-foreground/80 dark:bg-white/90 pointer-events-none"
            style={{ left: `${timeProgressPct}%` }}
          />
        )}
      </div>
    </div>
  );
}

export function resolveCycleFromPeriod(
  selectedPeriod: PeriodFilter | undefined,
  budgetCycle: BudgetCycleConfig
) {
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
}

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

  const activeCycle = useMemo(
    () => resolveCycleFromPeriod(selectedPeriod, budgetCycle),
    [selectedPeriod, budgetCycle]
  );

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

  const pace = computeCyclePace({
    spentCents,
    targetCents,
    timeProgressPct: progress.timeProgressPct,
    daysLeft: progress.daysLeft,
    isCurrentCycle: progress.isCurrentCycle,
  });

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

      <CyclePaceBar
        spendPct={pace.spendPct}
        timeProgressPct={progress.timeProgressPct}
        status={pace.status}
        showTodayMarker={progress.isCurrentCycle}
        safePerDayCents={pace.safePerDayCents}
      />
    </div>
  );
}
