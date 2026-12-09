"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { addDays, differenceInCalendarDays, parseISO } from "date-fns";
import { ShieldCheck, Target } from "lucide-react";
import { Money } from "@/components/ui/money";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  DEFAULT_BUDGET_CYCLE,
  getCycleProgress,
  isDateInCycle,
  normalizeBudgetCycleConfig,
  toLocalDateString,
} from "@/lib/budget-cycle";
import { expandRecurringDueDates } from "@/lib/financial";
import { isIouTransactionType } from "@/lib/ious";
import type { Budget, DashboardAggregates, RecurringTransaction } from "@/types/finance";
import { computeCyclePace, resolveCycleFromPeriod } from "../CycleProgressCard";
import type { PeriodFilter } from "../DashboardDateFilter";
import {
  HeroMoney,
  MoreItemsFooter,
  TruncatedLabel,
  WidgetEmptyState,
} from "../widget-primitives";
import { useFittingRowCount, useWidgetSize } from "../widget-size-context";
import { cn } from "cn";

export function SafeToSpendWidget({
  accounts = [],
  transactions = [],
  budgets = [],
  goals = [],
  recurring = [],
  aggregates,
  selectedPeriod,
  budgetCycle: propBudgetCycle,
}: {
  widget?: unknown;
  accounts: any[];
  transactions: any[];
  budgets: Budget[];
  goals: any[];
  recurring?: RecurringTransaction[];
  aggregates?: DashboardAggregates | null;
  selectedPeriod?: PeriodFilter;
  budgetCycle?: Partial<import("@/lib/budget-cycle").BudgetCycleConfig> | null;
}) {
  const { tier } = useWidgetSize();
  const prefs = usePreferences();
  const [showFormula, setShowFormula] = useState(false);
  const [activeSegment, setActiveSegment] = useState<"spent" | "bills" | "goals" | "safe" | null>(null);
  const budgetCycle = useMemo(
    () => normalizeBudgetCycleConfig(propBudgetCycle ?? prefs?.budgetCycle ?? DEFAULT_BUDGET_CYCLE),
    [propBudgetCycle, prefs?.budgetCycle]
  );

  const activeCycle = useMemo(
    () => resolveCycleFromPeriod(selectedPeriod, budgetCycle),
    [selectedPeriod, budgetCycle]
  );

  const progress = useMemo(
    () => getCycleProgress(budgetCycle, new Date(), activeCycle),
    [budgetCycle, activeCycle]
  );

  const calc = useMemo(() => {
    let spentCents = 0;
    let incomeCents = 0;

    if (aggregates?.dailyFlows?.length) {
      for (const f of aggregates.dailyFlows) {
        if (f.date >= activeCycle.start && f.date <= activeCycle.end) {
          spentCents += f.expenseCents;
          incomeCents += f.incomeCents;
        }
      }
    } else {
      for (const t of transactions) {
        if (!t.date || t.type === "transfer" || t.transferGroupId || isIouTransactionType(t.type)) continue;
        if (!isDateInCycle(t.date, activeCycle)) continue;
        if (t.type === "expense") spentCents += Math.abs(t.amount);
        else if (t.type === "income") incomeCents += Math.abs(t.amount);
      }
    }

    const totalBudgetCents = (budgets || []).reduce((s, b) => s + (b.amount || 0), 0);
    const liquidCents = (accounts || [])
      .filter((a) => {
        if (a.isArchived) return false;
        const tp = (a.type || "").toLowerCase();
        return !tp.includes("credit") && !tp.includes("loan") && !tp.includes("liab") && !tp.includes("invest");
      })
      .reduce((s, a) => s + Number(a.balance || 0), 0);

    const baselineCents =
      totalBudgetCents > 0
        ? totalBudgetCents
        : incomeCents > 0
          ? incomeCents
          : Math.max(0, liquidCents);

    const baselineSource =
      totalBudgetCents > 0
        ? "Cycle budget"
        : incomeCents > 0
          ? "Cycle income"
          : "Liquid balance";

    // Upcoming unpaid recurring expense bills due before end of active cycle
    const todayStr = progress.today;
    let upcomingBillsCents = 0;
    for (const r of recurring || []) {
      if (r.status !== "active" || r.type !== "expense" || !r.nextDate) continue;
      const occurrences = expandRecurringDueDates(r, todayStr, activeCycle.end, prefs?.timezone);
      upcomingBillsCents += occurrences.length * Math.abs(r.amount || 0);
    }

    // Monthly/cycle goal contribution pace for active goals with deadlines
    let goalPaceCents = 0;
    const todayDate = parseISO(todayStr);
    for (const g of goals || []) {
      const cur = g.currentAmount ?? g.current_amount ?? 0;
      const tgt = g.targetAmount ?? g.target_amount ?? 0;
      if (g.status === "completed" || g.status === "paused" || g.status === "archived" || cur >= tgt) continue;
      if (!g.deadline) continue;
      try {
        const dl = parseISO(toLocalDateString(g.deadline));
        const daysToDeadline = Math.max(30, differenceInCalendarDays(dl, todayDate));
        const cyclesLeft = Math.max(1, daysToDeadline / Math.max(1, activeCycle.totalDays));
        goalPaceCents += Math.round((tgt - cur) / cyclesLeft);
      } catch {
        // ignore
      }
    }

    const safeCents = baselineCents - spentCents - upcomingBillsCents - goalPaceCents;
    const safePerDayCents = progress.isCurrentCycle
      ? Math.round(Math.max(0, safeCents) / Math.max(1, progress.daysLeft + 1))
      : null;

    return {
      baselineCents,
      baselineSource,
      spentCents,
      upcomingBillsCents,
      goalPaceCents,
      safeCents,
      safePerDayCents,
      hasAnyData:
        accounts.length > 0 || budgets.length > 0 || transactions.length > 0,
    };
  }, [aggregates, transactions, budgets, accounts, recurring, goals, activeCycle, progress]);

  if (!calc.hasAnyData) {
    return (
      <WidgetEmptyState
        icon={ShieldCheck}
        title="Set up safe-to-spend"
        description="Add a budget or account balance to calculate your daily allowance."
        ctaLabel="Set Budget"
        ctaHref="/dashboard/budgets"
      />
    );
  }

  const isNegative = calc.safeCents < 0;
  const daysChip = progress.isCurrentCycle
    ? `${progress.daysLeft}d left`
    : "Cycle ended";

  if (tier === "XS") {
    return (
      <div className="h-full flex flex-col justify-center min-w-0">
        <HeroMoney
          cents={calc.safeCents}
          className={isNegative ? "text-destructive" : undefined}
        />
        <p className="text-widget-meta text-muted-foreground truncate mt-0.5">
          {daysChip} · {calc.baselineSource.toLowerCase()}
        </p>
      </div>
    );
  }

  if (tier === "S") {
    if (showFormula) {
      return (
        <div className="h-full flex flex-col justify-between gap-1 min-w-0">
          <div className="flex items-center justify-between gap-2 pb-1 border-b border-border/50 text-widget-meta">
            <span className="font-semibold text-foreground truncate">Breakdown</span>
            <button
              type="button"
              data-swatch="true"
              onClick={() => setShowFormula(false)}
              aria-label="Back to Safe to Spend summary"
              className="px-1.5 py-0.5 rounded-md bg-accent/60 hover:bg-accent text-[11px] font-medium text-foreground cursor-pointer shrink-0"
            >
              Back
            </button>
          </div>
          <div className="space-y-0.5 text-[11px] font-numbers">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground font-sans truncate">{calc.baselineSource}</span>
              <span className="font-medium text-foreground"><Money cents={calc.baselineCents} /></span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground font-sans truncate">Spent</span>
              <span className="text-foreground">-<Money cents={calc.spentCents} /></span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground font-sans truncate">Bills due</span>
              <span className="text-foreground">-<Money cents={calc.upcomingBillsCents} /></span>
            </div>
            {calc.goalPaceCents > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground font-sans truncate">Goals pace</span>
                <span className="text-foreground">-<Money cents={calc.goalPaceCents} /></span>
              </div>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="h-full flex flex-col justify-between gap-1.5 min-w-0">
        <div>
          <HeroMoney
            cents={calc.safeCents}
            className={isNegative ? "text-destructive" : undefined}
          />
          <p className="text-widget-meta text-muted-foreground truncate mt-0.5">
            {activeCycle.rangeLabel} · {daysChip}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border/50 text-widget-meta">
          {calc.safePerDayCents !== null ? (
            <span className="text-muted-foreground truncate">
              <strong className="font-numbers text-foreground">
                <Money cents={calc.safePerDayCents} />
              </strong>{" "}
              / day
            </span>
          ) : (
            <span className="text-muted-foreground">{calc.baselineSource}</span>
          )}
          <button
            type="button"
            data-swatch="true"
            aria-expanded={showFormula}
            aria-label="Toggle Safe to Spend breakdown"
            onClick={() => setShowFormula(true)}
            className={cn(
              "px-2 py-0.5 rounded-full font-medium shrink-0 transition-opacity hover:opacity-85 cursor-pointer ring-1 ring-inset",
              isNegative
                ? "bg-destructive/12 text-destructive ring-destructive/25"
                : "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 ring-emerald-500/25"
            )}
          >
            {isNegative ? "Over limit" : "Available"}
          </button>
        </div>
      </div>
    );
  }

  const denom = Math.max(
    1,
    calc.spentCents + calc.upcomingBillsCents + calc.goalPaceCents + Math.max(0, calc.safeCents)
  );
  const spentPct = (calc.spentCents / denom) * 100;
  const billsPct = (calc.upcomingBillsCents / denom) * 100;
  const goalsPct = (calc.goalPaceCents / denom) * 100;
  const safePct = (Math.max(0, calc.safeCents) / denom) * 100;

  return (
    <div className="h-full flex flex-col justify-between gap-2.5 min-w-0 min-h-0">
      <div className="flex flex-wrap items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <HeroMoney
            cents={calc.safeCents}
            className={isNegative ? "text-destructive" : undefined}
          />
          <p className="text-widget-meta text-muted-foreground mt-0.5">
            {activeCycle.rangeLabel} · Day {progress.daysElapsed}/{progress.totalDays}
          </p>
        </div>

        {calc.safePerDayCents !== null && (
          <div className="text-right shrink-0">
            <span className="text-widget-meta text-muted-foreground block">Safe / day</span>
            <span className="text-widget-stat font-semibold font-numbers text-foreground">
              <Money cents={calc.safePerDayCents} />
            </span>
          </div>
        )}
      </div>

      {/* Interactive Allocation bar */}
      <div className="space-y-1 shrink-0">
        <div
          onMouseLeave={() => setActiveSegment(null)}
          className="h-2.5 w-full rounded-full bg-accent/60 overflow-hidden flex"
        >
          {(
            [
              { id: "spent", pct: spentPct, color: "bg-chart-1", label: "Spent", cents: calc.spentCents },
              { id: "bills", pct: billsPct, color: "bg-amber-500", label: "Upcoming bills", cents: calc.upcomingBillsCents },
              { id: "goals", pct: goalsPct, color: "bg-chart-3", label: "Goal pace", cents: calc.goalPaceCents },
              { id: "safe", pct: safePct, color: "bg-emerald-500", label: "Safe to spend", cents: Math.max(0, calc.safeCents) },
            ] as const
          ).map((seg) =>
            seg.pct > 0 ? (
              <button
                key={seg.id}
                type="button"
                data-swatch="true"
                onMouseEnter={() => setActiveSegment(seg.id)}
                onClick={() => setActiveSegment((prev) => (prev === seg.id ? null : seg.id))}
                aria-label={`${seg.label}: ${Math.round(seg.pct)}%`}
                title={seg.label}
                className={cn(
                  "h-full transition-opacity cursor-pointer focus-visible:outline-2 focus-visible:outline-primary",
                  seg.color,
                  activeSegment && activeSegment !== seg.id && "opacity-40"
                )}
                style={{ width: `${seg.pct}%` }}
              />
            ) : null
          )}
        </div>
        {activeSegment && (
          <div className="flex items-center justify-between text-[11px] font-medium text-foreground">
            <span>
              {activeSegment === "spent"
                ? "Spent so far"
                : activeSegment === "bills"
                  ? "Upcoming cycle bills"
                  : activeSegment === "goals"
                    ? "Active goal pace"
                    : "Safe to spend"}
            </span>
            <span className="font-numbers">
              <Money
                cents={
                  activeSegment === "spent"
                    ? calc.spentCents
                    : activeSegment === "bills"
                      ? calc.upcomingBillsCents
                      : activeSegment === "goals"
                        ? calc.goalPaceCents
                        : Math.max(0, calc.safeCents)
                }
              />{" "}
              (
              {Math.round(
                activeSegment === "spent"
                  ? spentPct
                  : activeSegment === "bills"
                    ? billsPct
                    : activeSegment === "goals"
                      ? goalsPct
                      : safePct
              )}
              %)
            </span>
          </div>
        )}
      </div>

      {tier === "M" ? (
        <div className="grid grid-cols-2 gap-2 text-widget-meta pt-1 border-t border-border/50">
          <div className="flex items-center justify-between gap-1">
            <span className="text-muted-foreground truncate">Spent</span>
            <span className="font-numbers font-medium">
              <Money cents={calc.spentCents} />
            </span>
          </div>
          <div className="flex items-center justify-between gap-1">
            <span className="text-muted-foreground truncate">Bills + Goals</span>
            <span className="font-numbers font-medium">
              <Money cents={calc.upcomingBillsCents + calc.goalPaceCents} />
            </span>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col justify-end gap-1.5 pt-2 border-t border-border/50 text-widget-body">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">{calc.baselineSource}</span>
            <span className="font-numbers font-medium">
              <Money cents={calc.baselineCents} />
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-chart-1" /> Spent so far
            </span>
            <span className="font-numbers font-medium">
              -<Money cents={calc.spentCents} />
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" /> Upcoming cycle bills
            </span>
            <span className="font-numbers font-medium">
              -<Money cents={calc.upcomingBillsCents} />
            </span>
          </div>
          {calc.goalPaceCents > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-chart-3" /> Active goal pace
              </span>
              <span className="font-numbers font-medium">
                -<Money cents={calc.goalPaceCents} />
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function BudgetProgressWidget({
  budgets = [],
  categories = [],
  transactions = [],
  aggregates = null,
  isAccountFiltered = false,
  selectedPeriod,
  budgetCycle: propBudgetCycle,
  selectedCategoryId = null,
  onSelectCategory,
}: {
  widget?: unknown;
  budgets: Budget[];
  categories: any[];
  transactions: any[];
  aggregates?: DashboardAggregates | null;
  isAccountFiltered?: boolean;
  selectedPeriod?: PeriodFilter;
  budgetCycle?: Partial<import("@/lib/budget-cycle").BudgetCycleConfig> | null;
  selectedCategoryId?: string | null;
  onSelectCategory?: (categoryId: string) => void;
}) {
  const { tier } = useWidgetSize();
  const prefs = usePreferences();
  const [showAll, setShowAll] = useState(false);
  const budgetCycle = useMemo(
    () => normalizeBudgetCycleConfig(propBudgetCycle ?? prefs?.budgetCycle ?? DEFAULT_BUDGET_CYCLE),
    [propBudgetCycle, prefs?.budgetCycle]
  );

  const activeCycle = useMemo(
    () => resolveCycleFromPeriod(selectedPeriod, budgetCycle),
    [selectedPeriod, budgetCycle]
  );

  const progress = useMemo(
    () => getCycleProgress(budgetCycle, new Date(), activeCycle),
    [budgetCycle, activeCycle]
  );

  const rows = useMemo(() => {
    const hasWeekly = (budgets || []).some((b: any) => b.period === "weekly");
    const weekEndStr = progress.isCurrentCycle ? progress.today : activeCycle.end;
    const weekStartStr = hasWeekly
      ? toLocalDateString(addDays(parseISO(weekEndStr), -6))
      : activeCycle.start;

    const canUseAgg = Boolean(
      aggregates?.dailyBreakdowns &&
        (!aggregates.dailyWindowStart ||
          (activeCycle.start >= aggregates.dailyWindowStart &&
            weekStartStr >= aggregates.dailyWindowStart))
    );
    const aggSpentByCat = new Map<string, number>();
    const aggWeeklySpentByCat = new Map<string, number>();
    if (canUseAgg) {
      for (const f of aggregates!.dailyBreakdowns!) {
        if (!f.categoryId || f.expenseCents <= 0) continue;
        if (f.date >= activeCycle.start && f.date <= activeCycle.end) {
          aggSpentByCat.set(f.categoryId, (aggSpentByCat.get(f.categoryId) || 0) + f.expenseCents);
        }
        if (hasWeekly && f.date >= weekStartStr && f.date <= weekEndStr) {
          aggWeeklySpentByCat.set(
            f.categoryId,
            (aggWeeklySpentByCat.get(f.categoryId) || 0) + f.expenseCents
          );
        }
      }
    }

    const spentByCat = new Map<string, number>();
    const weeklySpentByCat = new Map<string, number>();
    if (!canUseAgg) {
      for (const t of transactions || []) {
        const catId = t.categoryId || t.category_id || t.category?.id;
        if (!catId || t.type !== "expense" || t.transferGroupId || isIouTransactionType(t.type)) continue;
        const txDay = t.date ? toLocalDateString(t.date) : null;
        if (!txDay || isDateInCycle(txDay, activeCycle)) {
          spentByCat.set(catId, (spentByCat.get(catId) || 0) + Math.abs(t.amount || 0));
        }
        if (hasWeekly && txDay && txDay >= weekStartStr && txDay <= weekEndStr) {
          weeklySpentByCat.set(catId, (weeklySpentByCat.get(catId) || 0) + Math.abs(t.amount || 0));
        }
      }
    }

    return (budgets || [])
      .map((b: any) => {
        const catId = b.categoryId || b.category_id;
        const cat = (categories || []).find((c) => c.id === catId);
        const name = b.categoryName || cat?.name || "Category";
        const isWeekly = b.period === "weekly";
        const limitCents = Number(b.amount || 0);
        const aggSpent = canUseAgg
          ? ((isWeekly ? aggWeeklySpentByCat : aggSpentByCat).get(catId) ?? 0)
          : undefined;
        const txSpent = (isWeekly ? weeklySpentByCat : spentByCat).get(catId);
        const spentCents =
          aggSpent !== undefined
            ? aggSpent
            : progress.isCurrentCycle && !isAccountFiltered
              ? txSpent !== undefined && txSpent > 0
                ? Math.max(txSpent, Number(b.spent ?? 0))
                : Number(b.spent ?? 0)
              : (txSpent ?? 0);
        const pct = limitCents > 0 ? Math.round((spentCents / limitCents) * 100) : 0;
        const overBudget = limitCents > 0 && spentCents > limitCents;
        const effectiveTimePct = isWeekly
          ? progress.isCurrentCycle
            ? 100
            : 100
          : progress.timeProgressPct;
        const overPace =
          !isWeekly &&
          limitCents > 0 &&
          !overBudget &&
          progress.isCurrentCycle &&
          pct > effectiveTimePct + 5;

        return {
          id: b.id || catId,
          categoryId: catId ? String(catId) : "",
          name,
          isWeekly,
          color: cat?.color || "var(--primary)",
          limitCents,
          spentCents,
          pct,
          overBudget,
          overPace,
        };
      })
      .sort((a, b) => b.pct - a.pct);
  }, [budgets, categories, transactions, aggregates, isAccountFiltered, activeCycle, progress]);

  const totalLimitCents = rows.reduce((s, r) => s + r.limitCents, 0);
  const totalSpentCents = rows.reduce((s, r) => s + r.spentCents, 0);
  const overallPace = computeCyclePace({
    spentCents: totalSpentCents,
    targetCents: totalLimitCents,
    timeProgressPct: progress.timeProgressPct,
    daysLeft: progress.daysLeft,
    isCurrentCycle: progress.isCurrentCycle,
  });

  const fittingRows = useFittingRowCount({
    reservedPx: tier === "L" || tier === "XL" ? 105 : 74,
    rowHeightPx: 42,
    minRows: 2,
    maxRows: 8,
  });

  if (rows.length === 0) {
    return (
      <WidgetEmptyState
        icon={Target}
        title="No budgets configured"
        description="Set category spending limits to monitor cycle pacing."
        ctaLabel="Create Budget"
        ctaHref="/dashboard/budgets"
      />
    );
  }

  const paceLabel =
    overallPace.status === "over_budget"
      ? "Over budget"
      : overallPace.status === "over_pace"
        ? "Ahead of pace"
        : "On track";

  const paceBadgeClass =
    overallPace.status === "over_budget"
      ? "bg-destructive/12 text-destructive"
      : overallPace.status === "over_pace"
        ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
        : "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400";

  if (tier === "XS") {
    return (
      <div className="h-full flex items-center justify-between gap-2 min-w-0">
        <div className="min-w-0">
          <span className="text-widget-hero font-semibold font-numbers block">
            {overallPace.spendPct}%
          </span>
          <span className="text-widget-meta text-muted-foreground truncate block">
            of budget used
          </span>
        </div>
        <span className={cn("px-2 py-0.5 rounded-full text-widget-meta font-medium shrink-0", paceBadgeClass)}>
          {paceLabel}
        </span>
      </div>
    );
  }

  if (tier === "S") {
    return (
      <div className="h-full flex flex-col justify-between gap-2 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <HeroMoney cents={Math.abs(totalLimitCents - totalSpentCents)} />
            <p className="text-widget-meta text-muted-foreground truncate">
              {totalSpentCents > totalLimitCents ? "over budget" : "left in budgets"}
            </p>
          </div>
          <span className={cn("px-2 py-0.5 rounded-full text-widget-meta font-medium shrink-0", paceBadgeClass)}>
            {paceLabel}
          </span>
        </div>

        <div className="space-y-1">
          <div className="relative h-2.5 w-full rounded-full bg-accent/60">
            <div className="h-full w-full rounded-full overflow-hidden">
              <div
                className={cn(
                  "h-full rounded-full",
                  overallPace.overBudget
                    ? "bg-destructive"
                    : overallPace.overPace
                      ? "bg-amber-500"
                      : "bg-emerald-500"
                )}
                style={{ width: `${Math.min(100, overallPace.spendPct)}%` }}
              />
            </div>
            {progress.isCurrentCycle && progress.timeProgressPct > 0 && progress.timeProgressPct < 100 && (
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -bottom-0.5 w-0.5 -translate-x-1/2 rounded-full bg-foreground/80"
                style={{ left: `${progress.timeProgressPct}%` }}
                title={`Cycle ${progress.timeProgressPct}% elapsed`}
              />
            )}
          </div>
          <div className="flex justify-between text-widget-meta text-muted-foreground font-numbers">
            <span>{overallPace.spendPct}% spent</span>
            <span>{progress.timeProgressPct}% cycle elapsed</span>
          </div>
        </div>
      </div>
    );
  }

  const collapsedVisible = rows.slice(0, fittingRows);
  const visible = showAll ? rows : collapsedVisible;
  const remainingCount = rows.length - collapsedVisible.length;
  const overspentCount = rows.filter((r) => r.overBudget).length;

  return (
    <div className="h-full flex flex-col justify-between gap-2 min-w-0 min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-border/50 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-widget-stat font-semibold font-numbers">
            <Money cents={totalSpentCents} />
          </span>
          <span className="text-widget-meta text-muted-foreground font-numbers truncate">
            / <Money cents={totalLimitCents} />
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {overspentCount > 0 && (
            <span className="px-2 py-0.5 rounded-full text-widget-meta font-medium bg-destructive/12 text-destructive">
              {overspentCount} overspent
            </span>
          )}
          <span className={cn("px-2 py-0.5 rounded-full text-widget-meta font-medium", paceBadgeClass)}>
            {paceLabel} · {progress.timeProgressPct}% elapsed
          </span>
        </div>
      </div>

      <div
        className={cn(
          "flex-1 min-h-0 flex flex-col gap-2",
          showAll ? "overflow-y-auto overflow-x-hidden pr-1 hide-scrollbar" : "overflow-hidden"
        )}
      >
        {visible.map((row) => {
          const isSelected = Boolean(selectedCategoryId && row.categoryId === selectedCategoryId);
          const isDimmed = Boolean(selectedCategoryId && !isSelected);
          const inner = (
            <>
              <div className="flex items-center justify-between gap-2 text-widget-body">
                <div className="flex items-center gap-1.5 min-w-0">
                  <TruncatedLabel text={row.name} className="font-medium text-foreground" />
                  {row.isWeekly && (
                    <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-accent text-muted-foreground shrink-0">
                      Weekly
                    </span>
                  )}
                  {row.overBudget && (
                    <span className="text-[10px] font-semibold text-destructive shrink-0">
                      Over
                    </span>
                  )}
                  {!row.overBudget && row.overPace && (
                    <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                      Fast
                    </span>
                  )}
                </div>
                <span
                  className={cn(
                    "text-widget-meta font-numbers shrink-0",
                    row.overBudget ? "text-destructive font-semibold" : "text-muted-foreground"
                  )}
                >
                  <Money cents={row.spentCents} /> / <Money cents={row.limitCents} />
                </span>
              </div>

              <div className="relative h-2 w-full rounded-full bg-accent/55">
                <div className="h-full w-full rounded-full overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      row.overBudget
                        ? "bg-destructive"
                        : row.overPace
                          ? "bg-amber-500"
                          : "bg-primary"
                    )}
                    style={{ width: `${Math.min(100, row.pct)}%` }}
                  />
                </div>
                {progress.isCurrentCycle && progress.timeProgressPct > 0 && progress.timeProgressPct < 100 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-0.5 -bottom-0.5 w-0.5 -translate-x-1/2 rounded-full bg-foreground/70"
                    style={{ left: `${progress.timeProgressPct}%` }}
                  />
                )}
              </div>
            </>
          );

          return onSelectCategory && row.categoryId ? (
            <button
              key={row.id}
              type="button"
              data-swatch="true"
              aria-pressed={isSelected}
              onClick={() => onSelectCategory(row.categoryId)}
              className={cn(
                "block w-full text-left space-y-1 py-1 px-1.5 -mx-1.5 rounded-lg transition-all shrink-0 cursor-pointer",
                isSelected ? "bg-primary/10 ring-1 ring-primary/40" : "hover:bg-accent/40",
                isDimmed && "opacity-55"
              )}
            >
              {inner}
            </button>
          ) : (
            <Link
              key={row.id}
              href="/dashboard/budgets"
              className="block space-y-1 py-0.5 px-1.5 -mx-1.5 rounded-lg hover:bg-accent/40 transition-colors shrink-0"
            >
              {inner}
            </Link>
          );
        })}
      </div>

      <MoreItemsFooter
        remainingCount={remainingCount}
        href="/dashboard/budgets"
        label="more budgets"
        expanded={showAll && remainingCount > 0}
        onToggle={remainingCount > 0 ? () => setShowAll((v) => !v) : undefined}
      />
    </div>
  );
}
