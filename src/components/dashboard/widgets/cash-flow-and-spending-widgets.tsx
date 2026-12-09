"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { addDays, format, parseISO } from "date-fns";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  PieChart as PieIcon,
  TrendingDown,
} from "lucide-react";
import { Money } from "@/components/ui/money";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
import {
  DEFAULT_BUDGET_CYCLE,
  getCycleProgress,
  normalizeBudgetCycleConfig,
  shiftCycle,
  toLocalDateString,
} from "@/lib/budget-cycle";
import { formatCompactAxisTick } from "@/lib/currency";
import { calculateSavingsRate } from "@/lib/financial";
import { isIouTransactionType } from "@/lib/ious";
import type { DashboardAggregates } from "@/types/finance";
import { resolveCycleFromPeriod } from "../CycleProgressCard";
import type { PeriodFilter } from "../DashboardDateFilter";
import {
  HeroMoney,
  MiniSparkline,
  MoreItemsFooter,
  TruncatedLabel,
  WidgetEmptyState,
} from "../widget-primitives";
import { useFittingRowCount, useWidgetSize } from "../widget-size-context";
import { buildDailySeries, buildMonthlySeries } from "./widget-utils";
import { cn } from "cn";

export function CashFlowWidget({
  transactions = [],
  periodTransactions,
  aggregates,
  budgetCycle: propBudgetCycle,
}: {
  widget?: unknown;
  transactions: any[];
  periodTransactions?: any[];
  aggregates?: DashboardAggregates | null;
  budgetCycle?: Partial<import("@/lib/budget-cycle").BudgetCycleConfig> | null;
}) {
  const { tier, width } = useWidgetSize();
  const { currencySymbol, formatCurrency, budgetCycle: ctxBudgetCycle } = usePreferences();
  const budgetCycle = propBudgetCycle ?? ctxBudgetCycle;
  const { isPrivacyMode, settings: privacySettings } = usePrivacy();
  const [timeframe, setTimeframe] = useState<"1M" | "6M" | "1Y">("6M");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const series = useMemo(() => {
    const buckets =
      timeframe === "1M"
        ? buildDailySeries(transactions, aggregates, 30)
        : buildMonthlySeries(
            transactions,
            aggregates,
            timeframe === "1Y" ? 12 : 6,
            new Date(),
            timeframe === "1Y",
            budgetCycle
          ).map((m) => ({ ...m, name: m.monthName }));

    return buckets.map((b) => ({
      name: b.name,
      incomeCents: b.incomeCents,
      expenseCents: b.expenseCents,
      netCents: b.incomeCents - b.expenseCents,
      income: b.incomeCents / 100,
      expense: b.expenseCents / 100,
      net: (b.incomeCents - b.expenseCents) / 100,
    }));
  }, [timeframe, transactions, aggregates, budgetCycle]);

  const periodStats = useMemo(() => {
    const source = periodTransactions ?? transactions;
    let inc = 0;
    let exp = 0;
    for (const t of source || []) {
      if (t.type === "transfer" || Boolean(t.transferGroupId) || isIouTransactionType(t.type)) continue;
      if (t.type === "income") inc += Math.abs(t.amount || 0);
      else if (t.type === "expense") exp += Math.abs(t.amount || 0);
    }
    if (inc === 0 && exp === 0 && series.length > 0) {
      const latest = series[series.length - 1];
      inc = latest.incomeCents;
      exp = latest.expenseCents;
    }
    const net = inc - exp;
    const savingsRate = calculateSavingsRate(inc, exp);
    return { inc, exp, net, savingsRate };
  }, [periodTransactions, transactions, series]);

  const hasAnyFlow =
    periodStats.inc > 0 ||
    periodStats.exp > 0 ||
    series.some((d) => d.incomeCents > 0 || d.expenseCents > 0);

  if (!hasAnyFlow) {
    return (
      <WidgetEmptyState
        icon={Activity}
        title="No cash flow recorded"
        description="Log income and expenses to visualize net cash generated."
        ctaLabel="Add Transaction"
        ctaHref="/dashboard/transactions"
      />
    );
  }

  if (tier === "XS") {
    return (
      <div className="h-full flex flex-col justify-center min-w-0">
        <HeroMoney
          cents={periodStats.net}
          showSign
          className={
            periodStats.net >= 0
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-rose-600 dark:text-rose-400"
          }
        />
        <p className="text-widget-meta text-muted-foreground truncate mt-0.5">
          Net cash flow · {periodStats.savingsRate.toFixed(0)}% saved
        </p>
      </div>
    );
  }

  if (tier === "S") {
    const scrub = hoverIdx !== null && series[hoverIdx] ? series[hoverIdx] : null;
    const netDisplay = scrub ? scrub.netCents : periodStats.net;
    const inDisplay = scrub ? scrub.incomeCents : periodStats.inc;
    const outDisplay = scrub ? scrub.expenseCents : periodStats.exp;

    return (
      <div className="h-full flex flex-col justify-between gap-1.5 min-w-0">
        <div>
          <HeroMoney cents={netDisplay} showSign />
          <div className="flex items-center gap-3 mt-1 text-widget-meta font-numbers">
            {scrub && <span className="font-sans font-medium text-primary shrink-0">{scrub.name}</span>}
            <span className="text-emerald-600 dark:text-emerald-400 truncate">
              +<Money cents={inDisplay} />
            </span>
            <span className="text-muted-foreground truncate">
              -<Money cents={outDisplay} />
            </span>
          </div>
        </div>
        <MiniSparkline
          values={series.map((s) => s.net)}
          color={netDisplay >= 0 ? "#10B981" : "var(--destructive)"}
          activeIndex={hoverIdx}
          onHoverIndex={setHoverIdx}
          ariaLabel="Cash flow net trend"
        />
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col justify-between gap-2 min-w-0 min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-border/50 shrink-0">
        <div className="flex items-center gap-3 sm:gap-4 flex-wrap min-w-0">
          <div>
            <span className="text-widget-meta text-muted-foreground block">Net</span>
            <span
              className={cn(
                "text-widget-stat font-semibold font-numbers",
                periodStats.net >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              )}
            >
              <Money cents={periodStats.net} showSign />
            </span>
          </div>
          <div className="pl-3 border-l border-border/60">
            <span className="text-widget-meta text-muted-foreground block">In</span>
            <span className="text-widget-stat font-semibold font-numbers text-foreground">
              <Money cents={periodStats.inc} />
            </span>
          </div>
          <div className="pl-3 border-l border-border/60">
            <span className="text-widget-meta text-muted-foreground block">Out</span>
            <span className="text-widget-stat font-semibold font-numbers text-foreground">
              <Money cents={periodStats.exp} />
            </span>
          </div>
          {(tier === "L" || tier === "XL") && periodStats.inc > 0 && (
            <div className="pl-3 border-l border-border/60">
              <span className="text-widget-meta text-muted-foreground block">Saved</span>
              <span className="text-widget-stat font-semibold font-numbers text-primary">
                {periodStats.savingsRate.toFixed(1)}%
              </span>
            </div>
          )}
        </div>

        <div
          role="group"
          aria-label="Cash flow timeframe"
          className="flex items-center gap-1 bg-accent/35 p-0.5 rounded-lg border border-border/50 shrink-0"
        >
          {(["1M", "6M", "1Y"] as const).map((tf) => (
            <button
              key={tf}
              type="button"
              data-swatch="true"
              onClick={() => setTimeframe(tf)}
              className={cn(
                "px-2 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer",
                timeframe === tf
                  ? "bg-background text-foreground shadow-2xs font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      <div
        className={cn(
          "flex-1 min-h-[120px] w-full transition-[filter,opacity] duration-200 motion-reduce:transition-none",
          isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none"
        )}
      >
        <ResponsiveContainer width="100%" height="100%">
          {timeframe === "1M" ? (
            <AreaChart data={series} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="cfNetGradV2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.45} />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                interval="preserveStartEnd"
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              />
              {width >= 360 && (
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={isPrivacyMode ? 8 : currencySymbol.length > 1 ? 64 : 50}
                  tick={isPrivacyMode ? false : { fill: "var(--muted-foreground)", fontSize: 11 }}
                  tickFormatter={(v) =>
                    isPrivacyMode ? "" : formatCompactAxisTick(Number(v || 0), currencySymbol)
                  }
                />
              )}
              {!isPrivacyMode && (
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                  formatter={(v: any) => [
                    formatCurrency(Math.round(Number(v || 0) * 100)),
                    "Net Cash Flow",
                  ]}
                />
              )}
              <Area
                type="monotone"
                dataKey="net"
                stroke="#10B981"
                strokeWidth={2}
                fill="url(#cfNetGradV2)"
              />
            </AreaChart>
          ) : (
            <BarChart data={series} margin={{ top: 8, right: 6, left: 0, bottom: 0 }} barGap={3}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.45} />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                interval={width < 400 ? 1 : 0}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              />
              {width >= 360 && (
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={isPrivacyMode ? 8 : currencySymbol.length > 1 ? 64 : 50}
                  tick={isPrivacyMode ? false : { fill: "var(--muted-foreground)", fontSize: 11 }}
                  tickFormatter={(v) =>
                    isPrivacyMode ? "" : formatCompactAxisTick(Number(v || 0), currencySymbol)
                  }
                />
              )}
              {!isPrivacyMode && (
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                  cursor={{ fill: "var(--accent)", opacity: 0.35 }}
                  formatter={(val: any, name: any) => [
                    formatCurrency(Math.round(Number(val || 0) * 100)),
                    name === "income" ? "Income" : "Expense",
                  ]}
                />
              )}
              <Bar dataKey="income" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={28} />
              <Bar dataKey="expense" fill="var(--muted-foreground)" opacity={0.45} radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

const FALLBACK_COLORS = [
  "#5B8CFF",
  "#34D399",
  "#818CF8",
  "#38BDF8",
  "#F472B6",
  "#F59E0B",
];

export function CategorySpendingWidget({
  transactions = [],
  categories = [],
  aggregates = null,
  selectedPeriod,
  budgetCycle: propBudgetCycle,
  settings,
  selectedCategoryId = null,
  onSelectCategory,
}: {
  widget?: unknown;
  transactions: any[];
  categories: any[];
  aggregates?: DashboardAggregates | null;
  selectedPeriod?: PeriodFilter;
  budgetCycle?: Partial<import("@/lib/budget-cycle").BudgetCycleConfig> | null;
  settings?: Record<string, unknown>;
  selectedCategoryId?: string | null;
  onSelectCategory?: (categoryId: string) => void;
}) {
  const { tier, width } = useWidgetSize();
  const prefs = usePreferences();
  const { formatCurrency } = prefs;
  const { isPrivacyMode, settings: privacySettings } = usePrivacy();
  const [showAll, setShowAll] = useState(false);
  const chartType = settings?.chartType === "bar" ? "bar" : "donut";
  const resolvedBudgetCycle = useMemo(
    () => normalizeBudgetCycleConfig(propBudgetCycle ?? prefs?.budgetCycle ?? DEFAULT_BUDGET_CYCLE),
    [propBudgetCycle, prefs?.budgetCycle]
  );

  const data = useMemo(() => {
    const map = new Map<string, { id: string; name: string; color: string; valueCents: number }>();
    let totalCents = 0;

    const addCat = (catIdRaw: string | null | undefined, amtCents: number, txCatObj?: any) => {
      if (!amtCents) return;
      const catObj = txCatObj || (catIdRaw ? categories.find((c) => c.id === catIdRaw) : null);
      if (!catObj && !catIdRaw) return;
      const key = String(catObj?.id || catIdRaw);
      const name = catObj?.name || "Uncategorized";
      const color = catObj?.color || FALLBACK_COLORS[map.size % FALLBACK_COLORS.length];
      const cur = map.get(key) ?? { id: key, name, color, valueCents: 0 };
      cur.valueCents += amtCents;
      map.set(key, cur);
      totalCents += amtCents;
    };

    let usedAgg = false;
    if (aggregates && selectedPeriod && (aggregates.dailyBreakdowns || aggregates.monthlyBreakdowns)) {
      const canDaily = (startDate: string) =>
        Boolean(aggregates.dailyBreakdowns && (!aggregates.dailyWindowStart || startDate >= aggregates.dailyWindowStart));

      if (selectedPeriod.type === "all" && aggregates.monthlyBreakdowns) {
        usedAgg = true;
        for (const b of aggregates.monthlyBreakdowns) {
          addCat(b.categoryId, b.expenseCents);
        }
      } else if (selectedPeriod.type === "last30days") {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        const cutoff = toLocalDateString(thirtyDaysAgo);
        if (canDaily(cutoff)) {
          usedAgg = true;
          for (const b of aggregates.dailyBreakdowns!) {
            if (b.date >= cutoff) addCat(b.categoryId, b.expenseCents);
          }
        }
      } else if (selectedPeriod.type === "ytd") {
        const ytdPrefix = `${selectedPeriod.year}-`;
        if (canDaily(`${ytdPrefix}01-01`)) {
          usedAgg = true;
          for (const b of aggregates.dailyBreakdowns!) {
            if (b.date.startsWith(ytdPrefix)) addCat(b.categoryId, b.expenseCents);
          }
        } else if (aggregates.monthlyBreakdowns) {
          usedAgg = true;
          for (const b of aggregates.monthlyBreakdowns) {
            if (b.year === selectedPeriod.year) addCat(b.categoryId, b.expenseCents);
          }
        }
      } else if (selectedPeriod.type === "cycle" || selectedPeriod.type === "month") {
        const range =
          selectedPeriod.start && selectedPeriod.end
            ? { start: selectedPeriod.start, end: selectedPeriod.end }
            : resolveCycleFromPeriod(selectedPeriod, resolvedBudgetCycle);
        if (canDaily(range.start)) {
          usedAgg = true;
          for (const b of aggregates.dailyBreakdowns!) {
            if (b.date >= range.start && b.date <= range.end) addCat(b.categoryId, b.expenseCents);
          }
        } else if (selectedPeriod.type === "month" && aggregates.monthlyBreakdowns) {
          usedAgg = true;
          for (const b of aggregates.monthlyBreakdowns) {
            if (b.year === selectedPeriod.year && b.month === selectedPeriod.month) {
              addCat(b.categoryId, b.expenseCents);
            }
          }
        }
      }
    }

    if (!usedAgg) {
      for (const t of transactions || []) {
        const transferGroupId = t.transferGroupId || t.transfer_group_id;
        if (t.type !== "expense" || Boolean(transferGroupId) || isIouTransactionType(t.type)) continue;
        const catId = t.categoryId || t.category_id || t.category?.id;
        addCat(catId, Math.abs(t.amount || 0), t.category);
      }
    }

    const items = Array.from(map.values())
      .sort((a, b) => b.valueCents - a.valueCents)
      .map((it, idx) => ({
        ...it,
        color: it.color || FALLBACK_COLORS[idx % FALLBACK_COLORS.length],
        value: it.valueCents / 100,
        pct: totalCents > 0 ? Math.round((it.valueCents / totalCents) * 100) : 0,
      }));

    return { items, totalCents };
  }, [transactions, categories, aggregates, selectedPeriod, resolvedBudgetCycle]);

  const sideBySide = chartType === "donut" && (tier === "L" || tier === "XL") && width >= 460;
  const fittingRows = useFittingRowCount({
    reservedPx: chartType === "bar" ? 48 : sideBySide ? 40 : 155,
    rowHeightPx: chartType === "bar" ? 42 : 34,
    minRows: 2,
    maxRows: 7,
  });

  if (data.items.length === 0) {
    return (
      <WidgetEmptyState
        icon={PieIcon}
        title="No expenses found"
        description="Categorized expenses for this period will appear here."
        ctaLabel="Add Expense"
        ctaHref="/dashboard/transactions"
      />
    );
  }

  const top = data.items[0];

  if (tier === "XS") {
    return (
      <div className="h-full flex flex-col justify-center min-w-0">
        <HeroMoney cents={top.valueCents} />
        <p className="text-widget-meta text-muted-foreground truncate mt-0.5">
          {top.name} ({top.pct}% of spend)
        </p>
      </div>
    );
  }

  if (tier === "S") {
    return (
      <div className="h-full flex flex-col justify-between gap-2 min-w-0">
        <div>
          <HeroMoney cents={data.totalCents} />
          <div className="h-2 w-full rounded-full overflow-hidden flex mt-2 bg-accent/50">
            {data.items.slice(0, 5).map((item) => (
              <div
                key={item.name}
                style={{ width: `${Math.max(4, item.pct)}%`, backgroundColor: item.color }}
                title={`${item.name}: ${item.pct}%`}
              />
            ))}
          </div>
        </div>

        <div className="space-y-1">
          {data.items.slice(0, 2).map((cat) => (
            <div key={cat.name} className="flex items-center justify-between gap-2 text-widget-meta">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                <TruncatedLabel text={cat.name} className="text-foreground font-medium" />
              </div>
              <span className="font-numbers text-muted-foreground shrink-0">
                <Money cents={cat.valueCents} />
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const collapsedVisible = data.items.slice(0, fittingRows);
  const visible = showAll ? data.items : collapsedVisible;
  const remainingCount = data.items.length - collapsedVisible.length;

  const donutSlices = useMemo(() => {
    if (data.items.length <= 6) return data.items;
    const head = data.items.slice(0, 6);
    const tail = data.items.slice(6);
    const otherCents = tail.reduce((sum, it) => sum + it.valueCents, 0);
    return [
      ...head,
      {
        id: "__other__",
        name: `Other (${tail.length})`,
        color: "var(--muted-foreground)",
        valueCents: otherCents,
        value: otherCents / 100,
        pct: data.totalCents > 0 ? Math.round((otherCents / data.totalCents) * 100) : 0,
      },
    ];
  }, [data.items, data.totalCents]);

  if (chartType === "bar") {
    return (
      <div className="h-full flex flex-col justify-between gap-2 min-w-0 min-h-0">
        <div className="flex items-baseline justify-between gap-2 pb-1 border-b border-border/40 shrink-0">
          <span className="text-widget-meta text-muted-foreground">Total spent</span>
          <span className="text-widget-stat font-semibold font-numbers text-foreground truncate">
            <Money cents={data.totalCents} variant="display" />
          </span>
        </div>

        <div
          className={cn(
            "flex-1 min-h-0 space-y-2",
            showAll ? "overflow-y-auto overflow-x-hidden pr-1 hide-scrollbar" : "overflow-hidden"
          )}
        >
          {visible.map((cat) => {
            const isSelected = Boolean(selectedCategoryId && selectedCategoryId === cat.id);
            const isDimmed = Boolean(selectedCategoryId && !isSelected);
            const rowContent = (
              <>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <TruncatedLabel
                      text={cat.name}
                      className="text-widget-body font-medium text-foreground group-hover:text-primary"
                    />
                  </div>
                  <span className="text-widget-meta font-numbers text-foreground shrink-0">
                    <Money cents={cat.valueCents} /> ({cat.pct}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-accent/55 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-[width] duration-200"
                    style={{ width: `${Math.max(4, cat.pct)}%`, backgroundColor: cat.color }}
                  />
                </div>
              </>
            );
            return onSelectCategory ? (
              <button
                key={cat.id}
                type="button"
                data-swatch="true"
                aria-pressed={isSelected}
                onClick={() => onSelectCategory(cat.id)}
                className={cn(
                  "block w-full text-left py-1 px-1.5 -mx-1.5 rounded-lg transition-all group cursor-pointer",
                  isSelected
                    ? "bg-primary/10 ring-1 ring-primary/40"
                    : "hover:bg-accent/35",
                  isDimmed && "opacity-55"
                )}
              >
                {rowContent}
              </button>
            ) : (
              <Link
                key={cat.id}
                href="/dashboard/budgets"
                className="block py-0.5 rounded-lg hover:bg-accent/35 transition-colors group"
              >
                {rowContent}
              </Link>
            );
          })}
        </div>

        <MoreItemsFooter
          remainingCount={remainingCount}
          href="/dashboard/budgets"
          label="more categories"
          expanded={showAll && remainingCount > 0}
          onToggle={remainingCount > 0 ? () => setShowAll((v) => !v) : undefined}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "h-full flex gap-3 min-w-0 min-h-0",
        sideBySide ? "flex-row items-center" : "flex-col justify-between"
      )}
    >
      {/* Responsive percentage-radius Donut */}
      <div
        className={cn(
          "relative flex items-center justify-center shrink-0",
          sideBySide ? "w-[42%] max-w-[210px] h-full min-h-[140px]" : "w-full h-[126px]"
        )}
      >
        <div
          className={cn(
            "w-full h-full transition-[filter,opacity] duration-200 motion-reduce:transition-none",
            isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none"
          )}
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1} initialDimension={{ width: 280, height: 140 }}>
            <PieChart>
              {!isPrivacyMode && (
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                  formatter={(value: any, _name: any, props: any) => [
                    formatCurrency(Math.round(Number(value || 0) * 100)),
                    props?.payload?.name || "Spent",
                  ]}
                />
              )}
              <Pie
                data={donutSlices}
                cx="50%"
                cy="50%"
                innerRadius="66%"
                outerRadius="90%"
                paddingAngle={2}
                dataKey="value"
                stroke="none"
                isAnimationActive={false}
                onClick={(entry: any) => {
                  const id = entry?.id ?? entry?.payload?.id;
                  if (id && id !== "__other__" && onSelectCategory) onSelectCategory(String(id));
                }}
                className={onSelectCategory ? "cursor-pointer" : undefined}
              >
                {donutSlices.map((entry) => (
                  <Cell
                    key={entry.id}
                    fill={entry.color}
                    fillOpacity={selectedCategoryId && entry.id !== selectedCategoryId ? 0.35 : 1}
                  />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-2 text-center">
          <span className="text-sm font-semibold font-numbers leading-none text-foreground">
            {top.pct}%
          </span>
          <span className="text-[10px] text-muted-foreground mt-0.5 truncate max-w-[64px]">
            {top.name}
          </span>
        </div>
      </div>

      {/* Category Breakdown List */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col justify-between h-full overflow-hidden">
        <div className="flex items-baseline justify-between gap-2 pb-1 mb-1 border-b border-border/40 shrink-0">
          <span className="text-widget-meta text-muted-foreground">Total spent</span>
          <span className="text-widget-stat font-semibold font-numbers text-foreground truncate">
            <Money cents={data.totalCents} variant="display" />
          </span>
        </div>
        <div
          className={cn(
            "space-y-1 flex-1 min-h-0",
            showAll ? "overflow-y-auto overflow-x-hidden pr-1 hide-scrollbar" : "overflow-hidden"
          )}
        >
          {visible.map((cat) => {
            const isSelected = Boolean(selectedCategoryId && selectedCategoryId === cat.id);
            const isDimmed = Boolean(selectedCategoryId && !isSelected);
            const rowInner = (
              <>
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color }}
                  />
                  <TruncatedLabel
                    text={cat.name}
                    className="text-widget-body font-medium text-foreground group-hover:text-primary transition-colors"
                  />
                </div>
                <div className="flex items-center gap-2 font-numbers shrink-0">
                  <span className="text-widget-body font-medium text-foreground">
                    <Money cents={cat.valueCents} />
                  </span>
                  <span className="text-widget-meta text-muted-foreground w-8 text-right">
                    {cat.pct}%
                  </span>
                </div>
              </>
            );
            return onSelectCategory ? (
              <button
                key={cat.id}
                type="button"
                data-swatch="true"
                aria-pressed={isSelected}
                onClick={() => onSelectCategory(cat.id)}
                className={cn(
                  "flex w-full text-left items-center justify-between gap-2 py-1 px-1.5 -mx-1.5 rounded-lg transition-all group cursor-pointer",
                  isSelected
                    ? "bg-primary/10 ring-1 ring-primary/40"
                    : "hover:bg-accent/45",
                  isDimmed && "opacity-55"
                )}
              >
                {rowInner}
              </button>
            ) : (
              <Link
                key={cat.id}
                href="/dashboard/budgets"
                className="flex items-center justify-between gap-2 py-1 px-1.5 -mx-1.5 rounded-lg hover:bg-accent/45 transition-colors group"
              >
                {rowInner}
              </Link>
            );
          })}
        </div>

        <MoreItemsFooter
          remainingCount={remainingCount}
          href="/dashboard/budgets"
          label="more categories"
          expanded={showAll && remainingCount > 0}
          onToggle={remainingCount > 0 ? () => setShowAll((v) => !v) : undefined}
        />
      </div>
    </div>
  );
}

export function SpendingTrendWidget({
  transactions = [],
  aggregates,
  selectedPeriod,
  budgetCycle: propBudgetCycle,
}: {
  widget?: unknown;
  transactions: any[];
  aggregates?: DashboardAggregates | null;
  selectedPeriod?: PeriodFilter;
  budgetCycle?: Partial<import("@/lib/budget-cycle").BudgetCycleConfig> | null;
}) {
  const { tier, width } = useWidgetSize();
  const { currencySymbol, formatCurrency, budgetCycle: ctxBudgetCycle } = usePreferences();
  const budgetCycle = useMemo(
    () => normalizeBudgetCycleConfig(propBudgetCycle ?? ctxBudgetCycle ?? DEFAULT_BUDGET_CYCLE),
    [propBudgetCycle, ctxBudgetCycle]
  );
  const { isPrivacyMode, settings: privacySettings } = usePrivacy();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<"current" | "previous">("current");

  const activeCycle = useMemo(
    () => resolveCycleFromPeriod(selectedPeriod, budgetCycle),
    [selectedPeriod, budgetCycle]
  );
  const prevCycle = useMemo(
    () => shiftCycle(activeCycle, -1, budgetCycle),
    [activeCycle, budgetCycle]
  );
  const progress = useMemo(
    () => getCycleProgress(budgetCycle, new Date(), activeCycle),
    [budgetCycle, activeCycle]
  );

  const trend = useMemo(() => {
    const dailyExpense = new Map<string, number>();

    if (aggregates?.dailyFlows?.length) {
      for (const f of aggregates.dailyFlows) {
        if (f.expenseCents > 0) dailyExpense.set(f.date, f.expenseCents);
      }
    } else {
      for (const t of transactions || []) {
        if (!t.date || t.type !== "expense" || t.transferGroupId || isIouTransactionType(t.type)) continue;
        try {
          const key = toLocalDateString(t.date);
          dailyExpense.set(key, (dailyExpense.get(key) || 0) + Math.abs(t.amount || 0));
        } catch {
          // skip
        }
      }
    }

    const totalDays = Math.max(activeCycle.totalDays, prevCycle.totalDays);
    const currStart = parseISO(activeCycle.start);
    const prevStart = parseISO(prevCycle.start);
    const compareDayIdx = progress.isCurrentCycle
      ? Math.max(1, progress.daysElapsed)
      : activeCycle.totalDays;

    let cumCurrCents = 0;
    let cumPrevCents = 0;
    let prevAtSamePointCents = 0;
    let peakDayCents = 0;
    let peakDayLabel = "—";

    const points: Array<{
      day: string;
      current: number | null;
      previous: number;
    }> = [];

    for (let i = 0; i < totalDays; i++) {
      const currDateStr = format(addDays(currStart, i), "yyyy-MM-dd");
      const prevDateStr = format(addDays(prevStart, i), "yyyy-MM-dd");

      const inCurrBounds = i < activeCycle.totalDays && (!progress.isCurrentCycle || i < compareDayIdx);
      const dayCurr = inCurrBounds ? dailyExpense.get(currDateStr) || 0 : 0;
      const dayPrev = i < prevCycle.totalDays ? dailyExpense.get(prevDateStr) || 0 : 0;

      if (inCurrBounds) {
        cumCurrCents += dayCurr;
        if (dayCurr > peakDayCents) {
          peakDayCents = dayCurr;
          peakDayLabel = format(addDays(currStart, i), "MMM d");
        }
      }
      cumPrevCents += dayPrev;
      if (i + 1 === compareDayIdx) {
        prevAtSamePointCents = cumPrevCents;
      }

      points.push({
        day: `D${i + 1}`,
        current: inCurrBounds ? cumCurrCents / 100 : null,
        previous: cumPrevCents / 100,
      });
    }

    const deltaPct =
      prevAtSamePointCents > 0
        ? ((cumCurrCents - prevAtSamePointCents) / prevAtSamePointCents) * 100
        : null;

    const avgDailyCents = Math.round(cumCurrCents / Math.max(1, compareDayIdx));

    return {
      points,
      currTotalCents: cumCurrCents,
      prevTotalCents: cumPrevCents,
      prevAtSamePointCents,
      deltaPct,
      avgDailyCents,
      peakDayCents,
      peakDayLabel,
    };
  }, [aggregates, transactions, activeCycle, prevCycle, progress]);

  if (trend.currTotalCents === 0 && trend.prevTotalCents === 0) {
    return (
      <WidgetEmptyState
        icon={TrendingDown}
        title="No spending trend yet"
        description="Record expenses to compare your cumulative spending pace."
        ctaLabel="Add Expense"
        ctaHref="/dashboard/transactions"
      />
    );
  }

  const isLower = (trend.deltaPct ?? 0) <= 0;
  const sparkPoints = trend.points
    .map((p) => p.current)
    .filter((v): v is number => v !== null);

  if (tier === "XS") {
    return (
      <div className="h-full flex flex-col justify-center min-w-0">
        <HeroMoney cents={trend.currTotalCents} />
        <p className="text-widget-meta text-muted-foreground truncate mt-0.5">
          Spent · {activeCycle.shortLabel}
        </p>
      </div>
    );
  }

  if (tier === "S") {
    const activePoints =
      viewMode === "previous" || sparkPoints.length < 2
        ? trend.points.map((p) => ({ day: p.day, cents: Math.round(p.previous * 100), value: p.previous }))
        : trend.points
            .filter((p): p is { day: string; current: number; previous: number } => p.current !== null)
            .map((p) => ({ day: p.day, cents: Math.round(p.current * 100), value: p.current }));

    const scrub = hoverIdx !== null && activePoints[hoverIdx] ? activePoints[hoverIdx] : null;
    const baseTotal = viewMode === "previous" ? trend.prevTotalCents : trend.currTotalCents;
    const displayCents = scrub ? scrub.cents : baseTotal;
    const sameDayPrev =
      hoverIdx !== null && trend.points[hoverIdx]
        ? Math.round(trend.points[hoverIdx].previous * 100)
        : trend.prevAtSamePointCents;

    return (
      <div className="h-full flex flex-col justify-between gap-1.5 min-w-0">
        <div>
          <HeroMoney cents={displayCents} />
          <div className="flex items-center justify-between gap-1.5 mt-1 text-widget-meta">
            <div className="flex items-center gap-1.5 min-w-0">
              {scrub ? (
                <span className="text-primary font-medium truncate">
                  {viewMode === "previous" ? "Prior" : "This"} {scrub.day} · prior <Money cents={sameDayPrev} />
                </span>
              ) : viewMode === "previous" ? (
                <span className="text-muted-foreground truncate">
                  Prior period · same day <Money cents={trend.prevAtSamePointCents} />
                </span>
              ) : trend.deltaPct !== null ? (
                <>
                  <span
                    className={cn(
                      "inline-flex items-center font-semibold font-numbers shrink-0",
                      isLower
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    )}
                  >
                    {isLower ? <ArrowDownRight size={12} /> : <ArrowUpRight size={12} />}
                    {Math.abs(trend.deltaPct).toFixed(1)}%
                  </span>
                  <span className="text-muted-foreground truncate">vs same day last period</span>
                </>
              ) : (
                <span className="text-muted-foreground truncate">
                  Avg <Money cents={trend.avgDailyCents} /> / day
                </span>
              )}
            </div>

            <button
              type="button"
              data-swatch="true"
              onClick={() => {
                setHoverIdx(null);
                setViewMode((m) => (m === "current" ? "previous" : "current"));
              }}
              aria-label="Switch between this period and prior period"
              className="px-1.5 py-0.5 rounded-md bg-accent/55 hover:bg-accent text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
            >
              {viewMode === "previous" ? "Current" : "Prior"}
            </button>
          </div>
        </div>

        <MiniSparkline
          values={activePoints.map((p) => p.value)}
          color={viewMode === "previous" ? "var(--muted-foreground)" : isLower ? "#10B981" : "var(--chart-5)"}
          activeIndex={hoverIdx}
          onHoverIndex={setHoverIdx}
          ariaLabel="Cumulative spending trend"
        />
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col justify-between gap-2 min-w-0 min-h-0">
      <div className="flex flex-wrap items-end justify-between gap-2 pb-1.5 border-b border-border/50 shrink-0">
        <div className="min-w-0">
          <HeroMoney cents={trend.currTotalCents} />
          <div className="flex items-center gap-2 mt-0.5 text-widget-meta">
            {trend.deltaPct !== null ? (
              <span
                className={cn(
                  "inline-flex items-center font-semibold font-numbers",
                  isLower
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                )}
              >
                {isLower ? <ArrowDownRight size={12} /> : <ArrowUpRight size={12} />}
                {Math.abs(trend.deltaPct).toFixed(1)}% vs prior period pace
              </span>
            ) : (
              <span className="text-muted-foreground">Cumulative cycle spending</span>
            )}
          </div>
        </div>

        {(tier === "L" || tier === "XL") && (
          <div className="flex items-center gap-3 text-widget-meta shrink-0">
            <div>
              <span className="text-muted-foreground block">Daily avg</span>
              <span className="font-numbers font-semibold text-foreground">
                <Money cents={trend.avgDailyCents} />
              </span>
            </div>
            <div className="pl-3 border-l border-border/60">
              <span className="text-muted-foreground block">Last period</span>
              <span className="font-numbers font-semibold text-foreground">
                <Money cents={trend.prevTotalCents} />
              </span>
            </div>
          </div>
        )}
      </div>

      <div
        className={cn(
          "flex-1 min-h-[115px] w-full transition-[filter,opacity] duration-200 motion-reduce:transition-none",
          isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none"
        )}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={trend.points} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="spendTrendGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.28} />
                <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.45} />
            <XAxis
              dataKey="day"
              axisLine={false}
              tickLine={false}
              interval={width < 420 ? 6 : 4}
              tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            />
            {width >= 360 && (
              <YAxis
                axisLine={false}
                tickLine={false}
                width={isPrivacyMode ? 8 : 50}
                tick={isPrivacyMode ? false : { fill: "var(--muted-foreground)", fontSize: 11 }}
                tickFormatter={(v) =>
                  isPrivacyMode ? "" : formatCompactAxisTick(Number(v || 0), currencySymbol)
                }
              />
            )}
            {!isPrivacyMode && (
              <RechartsTooltip
                contentStyle={{
                  backgroundColor: "var(--card)",
                  borderColor: "var(--border)",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
                formatter={(val: any, name: any) => [
                  formatCurrency(Math.round(Number(val || 0) * 100)),
                  name === "current" ? "This Period" : "Previous Period",
                ]}
              />
            )}
            <Area
              type="monotone"
              dataKey="previous"
              stroke="var(--muted-foreground)"
              strokeDasharray="4 4"
              strokeWidth={1.5}
              fill="none"
            />
            <Area
              type="monotone"
              dataKey="current"
              stroke="var(--primary)"
              strokeWidth={2.2}
              fill="url(#spendTrendGrad)"
              connectNulls={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
