"use client";

import React, { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addMonths, format, parseISO } from "date-fns";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Briefcase,
  CalendarCheck2,
  Check,
  ChevronLeft,
  ChevronRight,
  HandCoins,
  Plus,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { dismissAnomaly, type AiAnomaly } from "@/app/(workspace)/dashboard/actions/ai-actions";
import { updateGoalProgress } from "@/app/(workspace)/dashboard/actions/goal-actions";
import { RepaymentDialog } from "@/components/ious/repayment-dialog";
import { CompanyLogo } from "@/components/investments/company-logo";
import { MarketStatusBadge } from "@/components/investments/market-status-badge";
import { useQuickActions } from "@/components/layout/nav-shell";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
import { Money } from "@/components/ui/money";
import { calculateGoalProgress, toMinorUnits } from "@/lib/financial";
import {
  DEFAULT_BUDGET_CYCLE,
  isDateInCycle,
  normalizeBudgetCycleConfig,
  shiftCycle,
  toLocalDateString,
} from "@/lib/budget-cycle";
import { redactMonetaryText } from "@/lib/currency";
import {
  getDueBadge,
  type IouRecord,
  isIouDueAlert,
  isIouTransactionType,
  summarizePortfolio,
} from "@/lib/ious";
import type { DashboardAggregates, RecurringTransaction } from "@/types/finance";
import type { NepseHomePageData } from "@/types/nepse";
import { resolveCycleFromPeriod } from "../CycleProgressCard";
import { createCyclePeriod, type PeriodFilter } from "../DashboardDateFilter";
import {
  HeroMoney,
  MoreItemsFooter,
  TruncatedLabel,
  WidgetEmptyState,
} from "../widget-primitives";
import { useFittingRowCount, useWidgetSize } from "../widget-size-context";
import { buildMonthlySeries } from "./widget-utils";
import { cn } from "cn";

function ProgressRing({
  pct,
  size = 36,
  stroke = 3.5,
}: {
  pct: number;
  size?: number;
  stroke?: number;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = c - (clamped / 100) * c;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="shrink-0">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--border)"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={clamped >= 100 ? "#10B981" : "var(--primary)"}
        strokeWidth={stroke}
        strokeDasharray={c}
        strokeDashoffset={offset}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

export function SavingsGoalsWidget({
  goals = [],
  transactions = [],
  aggregates,
  budgetCycle: propBudgetCycle,
  settings,
}: {
  widget?: unknown;
  goals: any[];
  transactions?: any[];
  aggregates?: DashboardAggregates | null;
  budgetCycle?: Partial<import("@/lib/budget-cycle").BudgetCycleConfig> | null;
  settings?: Record<string, unknown>;
}) {
  const { tier } = useWidgetSize();
  const [showAllHoldings, setShowAllHoldings] = useState(false);
  const router = useRouter();
  const quickActions = useQuickActions();
  const prefs = usePreferences();
  const budgetCycle = propBudgetCycle ?? prefs?.budgetCycle;
  const [contributingGoalId, setContributingGoalId] = useState<string | null>(null);
  const [contribAmount, setContribAmount] = useState("");
  const [isContributing, setIsContributing] = useState(false);
  const [showAllGoals, setShowAllGoals] = useState(false);

  const handleContribute = async (e: React.FormEvent, goalId: string, goalName: string) => {
    e.preventDefault();
    if (!contribAmount.trim() || Number(contribAmount) <= 0) {
      toast.error("Enter a positive amount");
      return;
    }
    setIsContributing(true);
    try {
      const fd = new FormData();
      fd.set("id", goalId);
      fd.set("addAmount", contribAmount.trim());
      await updateGoalProgress(fd);
      toast.success(`Added contribution to ${goalName}`);
      setContributingGoalId(null);
      setContribAmount("");
      router.refresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update goal");
    } finally {
      setIsContributing(false);
    }
  };

  // Estimate user's average monthly net savings over last 3 cycles to project goal completion dates
  const avgMonthlyNetCents = useMemo(() => {
    const series = buildMonthlySeries(transactions, aggregates, 3, new Date(), false, budgetCycle);
    const positives = series
      .map((m) => m.incomeCents - m.expenseCents)
      .filter((n) => n > 0);
    if (positives.length === 0) return 0;
    return Math.round(positives.reduce((a, b) => a + b, 0) / positives.length);
  }, [transactions, aggregates, budgetCycle]);

  const activeGoals = useMemo(() => {
    const activeCount = Math.max(
      1,
      (goals || []).filter((g) => g.status !== "completed" && g.status !== "archived").length
    );
    const perGoalVelocity = avgMonthlyNetCents > 0 ? Math.round(avgMonthlyNetCents / activeCount) : 0;
    const now = new Date();

    return (goals || [])
      .filter((g) => {
        const cur = g.currentAmount ?? g.current_amount ?? 0;
        const tgt = g.targetAmount ?? g.target_amount ?? 0;
        return g.status !== "completed" && g.status !== "archived" && cur < tgt;
      })
      .map((g) => {
        const cur = Number(g.currentAmount ?? g.current_amount ?? 0);
        const tgt = Number(g.targetAmount ?? g.target_amount ?? 0);
        const { remainingCents: rem, percent: pct } = calculateGoalProgress(tgt, cur);

        let projectedLabel: string | null = null;
        if (perGoalVelocity > 0 && rem > 0) {
          const monthsNeeded = Math.min(120, Math.max(1, Math.ceil(rem / perGoalVelocity)));
          projectedLabel = `Est. ${format(addMonths(now, monthsNeeded), "MMM yyyy")}`;
        } else if (g.deadline) {
          try {
            projectedLabel = `Due ${format(parseISO(toLocalDateString(g.deadline)), "MMM yyyy")}`;
          } catch {
            projectedLabel = null;
          }
        }

        return {
          id: g.id,
          name: g.name || "Goal",
          cur,
          tgt,
          rem,
          pct,
          projectedLabel,
        };
      });
  }, [goals, avgMonthlyNetCents]);

  const fittingCount = useFittingRowCount({
    reservedPx: tier === "L" || tier === "XL" ? 88 : 34,
    rowHeightPx: 50,
    minRows: 2,
    maxRows: 7,
  });

  if (activeGoals.length === 0) {
    return (
      <WidgetEmptyState
        icon={Target}
        title="No active goals"
        description="Set a savings target to see progress rings and projected completion."
        ctaLabel="Create Goal"
        ctaHref="/dashboard/goals"
        onCtaClick={quickActions?.openAddGoal}
      />
    );
  }

  const pinnedGoalId =
    typeof settings?.pinnedGoalId === "string" ? settings.pinnedGoalId : "all";
  const pinnedMatch =
    pinnedGoalId !== "all" ? activeGoals.find((g) => g.id === pinnedGoalId) : undefined;
  const displayGoals = pinnedMatch ? [pinnedMatch] : activeGoals;

  const primary = displayGoals[0];
  const totalSaved = displayGoals.reduce((s, g) => s + g.cur, 0);
  const totalTarget = displayGoals.reduce((s, g) => s + g.tgt, 0);

  if (tier === "XS") {
    return (
      <div className="h-full flex items-center justify-between gap-2 min-w-0">
        <div className="min-w-0">
          <span className="text-widget-hero font-semibold font-numbers block">
            {primary.pct}%
          </span>
          <TruncatedLabel text={primary.name} className="text-widget-meta text-muted-foreground" />
        </div>
        <ProgressRing pct={primary.pct} size={34} />
      </div>
    );
  }

  if (tier === "S") {
    return (
      <div className="h-full flex flex-col justify-between gap-1.5 min-w-0">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <TruncatedLabel text={primary.name} className="text-widget-body font-semibold text-foreground" />
            <p className="text-widget-meta text-muted-foreground font-numbers truncate">
              <Money cents={primary.cur} /> / <Money cents={primary.tgt} />
            </p>
          </div>
          <div className="relative flex items-center justify-center shrink-0">
            <ProgressRing pct={primary.pct} size={42} stroke={4} />
            <span className="absolute text-[10px] font-numbers font-semibold">
              {primary.pct}%
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-widget-meta text-muted-foreground pt-1 border-t border-border/50">
          <span>{primary.projectedLabel || `${displayGoals.length} active`}</span>
          {displayGoals.length > 1 && <span>+{displayGoals.length - 1} more</span>}
        </div>
      </div>
    );
  }

  const collapsedGoals = displayGoals.slice(0, fittingCount);
  const visible = showAllGoals ? displayGoals : collapsedGoals;
  const remainingGoals = displayGoals.length - collapsedGoals.length;

  return (
    <div className="h-full flex flex-col justify-between gap-2 min-w-0 min-h-0">
      {(tier === "L" || tier === "XL") && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-border/50 shrink-0">
          <div className="flex items-center gap-3">
            <div>
              <span className="text-widget-meta text-muted-foreground block">Total saved</span>
              <span className="text-widget-stat font-semibold font-numbers text-primary">
                <Money cents={totalSaved} />
              </span>
            </div>
            <div className="pl-3 border-l border-border/60">
              <span className="text-widget-meta text-muted-foreground block">Remaining</span>
              <span className="text-widget-stat font-semibold font-numbers">
                <Money cents={Math.max(0, totalTarget - totalSaved)} />
              </span>
            </div>
          </div>
          <span className="text-widget-meta text-muted-foreground font-numbers">
            {totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 100) : 0}% funded
          </span>
        </div>
      )}

      <div className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-y-auto hide-scrollbar">
        {visible.map((g) => {
          const isOpen = contributingGoalId === g.id;
          return (
            <div key={g.id} className="shrink-0">
              <div className="flex items-center gap-2.5 py-1.5 px-2 -mx-2 rounded-lg hover:bg-accent/45 transition-colors group">
                <Link href="/dashboard/goals" className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="relative flex items-center justify-center shrink-0">
                    <ProgressRing pct={g.pct} size={34} stroke={3.5} />
                    <span className="absolute text-[9px] font-numbers font-semibold">{g.pct}%</span>
                  </div>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <TruncatedLabel
                        text={g.name}
                        className="text-widget-body font-medium text-foreground group-hover:text-primary transition-colors"
                      />
                      <span className="text-widget-meta font-numbers text-muted-foreground shrink-0">
                        <Money cents={g.cur} /> / <Money cents={g.tgt} />
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-1.5 flex-1 bg-accent/55 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full"
                          style={{ width: `${g.pct}%` }}
                        />
                      </div>
                      {g.projectedLabel && (
                        <span className="text-[10px] text-muted-foreground font-medium shrink-0">
                          {g.projectedLabel}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>

                <button
                  type="button"
                  data-swatch="true"
                  aria-label={`Top up ${g.name}`}
                  aria-expanded={isOpen}
                  onClick={() => {
                    setContributingGoalId(isOpen ? null : g.id);
                    setContribAmount("");
                  }}
                  className={cn(
                    "inline-flex items-center gap-0.5 px-1.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer shrink-0",
                    isOpen
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background/80 border-border/70 text-muted-foreground hover:text-foreground hover:border-primary/50"
                  )}
                >
                  <Plus size={11} aria-hidden="true" />
                  <span>Top up</span>
                </button>
              </div>

              {isOpen && (
                <form
                  onSubmit={(e) => handleContribute(e, g.id, g.name)}
                  className="mt-1 mb-1.5 flex items-center gap-1.5 pl-10 pr-1 flex-wrap"
                >
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    placeholder="Amount"
                    aria-label={`Contribution amount for ${g.name}`}
                    value={contribAmount}
                    onChange={(e) => setContribAmount(e.target.value)}
                    className="h-7 w-24 rounded-md border border-border bg-background px-2 text-xs font-numbers text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                  />
                  {["500", "1000"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      data-swatch="true"
                      onClick={() => setContribAmount(preset)}
                      className="px-1.5 py-1 rounded-md bg-accent/50 hover:bg-accent text-[10px] font-numbers font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      +{preset}
                    </button>
                  ))}
                  <button
                    type="submit"
                    data-swatch="true"
                    disabled={isContributing}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-primary text-primary-foreground text-[11px] font-medium cursor-pointer disabled:opacity-50"
                  >
                    <Check size={11} aria-hidden="true" />
                    <span>Add</span>
                  </button>
                </form>
              )}
            </div>
          );
        })}
      </div>

      <MoreItemsFooter
        remainingCount={remainingGoals}
        href="/dashboard/goals"
        label="more goals"
        expanded={showAllGoals && remainingGoals > 0}
        onToggle={remainingGoals > 0 ? () => setShowAllGoals((v) => !v) : undefined}
      />
    </div>
  );
}

/** Alias kept for clean test imports */
export const GoalsWidget = SavingsGoalsWidget;

export function IouSummaryWidget({
  ious = [],
  accounts = [],
}: {
  widget?: unknown;
  ious: IouRecord[];
  accounts?: Array<{ id: string; name: string; type?: string; isArchived?: boolean }>;
}) {
  const { tier } = useWidgetSize();
  const [showAllHoldings, setShowAllHoldings] = useState(false);
  const router = useRouter();
  const { currency } = usePreferences();
  const [localIous, setLocalIous] = useState<IouRecord[]>(ious);
  const [prevPropIous, setPrevPropIous] = useState<IouRecord[]>(ious);
  if (ious !== prevPropIous) {
    setPrevPropIous(ious);
    setLocalIous(ious);
  }
  const [repayTarget, setRepayTarget] = useState<IouRecord | null>(null);
  const [showAllIous, setShowAllIous] = useState(false);

  const summary = useMemo(() => {
    const active = (localIous || []).filter(
      (i) => i.status === "open" || i.status === "partial"
    );
    const byCurrency = summarizePortfolio(active);
    const primary = byCurrency[0] ?? {
      currency: currency || "NPR",
      owedToMeMinor: 0,
      iOweMinor: 0,
      netMinor: 0,
    };

    const sortedActive = [...active].sort((a, b) => {
      const aAlert = isIouDueAlert(a) ? 0 : 1;
      const bAlert = isIouDueAlert(b) ? 0 : 1;
      if (aAlert !== bAlert) return aAlert - bAlert;
      const aDue = a.dueDate || "9999-99-99";
      const bDue = b.dueDate || "9999-99-99";
      return aDue.localeCompare(bDue);
    });

    const overdueCount = active.filter((i) => getDueBadge(i)?.kind === "overdue").length;

    return { active: sortedActive, byCurrency, primary, overdueCount };
  }, [localIous, currency]);

  const fittingRows = useFittingRowCount({
    reservedPx: tier === "L" || tier === "XL" ? 102 : 68,
    rowHeightPx: 44,
    minRows: 2,
    maxRows: 7,
  });

  if (summary.active.length === 0) {
    return (
      <WidgetEmptyState
        icon={HandCoins}
        title="No open IOUs"
        description="Track shared bills, money lent to friends, or balances you owe."
        ctaLabel="Record IOU"
        ctaHref="/dashboard/ious"
      />
    );
  }

  const { primary } = summary;

  if (tier === "XS") {
    return (
      <div className="h-full flex flex-col justify-center min-w-0">
        <HeroMoney
          cents={primary.netMinor}
          currency={primary.currency}
          showSign
          className={
            primary.netMinor >= 0
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-rose-600 dark:text-rose-400"
          }
        />
        <p className="text-widget-meta text-muted-foreground truncate mt-0.5">
          Net IOU · {summary.active.length} open
        </p>
      </div>
    );
  }

  if (tier === "S") {
    return (
      <div className="h-full flex flex-col justify-between gap-1.5 min-w-0">
        <div className="grid grid-cols-2 gap-2">
          <div className="min-w-0">
            <span className="text-widget-meta text-muted-foreground block">Owed to you</span>
            <span className="text-widget-stat font-semibold font-numbers text-emerald-600 dark:text-emerald-400 truncate block">
              <Money cents={primary.owedToMeMinor} currency={primary.currency} />
            </span>
          </div>
          <div className="min-w-0 pl-2 border-l border-border/60">
            <span className="text-widget-meta text-muted-foreground block">You owe</span>
            <span className="text-widget-stat font-semibold font-numbers text-rose-600 dark:text-rose-400 truncate block">
              <Money cents={primary.iOweMinor} currency={primary.currency} />
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-widget-meta text-muted-foreground pt-1 border-t border-border/50">
          <span>{summary.active.length} open records</span>
          {summary.overdueCount > 0 && (
            <span className="text-destructive font-semibold">{summary.overdueCount} overdue</span>
          )}
        </div>
      </div>
    );
  }

  const collapsedIous = summary.active.slice(0, fittingRows);
  const visible = showAllIous ? summary.active : collapsedIous;
  const remainingIous = summary.active.length - collapsedIous.length;

  return (
    <div className="h-full flex flex-col justify-between gap-2 min-w-0 min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-border/50 shrink-0">
        <div className="flex items-center gap-3">
          <div>
            <span className="text-widget-meta text-muted-foreground block">Owed to you</span>
            <span className="text-widget-stat font-semibold font-numbers text-emerald-600 dark:text-emerald-400">
              <Money cents={primary.owedToMeMinor} currency={primary.currency} />
            </span>
          </div>
          <div className="pl-3 border-l border-border/60">
            <span className="text-widget-meta text-muted-foreground block">You owe</span>
            <span className="text-widget-stat font-semibold font-numbers text-rose-600 dark:text-rose-400">
              <Money cents={primary.iOweMinor} currency={primary.currency} />
            </span>
          </div>
        </div>

        {summary.byCurrency.length > 1 && (
          <div className="flex items-center gap-1 flex-wrap">
            {summary.byCurrency.slice(1).map((c) => (
              <span
                key={c.currency}
                className="px-2 py-0.5 rounded-full bg-accent/60 text-widget-meta font-numbers"
              >
                {c.currency}: <Money cents={c.netMinor} currency={c.currency} showSign />
              </span>
            ))}
          </div>
        )}
      </div>

      <div
        className={cn(
          "flex-1 min-h-0 flex flex-col gap-1",
          showAllIous ? "overflow-y-auto overflow-x-hidden pr-1 hide-scrollbar" : "overflow-hidden"
        )}
      >
        {visible.map((iou) => {
          const badge = getDueBadge(iou);
          const outstanding = Math.max(0, iou.outstandingMinor ?? iou.principalMinor - iou.paidMinor);
          const isLent = iou.direction === "lent";
          const initial = (iou.person?.name || "?").trim().charAt(0).toUpperCase();

          return (
            <div
              key={iou.id}
              className="flex items-center justify-between gap-2 py-1.5 px-2 -mx-2 rounded-lg hover:bg-accent/45 transition-colors group shrink-0"
            >
              <Link
                href="/dashboard/ious"
                className="flex items-center gap-2.5 min-w-0 flex-1"
              >
                <div
                  className="size-widget-icon rounded-full flex items-center justify-center text-white text-xs font-semibold shrink-0"
                  style={{ backgroundColor: iou.person?.avatarColor || "#5B8CFF" }}
                >
                  {initial}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <TruncatedLabel
                      text={iou.person?.name || "Contact"}
                      className="text-widget-body font-medium text-foreground group-hover:text-primary transition-colors"
                    />
                    {badge?.kind === "overdue" && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0">
                        {badge.label}
                      </span>
                    )}
                  </div>
                  <p className="text-widget-meta text-muted-foreground truncate">
                    {isLent ? "Owes you" : "You owe"}
                    {badge && badge.kind !== "overdue" ? ` • ${badge.label}` : ""}
                  </p>
                </div>
              </Link>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={cn(
                    "text-widget-body font-numbers font-semibold shrink-0",
                    isLent
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-rose-600 dark:text-rose-400"
                  )}
                >
                  <Money
                    cents={outstanding}
                    currency={iou.currency}
                    sign={isLent ? "+" : "-"}
                    absolute
                  />
                </span>
                {accounts.length > 0 && (
                  <button
                    type="button"
                    data-swatch="true"
                    onClick={() => setRepayTarget(iou)}
                    aria-label={`Record payment for ${iou.person?.name || "contact"}`}
                    className="px-2 py-1 rounded-md text-[11px] font-medium border border-border/70 bg-background/80 text-foreground hover:border-primary hover:text-primary transition-colors cursor-pointer shrink-0"
                  >
                    Pay
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <MoreItemsFooter
        remainingCount={remainingIous}
        href="/dashboard/ious"
        label="more IOUs"
        expanded={showAllIous && remainingIous > 0}
        onToggle={remainingIous > 0 ? () => setShowAllIous((v) => !v) : undefined}
      />

      {accounts.length > 0 && (
        <RepaymentDialog
          iou={repayTarget}
          open={Boolean(repayTarget)}
          onOpenChange={(open) => {
            if (!open) setRepayTarget(null);
          }}
          accounts={accounts}
          onSuccess={(updated) => {
            setLocalIous((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

interface ComputedInsight {
  id: string;
  anomalyId?: string;
  tone: "warning" | "positive" | "neutral";
  title: string;
  detail: string;
  href: string;
}

export function InsightsWidget({
  transactions = [],
  allTransactions,
  categories = [],
  recurring = [],
  anomalies = [],
  selectedPeriod,
  budgetCycle: propBudgetCycle,
}: {
  widget?: unknown;
  transactions: any[];
  allTransactions?: any[];
  categories?: any[];
  recurring?: RecurringTransaction[];
  anomalies?: AiAnomaly[];
  selectedPeriod?: PeriodFilter;
  budgetCycle?: Partial<import("@/lib/budget-cycle").BudgetCycleConfig> | null;
}) {
  const { tier } = useWidgetSize();
  const [showAllHoldings, setShowAllHoldings] = useState(false);
  const { formatCurrency, budgetCycle: ctxBudgetCycle } = usePreferences();
  const { isPrivacyMode } = usePrivacy();
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const [isPending, startTransition] = useTransition();
  const [showAllInsights, setShowAllInsights] = useState(false);

  const handleDismissAnomaly = (anomalyId: string) => {
    setDismissedIds((prev) => new Set(prev).add(anomalyId));
    startTransition(async () => {
      try {
        await dismissAnomaly(anomalyId);
      } catch {
        setDismissedIds((prev) => {
          const next = new Set(prev);
          next.delete(anomalyId);
          return next;
        });
        toast.error("Could not dismiss alert");
      }
    });
  };
  const budgetCycle = useMemo(
    () => normalizeBudgetCycleConfig(propBudgetCycle ?? ctxBudgetCycle ?? DEFAULT_BUDGET_CYCLE),
    [propBudgetCycle, ctxBudgetCycle]
  );

  const activeCycle = useMemo(
    () => resolveCycleFromPeriod(selectedPeriod, budgetCycle),
    [selectedPeriod, budgetCycle]
  );
  const prevCycle = useMemo(
    () => shiftCycle(activeCycle, -1, budgetCycle),
    [activeCycle, budgetCycle]
  );

  const insights = useMemo<ComputedInsight[]>(() => {
    const list: ComputedInsight[] = [];
    const fullTx = allTransactions && allTransactions.length > 0 ? allTransactions : transactions;

    // 1. Real statistical anomalies from backend AI engine (with inline dismiss support)
    const activeAnomalies = (anomalies || []).filter((a) => !dismissedIds.has(a.id));
    for (const a of activeAnomalies.slice(0, 3)) {
      list.push({
        id: `anom-${a.id}`,
        anomalyId: a.id,
        tone: "warning",
        title: `Unusual charge: ${a.merchant || a.categoryName || "Transaction"}`,
        detail: isPrivacyMode ? redactMonetaryText(a.explanation) : a.explanation,
        href: `/dashboard/transactions?tx=${a.transactionId}`,
      });
    }

    // 2. Price-increased recurring subscriptions (actual charge > scheduled recurring amount)
    for (const r of recurring || []) {
      if (r.status !== "active" || r.type !== "expense" || !r.merchant || !r.amount) continue;
      const needle = r.merchant.trim().toLowerCase();
      const match = (fullTx || []).find(
        (t) =>
          t.type === "expense" &&
          (t.recurringId === r.id || String(t.merchant || "").trim().toLowerCase() === needle) &&
          Math.abs(t.amount || 0) > Math.abs(r.amount) * 1.03
      );
      if (match) {
        const diff = Math.abs(match.amount) - Math.abs(r.amount);
        list.push({
          id: `sub-hike-${r.id}`,
          tone: "warning",
          title: `${r.merchant} billed higher than scheduled`,
          detail: `Charged ${formatCurrency(Math.abs(match.amount))} (+${formatCurrency(diff)} above recurring ${formatCurrency(Math.abs(r.amount))}).`,
          href: "/dashboard/transactions",
        });
        break;
      }
    }

    // 3. Biggest category change vs previous budget cycle
    const currCat = new Map<string, number>();
    const prevCat = new Map<string, number>();
    let currInc = 0;
    let currExp = 0;

    for (const t of fullTx || []) {
      if (!t.date || t.type === "transfer" || t.transferGroupId || isIouTransactionType(t.type)) continue;
      const amt = Math.abs(t.amount || 0);
      const catId = t.categoryId || t.category_id || t.category?.id;
      if (isDateInCycle(t.date, activeCycle)) {
        if (t.type === "expense") {
          currExp += amt;
          if (catId) currCat.set(catId, (currCat.get(catId) || 0) + amt);
        } else if (t.type === "income") {
          currInc += amt;
        }
      } else if (isDateInCycle(t.date, prevCycle) && t.type === "expense" && catId) {
        prevCat.set(catId, (prevCat.get(catId) || 0) + amt);
      }
    }

    const allCatIds = new Set([...currCat.keys(), ...prevCat.keys()]);
    let bestCatId: string | null = null;
    let bestAbsDelta = 0;
    let bestDelta = 0;

    for (const id of allCatIds) {
      const c = currCat.get(id) || 0;
      const p = prevCat.get(id) || 0;
      if (p === 0 && c === 0) continue;
      const delta = c - p;
      if (Math.abs(delta) > bestAbsDelta && p > 0) {
        bestAbsDelta = Math.abs(delta);
        bestDelta = delta;
        bestCatId = id;
      }
    }

    if (bestCatId && bestAbsDelta > 0) {
      const catName =
        (categories || []).find((c) => c.id === bestCatId)?.name || "Category";
      const prevAmt = prevCat.get(bestCatId) || 1;
      const pct = Math.round((Math.abs(bestDelta) / prevAmt) * 100);
      const increased = bestDelta > 0;
      list.push({
        id: `cat-shift-${bestCatId}`,
        tone: increased ? "warning" : "positive",
        title: `${catName} ${increased ? "up" : "down"} ${pct}% vs last cycle`,
        detail: `${increased ? "Increased" : "Reduced"} by ${formatCurrency(bestAbsDelta)} compared to ${prevCycle.shortLabel}.`,
        href: "/dashboard/budgets",
      });
    }

    // 4. Period net cash-flow velocity when data exists
    if (currInc > 0 || currExp > 0) {
      const net = currInc - currExp;
      const rate = currInc > 0 ? ((currInc - currExp) / currInc) * 100 : 0;
      list.push({
        id: "net-velocity",
        tone: net >= 0 ? "positive" : "warning",
        title:
          net >= 0
            ? `Saving ${rate.toFixed(0)}% of cycle income`
            : "Spending exceeds cycle income",
        detail:
          net >= 0
            ? `Net surplus of ${formatCurrency(net)} in ${activeCycle.shortLabel}.`
            : `Deficit of ${formatCurrency(Math.abs(net))} in ${activeCycle.shortLabel}.`,
        href: "/dashboard/reports",
      });
    }

    return list;
  }, [
    anomalies,
    dismissedIds,
    recurring,
    allTransactions,
    transactions,
    categories,
    activeCycle,
    prevCycle,
    formatCurrency,
    isPrivacyMode,
  ]);

  const fittingRows = useFittingRowCount({
    reservedPx: 24,
    rowHeightPx: 58,
    minRows: 1,
    maxRows: 5,
  });

  if (insights.length === 0) {
    return (
      <WidgetEmptyState
        icon={Sparkles}
        title="No insights yet"
        description="Log transactions across cycles to surface spending shifts and alerts."
        ctaLabel="View Reports"
        ctaHref="/dashboard/reports"
      />
    );
  }

  const top = insights[0];

  if (tier === "XS") {
    return (
      <Link href={top.href} className="h-full flex items-center justify-between gap-2 min-w-0 group">
        <div className="min-w-0">
          <TruncatedLabel
            text={top.title}
            className="text-widget-body font-semibold text-foreground group-hover:text-primary"
          />
          <p className="text-widget-meta text-muted-foreground truncate">
            {insights.length} {insights.length === 1 ? "signal" : "signals"} detected
          </p>
        </div>
        {top.tone === "warning" ? (
          <AlertTriangle size={16} className="text-amber-500 shrink-0" />
        ) : (
          <TrendingUp size={16} className="text-emerald-500 shrink-0" />
        )}
      </Link>
    );
  }

  const collapsedInsights = insights.slice(0, tier === "S" ? 2 : fittingRows);
  const visible = showAllInsights ? insights : collapsedInsights;
  const remainingInsights = insights.length - collapsedInsights.length;

  return (
    <div className="h-full flex flex-col justify-between gap-2 min-w-0 min-h-0">
      <div
        className={cn(
          "flex-1 min-h-0 flex flex-col gap-1.5",
          showAllInsights ? "overflow-y-auto overflow-x-hidden pr-1 hide-scrollbar" : "overflow-hidden"
        )}
      >
        {visible.map((item) => (
          <div
            key={item.id}
            className="flex items-start gap-2 p-2 rounded-lg bg-accent/30 border border-border/50 hover:border-primary/40 transition-colors group shrink-0"
          >
            <Link href={item.href} className="flex items-start gap-2.5 min-w-0 flex-1">
              <div
                className={cn(
                  "mt-0.5 shrink-0",
                  item.tone === "warning"
                    ? "text-amber-500"
                    : item.tone === "positive"
                      ? "text-emerald-500"
                      : "text-primary"
                )}
              >
                {item.tone === "warning" ? (
                  <AlertTriangle size={14} />
                ) : (
                  <TrendingUp size={14} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <TruncatedLabel
                  text={item.title}
                  className="text-widget-body font-medium text-foreground group-hover:text-primary"
                />
                {tier !== "S" && (
                  <p className="text-widget-meta text-muted-foreground line-clamp-1 mt-0.5">
                    {item.detail}
                  </p>
                )}
              </div>
            </Link>
            {item.anomalyId && (
              <button
                type="button"
                data-swatch="true"
                disabled={isPending}
                onClick={() => handleDismissAnomaly(item.anomalyId!)}
                aria-label="Dismiss alert"
                title="Dismiss alert"
                className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <X size={12} aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
      </div>

      <MoreItemsFooter
        remainingCount={remainingInsights}
        href="/dashboard/reports"
        label="more insights"
        expanded={showAllInsights && remainingInsights > 0}
        onToggle={remainingInsights > 0 ? () => setShowAllInsights((v) => !v) : undefined}
      />
    </div>
  );
}

export function MonthlyRecapWidget({
  transactions = [],
  categories = [],
  aggregates,
  selectedPeriod,
  budgetCycle: propBudgetCycle,
  onSelectPeriod,
  onSelectCategory,
}: {
  widget?: unknown;
  transactions: any[];
  categories: any[];
  aggregates?: DashboardAggregates | null;
  selectedPeriod?: PeriodFilter;
  budgetCycle?: Partial<import("@/lib/budget-cycle").BudgetCycleConfig> | null;
  onSelectPeriod?: (period: PeriodFilter) => void;
  onSelectCategory?: (categoryId: string) => void;
}) {
  const { tier } = useWidgetSize();
  const [showAllHoldings, setShowAllHoldings] = useState(false);
  const prefs = usePreferences();
  const budgetCycle = useMemo(
    () => normalizeBudgetCycleConfig(propBudgetCycle ?? prefs?.budgetCycle ?? DEFAULT_BUDGET_CYCLE),
    [propBudgetCycle, prefs?.budgetCycle]
  );
  const [cycleOffset, setCycleOffset] = useState(-1);
  const [showSplit, setShowSplit] = useState(false);

  const recap = useMemo(() => {
    const active = resolveCycleFromPeriod(selectedPeriod, budgetCycle);
    const prev = shiftCycle(active, cycleOffset, budgetCycle);
    const twoBack = shiftCycle(active, cycleOffset - 1, budgetCycle);

    let incCents = 0;
    let expCents = 0;
    let twoBackExpCents = 0;
    const catMap = new Map<string, { id: string; name: string; cents: number }>();

    const hasAggPrevFlows = Boolean(
      (aggregates?.dailyFlows?.length || aggregates?.dailyWindowStart) &&
        (!aggregates?.dailyWindowStart || prev.start >= aggregates.dailyWindowStart)
    );
    const hasAggTwoBackFlows = Boolean(
      (aggregates?.dailyFlows?.length || aggregates?.dailyWindowStart) &&
        (!aggregates?.dailyWindowStart || twoBack.start >= aggregates.dailyWindowStart)
    );
    const hasAggCatBreakdowns = Boolean(
      aggregates?.dailyBreakdowns &&
        (!aggregates.dailyWindowStart || prev.start >= aggregates.dailyWindowStart)
    );

    if (aggregates?.dailyFlows?.length) {
      for (const f of aggregates.dailyFlows) {
        if (hasAggPrevFlows && f.date >= prev.start && f.date <= prev.end) {
          incCents += f.incomeCents;
          expCents += f.expenseCents;
        } else if (hasAggTwoBackFlows && f.date >= twoBack.start && f.date <= twoBack.end) {
          twoBackExpCents += f.expenseCents;
        }
      }
    }

    if (hasAggCatBreakdowns) {
      for (const f of aggregates!.dailyBreakdowns!) {
        if (f.expenseCents <= 0 || f.date < prev.start || f.date > prev.end) continue;
        const cid = String(f.categoryId || "general");
        const cname = (categories || []).find((c) => c.id === cid)?.name || "General";
        const cur = catMap.get(cid) ?? { id: cid, name: cname, cents: 0 };
        cur.cents += f.expenseCents;
        catMap.set(cid, cur);
      }
    }

    if (!hasAggPrevFlows || !hasAggTwoBackFlows || !hasAggCatBreakdowns) {
      for (const t of transactions || []) {
        if (!t.date || t.type === "transfer" || t.transferGroupId || isIouTransactionType(t.type)) continue;
        const amt = Math.abs(t.amount || 0);
        if (isDateInCycle(t.date, prev)) {
          if (!hasAggPrevFlows) {
            if (t.type === "income") incCents += amt;
            else if (t.type === "expense") expCents += amt;
          }
          if (!hasAggCatBreakdowns && t.type === "expense") {
            const cid = String(t.categoryId || t.category_id || t.category?.id || "general");
            const cname =
              t.category?.name ||
              (categories || []).find((c) => c.id === cid)?.name ||
              "General";
            const cur = catMap.get(cid) ?? { id: cid, name: cname, cents: 0 };
            cur.cents += amt;
            catMap.set(cid, cur);
          }
        } else if (!hasAggTwoBackFlows && isDateInCycle(t.date, twoBack) && t.type === "expense") {
          twoBackExpCents += amt;
        }
      }
    }

    const netCents = incCents - expCents;
    const savingsRate = incCents > 0 ? Math.round(((incCents - expCents) / incCents) * 100) : 0;
    const spendDeltaPct =
      twoBackExpCents > 0
        ? Math.round(((expCents - twoBackExpCents) / twoBackExpCents) * 100)
        : null;
    const topEntry = Array.from(catMap.values()).sort((a, b) => b.cents - a.cents)[0] ?? null;

    return {
      cycle: prev,
      incCents,
      expCents,
      netCents,
      savingsRate,
      spendDeltaPct,
      topCategory: topEntry ? ([topEntry.name, topEntry.cents] as [string, number]) : null,
      topCategoryId: topEntry && topEntry.id !== "general" ? topEntry.id : null,
      hasData: incCents > 0 || expCents > 0,
    };
  }, [selectedPeriod, budgetCycle, aggregates, transactions, categories, cycleOffset]);

  const savingsLabel =
    recap.savingsRate < -99
      ? "Deficit cycle"
      : `${recap.savingsRate}% savings rate`;

  const cycleStepper = (
    <div className="inline-flex items-center gap-0.5 shrink-0">
      <button
        type="button"
        data-swatch="true"
        disabled={cycleOffset <= -12}
        onClick={() => setCycleOffset((o) => Math.max(-12, o - 1))}
        aria-label="Previous recap cycle"
        className="p-0.5 rounded hover:bg-accent text-muted-foreground hover:text-foreground disabled:opacity-35 cursor-pointer"
      >
        <ChevronLeft size={13} aria-hidden="true" />
      </button>
      <button
        type="button"
        data-swatch="true"
        disabled={cycleOffset >= -1}
        onClick={() => setCycleOffset((o) => Math.min(-1, o + 1))}
        aria-label="Next recap cycle"
        className="p-0.5 rounded hover:bg-accent text-muted-foreground hover:text-foreground disabled:opacity-35 cursor-pointer"
      >
        <ChevronRight size={13} aria-hidden="true" />
      </button>
    </div>
  );

  if (!recap.hasData) {
    return (
      <div className="h-full flex flex-col justify-between min-w-0">
        {cycleOffset !== -1 && (
          <div className="flex items-center justify-between text-widget-meta text-muted-foreground shrink-0">
            <span className="truncate">{recap.cycle.label}</span>
            {cycleStepper}
          </div>
        )}
        <div className="flex-1 min-h-0">
          <WidgetEmptyState
            icon={CalendarCheck2}
            title="No prior cycle recap yet"
            description="Once you complete a budget cycle, your monthly scorecard appears here."
            ctaLabel="Open Reports"
            ctaHref="/dashboard/reports"
          />
        </div>
      </div>
    );
  }

  if (tier === "XS") {
    return (
      <div className="h-full flex flex-col justify-center min-w-0">
        <HeroMoney cents={recap.netCents} showSign />
        <p className="text-widget-meta text-muted-foreground truncate mt-0.5">
          {recap.cycle.shortLabel} recap · {recap.savingsRate < -99 ? "deficit" : `${recap.savingsRate}% saved`}
        </p>
      </div>
    );
  }

  if (tier === "S") {
    if (showSplit) {
      return (
        <div className="h-full flex flex-col justify-between gap-1 min-w-0">
          <div className="flex items-center justify-between gap-2 pb-1 border-b border-border/50 text-widget-meta">
            <span className="font-semibold text-foreground truncate">{recap.cycle.shortLabel} split</span>
            <div className="flex items-center gap-1 shrink-0">
              {cycleStepper}
              <button
                type="button"
                data-swatch="true"
                onClick={() => setShowSplit(false)}
                aria-label="Back to Cycle Recap summary"
                className="px-1.5 py-0.5 rounded-md bg-accent/60 hover:bg-accent text-[11px] font-medium text-foreground cursor-pointer"
              >
                Back
              </button>
            </div>
          </div>
          <div className="space-y-0.5 text-[11px] font-numbers">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground font-sans">Income</span>
              <span className="font-medium text-emerald-600 dark:text-emerald-400">
                +<Money cents={recap.incCents} />
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground font-sans">Spent</span>
              <span className="font-medium text-foreground">
                -<Money cents={recap.expCents} />
              </span>
            </div>
            {recap.topCategory && (
              <div className="flex items-center justify-between gap-2 pt-0.5 border-t border-border/40 font-sans">
                <span className="text-muted-foreground truncate">Top: {recap.topCategory[0]}</span>
                <span className="font-numbers font-medium shrink-0">
                  <Money cents={recap.topCategory[1]} />
                </span>
              </div>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="h-full flex flex-col justify-between gap-1 min-w-0">
        <div className="min-w-0">
          <HeroMoney cents={recap.netCents} showSign />
          <div className="flex items-center justify-between gap-1 mt-0.5 text-widget-meta">
            {onSelectPeriod ? (
              <button
                type="button"
                data-swatch="true"
                onClick={() =>
                  onSelectPeriod(createCyclePeriod(recap.cycle, "cycle", budgetCycle))
                }
                aria-label={`View ${recap.cycle.label} on dashboard`}
                title={`Switch dashboard period to ${recap.cycle.label}`}
                className="text-muted-foreground hover:text-primary hover:underline truncate cursor-pointer text-left"
              >
                Net saved in {recap.cycle.label}
              </button>
            ) : (
              <p className="text-muted-foreground truncate">
                Net saved in {recap.cycle.label}
              </p>
            )}
            {cycleStepper}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-widget-meta pt-1 border-t border-border/50 shrink-0">
          <button
            type="button"
            data-swatch="true"
            aria-expanded={showSplit}
            aria-label="Toggle Cycle Recap breakdown"
            onClick={() => setShowSplit(true)}
            className="font-numbers font-medium text-primary hover:underline cursor-pointer truncate text-left"
          >
            {savingsLabel}
          </button>
          {recap.spendDeltaPct !== null && (
            <span
              className={cn(
                "font-numbers font-medium shrink-0",
                recap.spendDeltaPct <= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              )}
            >
              {recap.spendDeltaPct > 0 ? "+" : ""}
              {recap.spendDeltaPct}% spend
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col justify-between gap-2 min-w-0 min-h-0">
      <div className="flex items-start justify-between gap-2 pb-1.5 border-b border-border/50 shrink-0">
        <div className="min-w-0">
          <HeroMoney cents={recap.netCents} showSign />
          <div className="flex items-center gap-1.5 text-widget-meta">
            {onSelectPeriod ? (
              <button
                type="button"
                data-swatch="true"
                onClick={() =>
                  onSelectPeriod(createCyclePeriod(recap.cycle, "cycle", budgetCycle))
                }
                aria-label={`View ${recap.cycle.label} on dashboard`}
                className="text-muted-foreground hover:text-primary hover:underline truncate cursor-pointer"
              >
                {recap.cycle.rangeLabel} · {savingsLabel}
              </button>
            ) : (
              <p className="text-muted-foreground truncate">
                {recap.cycle.rangeLabel} · {savingsLabel}
              </p>
            )}
            {cycleStepper}
          </div>
        </div>
        {recap.spendDeltaPct !== null && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-widget-meta font-numbers font-medium shrink-0",
              recap.spendDeltaPct <= 0
                ? "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                : "bg-rose-500/12 text-rose-600 dark:text-rose-400"
            )}
          >
            {recap.spendDeltaPct <= 0 ? <ArrowDownRight size={11} /> : <ArrowUpRight size={11} />}
            {Math.abs(recap.spendDeltaPct)}% spend
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5 py-1">
        <div className="p-2 rounded-lg bg-accent/35 border border-border/50 min-w-0">
          <span className="text-widget-meta text-muted-foreground block">Income</span>
          <span className="text-widget-stat font-semibold font-numbers truncate block">
            <Money cents={recap.incCents} />
          </span>
        </div>
        <div className="p-2 rounded-lg bg-accent/35 border border-border/50 min-w-0">
          <span className="text-widget-meta text-muted-foreground block">Spent</span>
          <span className="text-widget-stat font-semibold font-numbers truncate block">
            <Money cents={recap.expCents} />
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border/50 text-widget-meta">
        {recap.topCategory ? (
          recap.topCategoryId && onSelectCategory ? (
            <button
              type="button"
              data-swatch="true"
              onClick={() => onSelectCategory(recap.topCategoryId!)}
              className="text-muted-foreground hover:text-primary truncate cursor-pointer text-left"
            >
              Top spend: <strong className="text-foreground">{recap.topCategory[0]}</strong> (
              <Money cents={recap.topCategory[1]} />)
            </button>
          ) : (
            <span className="text-muted-foreground truncate">
              Top spend: <strong className="text-foreground">{recap.topCategory[0]}</strong> (
              <Money cents={recap.topCategory[1]} />)
            </span>
          )
        ) : (
          <span className="text-muted-foreground">Full breakdown in Reports</span>
        )}
        <Link
          href="/dashboard/reports"
          className="text-primary font-semibold hover:underline shrink-0 inline-flex items-center gap-0.5"
        >
          AI Recap <ArrowUpRight size={11} />
        </Link>
      </div>
    </div>
  );
}

export function PortfolioHoldingsWidget({
  holdings = [],
  marketData = null,
}: {
  widget?: unknown;
  holdings?: any[];
  marketData?: NepseHomePageData | null;
}) {
  const { tier } = useWidgetSize();
  const [showAllHoldings, setShowAllHoldings] = useState(false);

  const portfolio = useMemo(() => {
    const prices = Array.isArray(marketData?.allStocks) ? marketData!.allStocks : [];
    const priceMap = new Map(prices.map((s) => [s.symbol.toUpperCase(), s]));

    const rows = (holdings || [])
      .map((h) => {
        const stock = priceMap.get(String(h.symbol || "").toUpperCase());
        const qty = Number(h.quantity || 0);
        const costPerSharePaisa = Number(h.avgBuyPrice || 0);
        const ltpPaisa = stock?.ltp != null ? toMinorUnits(Number(stock.ltp)) : costPerSharePaisa;
        const valPaisa = qty * ltpPaisa;
        const costPaisa = qty * costPerSharePaisa;
        const pctChange = costPerSharePaisa > 0 ? ((ltpPaisa - costPerSharePaisa) / costPerSharePaisa) * 100 : 0;

        return {
          symbol: h.symbol,
          companyName: stock?.companyName || h.companyName || h.symbol,
          quantity: qty,
          totalValue: valPaisa / 100,
          totalCost: costPaisa / 100,
          totalValueCents: valPaisa,
          totalCostCents: costPaisa,
          pctChange,
        };
      })
      .sort((a, b) => b.totalValueCents - a.totalValueCents);

    const totalValueCents = rows.reduce((sum, r) => sum + r.totalValueCents, 0);
    const totalCostCents = rows.reduce((sum, r) => sum + r.totalCostCents, 0);
    const totalReturnPct = totalCostCents > 0 ? ((totalValueCents - totalCostCents) / totalCostCents) * 100 : 0;

    return {
      rows,
      totalValueCents,
      pnlCents: totalValueCents - totalCostCents,
      totalReturnPct,
    };
  }, [holdings, marketData]);

  const fittingRows = useFittingRowCount({
    reservedPx: tier === "L" || tier === "XL" ? 96 : 34,
    rowHeightPx: 44,
    minRows: 2,
    maxRows: 7,
  });

  if (portfolio.rows.length === 0) {
    return (
      <WidgetEmptyState
        icon={Briefcase}
        title="No equity holdings"
        description="Add NEPSE stocks to your portfolio to track live value and returns."
        ctaLabel="Open Portfolio"
        ctaHref="/dashboard/investments/portfolios"
      />
    );
  }

  const isPosTotal = portfolio.totalReturnPct >= 0;

  if (tier === "XS") {
    return (
      <div className="h-full flex flex-col justify-center min-w-0">
        <HeroMoney cents={portfolio.totalValueCents} />
        <p
          className={cn(
            "text-widget-meta font-numbers font-semibold truncate mt-0.5",
            isPosTotal ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
          )}
        >
          {isPosTotal ? "+" : ""}
          {portfolio.totalReturnPct.toFixed(2)}% ({portfolio.rows.length} stocks)
        </p>
      </div>
    );
  }

  if (tier === "S") {
    const top = portfolio.rows[0];
    return (
      <div className="h-full flex flex-col justify-between gap-1.5 min-w-0">
        <div>
          <HeroMoney cents={portfolio.totalValueCents} />
          <div className="flex items-center gap-1.5 mt-0.5 text-widget-meta font-numbers">
            <span
              className={cn(
                "font-semibold inline-flex items-center",
                isPosTotal ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
              )}
            >
              {isPosTotal ? <TrendingUp size={12} className="mr-0.5" /> : <TrendingDown size={12} className="mr-0.5" />}
              {isPosTotal ? "+" : ""}
              {portfolio.totalReturnPct.toFixed(2)}%
            </span>
            <span className="text-muted-foreground truncate">unrealized</span>
          </div>
        </div>

        <div className="flex items-center justify-between text-widget-meta pt-1 border-t border-border/50">
          <span className="font-semibold text-foreground">{top.symbol}</span>
          <span className="font-numbers text-muted-foreground">
            <Money cents={top.totalValueCents} />
          </span>
        </div>
      </div>
    );
  }

  const collapsedHoldings = portfolio.rows.slice(0, fittingRows);
  const visible = showAllHoldings ? portfolio.rows : collapsedHoldings;
  const remainingHoldings = portfolio.rows.length - collapsedHoldings.length;
  const mkt = marketData?.marketStatus;

  return (
    <div className="h-full flex flex-col justify-between gap-2 min-w-0 min-h-0">
      {(tier === "L" || tier === "XL") && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-border/50 shrink-0">
          <div className="flex items-center gap-3">
            <div>
              <span className="text-widget-meta text-muted-foreground block">Portfolio</span>
              <span className="text-widget-stat font-semibold font-numbers">
                <Money cents={portfolio.totalValueCents} />
              </span>
            </div>
            <div className="pl-3 border-l border-border/60">
              <span className="text-widget-meta text-muted-foreground block">Return</span>
              <span
                className={cn(
                  "text-widget-stat font-semibold font-numbers",
                  isPosTotal ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                )}
              >
                {isPosTotal ? "+" : ""}
                {portfolio.totalReturnPct.toFixed(2)}%
              </span>
            </div>
          </div>

          {mkt && (
            <div className="flex items-center gap-2 text-widget-meta">
              <span className="font-numbers font-medium text-muted-foreground">
                NEPSE {mkt.nepseIndex.toLocaleString("en-IN", { maximumFractionDigits: 1 })}
              </span>
              <MarketStatusBadge status={mkt.status} />
            </div>
          )}
        </div>
      )}

      <div
        className={cn(
          "flex-1 min-h-0 flex flex-col gap-1",
          showAllHoldings ? "overflow-y-auto overflow-x-hidden pr-1 hide-scrollbar" : "overflow-hidden"
        )}
      >
        {visible.map((h) => {
          const isPos = h.pctChange >= 0;
          return (
            <Link
              key={h.symbol}
              href={`/dashboard/investments/stocks/${h.symbol}`}
              className="flex items-center justify-between gap-2.5 py-1.5 px-2 -mx-2 rounded-lg hover:bg-accent/45 transition-colors group shrink-0"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CompanyLogo symbol={h.symbol} name={h.companyName} size={26} />
                <div className="min-w-0">
                  <span className="text-widget-body font-semibold text-foreground group-hover:text-primary transition-colors block truncate">
                    {h.symbol}
                  </span>
                  <span className="text-widget-meta text-muted-foreground font-numbers block">
                    {h.quantity} shares
                  </span>
                </div>
              </div>

              <div className="text-right shrink-0">
                <p className="font-numbers text-widget-body font-semibold text-foreground">
                  <Money cents={h.totalValueCents} />
                </p>
                <p
                  className={cn(
                    "text-[10px] font-numbers font-semibold",
                    isPos ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                  )}
                >
                  {isPos ? "+" : ""}
                  {h.pctChange.toFixed(2)}%
                </p>
              </div>
            </Link>
          );
        })}
      </div>

      <MoreItemsFooter
        remainingCount={remainingHoldings}
        href="/dashboard/investments/portfolios"
        label="more holdings"
        expanded={showAllHoldings && remainingHoldings > 0}
        onToggle={remainingHoldings > 0 ? () => setShowAllHoldings((v) => !v) : undefined}
      />
    </div>
  );
}
