"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { CalendarClock, Receipt, RefreshCw, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Money } from "@/components/ui/money";
import { PresetStrip } from "@/components/presets/preset-strip";
import { usePreferences } from "@/components/providers/preferences-provider";
import { QuickAddBar } from "@/components/transactions/quick-add-bar";
import { toLocalDateString } from "@/lib/budget-cycle";
import { expandRecurringDueDates } from "@/lib/financial";
import {
  formatTransactionAmount,
  getTransactionCategoryName,
  getTransactionColors,
  getTransactionIcon,
} from "@/lib/transaction-utils";
import type { RecurringTransaction } from "@/types/finance";
import {
  HeroMoney,
  MoreItemsFooter,
  TruncatedLabel,
  WidgetEmptyState,
} from "../widget-primitives";
import { useFittingRowCount, useWidgetSize } from "../widget-size-context";
import { cn } from "cn";

function formatShortDate(raw: string): string {
  try {
    const d = parseISO(toLocalDateString(raw));
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

export function RecentTransactionsWidget({
  transactions = [],
  categories = [],
  settings,
  onSelectTransaction,
}: {
  widget?: unknown;
  transactions: any[];
  categories: any[];
  settings?: Record<string, unknown>;
  onSelectTransaction?: (tx: any) => void;
}) {
  const { tier } = useWidgetSize();
  const { preferences } = usePreferences();
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [showAll, setShowAll] = useState(false);
  const txFilter =
    settings?.txFilter === "expense" || settings?.txFilter === "income"
      ? settings.txFilter
      : "all";

  const formatOpts = useMemo(
    () => ({
      isMinorUnits: true,
      currency: preferences?.currency,
      numberFormatting: preferences?.numberFormatting,
      decimalPrecision: preferences?.decimalPrecision,
    }),
    [preferences?.currency, preferences?.numberFormatting, preferences?.decimalPrecision]
  );

  const sorted = useMemo(
    () =>
      [...(transactions || [])]
        .filter((t) => (txFilter === "all" ? true : t.type === txFilter))
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [transactions, txFilter]
  );

  const topCategories = useMemo(() => {
    const seen = new Map<string, number>();
    for (const tx of sorted) {
      const name = getTransactionCategoryName(tx, categories);
      if (name && name !== "Uncategorized") {
        seen.set(name, (seen.get(name) || 0) + 1);
      }
    }
    return Array.from(seen.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name]) => name);
  }, [sorted, categories]);

  const showFilters = tier === "L" || tier === "XL";

  const filtered = useMemo(() => {
    if (!showFilters) return sorted;
    const q = query.trim().toLowerCase();
    return sorted.filter((tx) => {
      const catName = getTransactionCategoryName(tx, categories);
      if (activeCategory !== "all" && catName !== activeCategory) return false;
      if (!q) return true;
      const merchant = String(tx.merchant || "").toLowerCase();
      const notes = String(tx.notes || "").toLowerCase();
      return (
        merchant.includes(q) ||
        notes.includes(q) ||
        catName.toLowerCase().includes(q)
      );
    });
  }, [sorted, showFilters, query, activeCategory, categories]);

  const fittingCount = useFittingRowCount({
    reservedPx: showFilters ? 112 : 34,
    rowHeightPx: 46,
    minRows: 2,
    maxRows: 10,
  });

  if (sorted.length === 0) {
    return (
      <WidgetEmptyState
        icon={Receipt}
        title="No transactions yet"
        description="Your latest expenses, income, and transfers appear here."
        ctaLabel="Add Transaction"
        ctaHref="/dashboard/transactions"
      />
    );
  }

  if (tier === "XS") {
    const latest = sorted[0];
    const amountInfo = formatTransactionAmount(latest, formatOpts);
    const colors = getTransactionColors(latest);
    const content = (
      <>
        <div className="min-w-0">
          <TruncatedLabel
            text={latest.merchant || "Transaction"}
            className="text-widget-body font-semibold text-foreground"
          />
          <p className="text-widget-meta text-muted-foreground truncate">
            {sorted.length} in period · {formatShortDate(latest.date)}
          </p>
        </div>
        <span className={cn("text-widget-stat font-numbers font-semibold shrink-0", colors.text)}>
          <Money
            cents={amountInfo.cents}
            sign={amountInfo.sign as "+" | "-"}
            currency={formatOpts.currency || latest.currency}
            numberFormatting={formatOpts.numberFormatting}
            decimalPrecision={formatOpts.decimalPrecision}
            absolute
          />
        </span>
      </>
    );
    return onSelectTransaction ? (
      <button
        type="button"
        data-swatch="true"
        onClick={() => onSelectTransaction(latest)}
        className="h-full w-full text-left flex items-center justify-between gap-2 min-w-0 cursor-pointer hover:opacity-85 transition-opacity"
      >
        {content}
      </button>
    ) : (
      <div className="h-full flex items-center justify-between gap-2 min-w-0">
        {content}
      </div>
    );
  }

  const collapsedVisible = filtered.slice(0, fittingCount);
  const visible = showAll ? filtered : collapsedVisible;
  const remainingCount = filtered.length - collapsedVisible.length;

  return (
    <div className="h-full flex flex-col justify-between gap-2 min-w-0 min-h-0">
      {showFilters && (
        <div className="space-y-1.5 shrink-0">
          <div className="relative">
            <Search
              size={13}
              aria-hidden="true"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
            />
            <Input
              aria-label="Filter recent transactions"
              placeholder="Search merchant or category…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-8 pl-7 pr-7 text-xs bg-background/70"
            />
            {query && (
              <button
                type="button"
                data-swatch="true"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {topCategories.length > 0 && (
            <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar pb-0.5">
              {["all", ...topCategories].map((cat) => {
                const selected = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    data-swatch="true"
                    onClick={() => setActiveCategory(cat)}
                    className={cn(
                      "px-2 py-0.5 rounded-full text-[11px] font-medium border shrink-0 transition-colors cursor-pointer",
                      selected
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-accent/40 text-muted-foreground border-border/60 hover:text-foreground"
                    )}
                  >
                    {cat === "all" ? "All" : cat}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div
        className={cn(
          "flex-1 min-h-0 flex flex-col gap-1",
          showAll ? "overflow-y-auto overflow-x-hidden pr-1 hide-scrollbar" : "overflow-hidden"
        )}
      >
        {visible.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-widget-meta text-muted-foreground">
            No matching transactions
          </div>
        ) : (
          visible.map((tx) => {
            const colors = getTransactionColors(tx);
            const amountInfo = formatTransactionAmount(tx, formatOpts);
            const categoryName = getTransactionCategoryName(tx, categories);
            const Icon = getTransactionIcon(tx, categories);
            const dateStr = formatShortDate(tx.date);

            const rowContent = (
              <>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={cn(
                      "size-widget-icon rounded-full flex items-center justify-center shrink-0",
                      colors.iconBg
                    )}
                  >
                    <Icon className="size-widget-glyph" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <TruncatedLabel
                      text={tx.merchant || "Transaction"}
                      className="text-widget-body font-medium text-foreground group-hover:text-primary transition-colors"
                    />
                    <p className="text-widget-meta text-muted-foreground truncate">
                      {categoryName}
                      {dateStr ? ` • ${dateStr}` : ""}
                    </p>
                  </div>
                </div>

                <span className={cn("text-widget-body font-medium font-numbers shrink-0", colors.text)}>
                  <Money
                    cents={amountInfo.cents}
                    sign={amountInfo.sign as "+" | "-"}
                    currency={formatOpts.currency || tx.currency}
                    numberFormatting={formatOpts.numberFormatting}
                    decimalPrecision={formatOpts.decimalPrecision}
                    absolute
                  />
                </span>
              </>
            );

            return onSelectTransaction ? (
              <button
                key={tx.id}
                type="button"
                data-swatch="true"
                onClick={() => onSelectTransaction(tx)}
                className="w-full text-left flex items-center justify-between gap-2.5 py-1.5 px-2 -mx-2 rounded-lg hover:bg-accent/45 transition-colors group shrink-0 cursor-pointer"
              >
                {rowContent}
              </button>
            ) : (
              <Link
                key={tx.id}
                href="/dashboard/transactions"
                className="flex items-center justify-between gap-2.5 py-1.5 px-2 -mx-2 rounded-lg hover:bg-accent/45 transition-colors group shrink-0"
              >
                {rowContent}
              </Link>
            );
          })
        )}
      </div>

      <MoreItemsFooter
        remainingCount={remainingCount}
        href="/dashboard/transactions"
        label="more transactions"
        expanded={showAll && remainingCount > 0}
        onToggle={remainingCount > 0 ? () => setShowAll((v) => !v) : undefined}
      />
    </div>
  );
}

export function UpcomingBillsWidget({
  recurring = [],
  categories = [],
  onLogBill,
}: {
  widget?: unknown;
  recurring: RecurringTransaction[];
  categories?: any[];
  onLogBill?: (bill: RecurringTransaction) => void;
}) {
  const { tier } = useWidgetSize();
  const { timezone } = usePreferences();
  const [showAll, setShowAll] = useState(false);

  const bills = useMemo(() => {
    const todayStr = toLocalDateString(new Date(), timezone);
    const todayDate = parseISO(todayStr);
    const weekEndStr = format(addDays(todayDate, 7), "yyyy-MM-dd");
    const monthEndStr = format(addDays(todayDate, 30), "yyyy-MM-dd");

    let dueWeekCents = 0;
    let dueMonthCents = 0;

    const items = (recurring || [])
      .filter((r) => r.status === "active" && r.type === "expense" && Boolean(r.nextDate))
      .map((r) => {
        let dueStr = todayStr;
        try {
          dueStr = toLocalDateString(r.nextDate, timezone);
        } catch {
          // fallback
        }
        const dueDate = parseISO(dueStr);
        const daysUntil = differenceInCalendarDays(dueDate, todayDate);
        const amountCents = Math.abs(r.amount || 0);
        const cat = (categories || []).find((c) => c.id === r.categoryId);
        return {
          ...r,
          dueStr,
          dueFormatted: format(dueDate, "MMM d"),
          daysUntil,
          isOverdue: daysUntil < 0,
          categoryName: cat?.name || "Subscription",
          amountCents,
        };
      })
      .sort((a, b) => a.daysUntil - b.daysUntil);

    for (const item of items) {
      if (item.daysUntil >= 0) {
        const occs = expandRecurringDueDates(item, todayStr, monthEndStr, timezone);
        for (const d of occs) {
          dueMonthCents += item.amountCents;
          if (d <= weekEndStr) dueWeekCents += item.amountCents;
        }
      }
    }

    const overdueCount = items.filter((i) => i.isOverdue).length;
    const overdueCents = items.filter((i) => i.isOverdue).reduce((s, i) => s + i.amountCents, 0);

    return { items, overdueCount, overdueCents, dueWeekCents, dueMonthCents };
  }, [recurring, categories, timezone]);

  const fittingRows = useFittingRowCount({
    reservedPx: tier === "L" || tier === "XL" ? 96 : 64,
    rowHeightPx: 44,
    minRows: 2,
    maxRows: 8,
  });

  if (bills.items.length === 0) {
    return (
      <WidgetEmptyState
        icon={CalendarClock}
        title="No recurring bills"
        description="Track subscriptions, rent, and utilities so nothing catches you off guard."
        ctaLabel="Add Recurring"
        ctaHref="/dashboard/transactions"
      />
    );
  }

  const nextBill = bills.items[0];
  const dueBadgeText = (days: number) =>
    days < 0
      ? `${Math.abs(days)}d overdue`
      : days === 0
        ? "Due today"
        : days === 1
          ? "Tomorrow"
          : `In ${days}d`;

  if (tier === "XS") {
    return (
      <div className="h-full flex flex-col justify-center min-w-0">
        <HeroMoney cents={bills.dueMonthCents} />
        <p className="text-widget-meta text-muted-foreground truncate mt-0.5">
          {bills.overdueCount > 0 ? (
            <span className="text-destructive font-semibold">
              {bills.overdueCount} overdue
            </span>
          ) : (
            `Due in 30d · ${bills.items.length} active`
          )}
        </p>
      </div>
    );
  }

  if (tier === "S") {
    return (
      <div className="h-full flex flex-col justify-between gap-1.5 min-w-0">
        <div>
          <HeroMoney cents={bills.dueWeekCents || bills.dueMonthCents} />
          <p className="text-widget-meta text-muted-foreground truncate">
            {bills.dueWeekCents > 0 ? "Due next 7 days" : "Due next 30 days"}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border/50 text-widget-meta">
          <TruncatedLabel
            text={nextBill.merchant || nextBill.categoryName}
            className="font-medium text-foreground"
          />
          <span
            className={cn(
              "px-1.5 py-0.5 rounded-full font-medium shrink-0",
              nextBill.isOverdue
                ? "bg-destructive/12 text-destructive"
                : nextBill.daysUntil <= 3
                  ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
                  : "bg-accent text-muted-foreground"
            )}
          >
            {dueBadgeText(nextBill.daysUntil)}
          </span>
        </div>
      </div>
    );
  }

  const collapsedVisible = bills.items.slice(0, fittingRows);
  const visible = showAll ? bills.items : collapsedVisible;
  const remainingCount = bills.items.length - collapsedVisible.length;

  return (
    <div className="h-full flex flex-col justify-between gap-2 min-w-0 min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-border/50 shrink-0">
        <div className="flex items-center gap-3">
          <div>
            <span className="text-widget-meta text-muted-foreground block">This week</span>
            <span className="text-widget-stat font-semibold font-numbers">
              <Money cents={bills.dueWeekCents} />
            </span>
          </div>
          <div className="pl-3 border-l border-border/60">
            <span className="text-widget-meta text-muted-foreground block">30 days</span>
            <span className="text-widget-stat font-semibold font-numbers">
              <Money cents={bills.dueMonthCents} />
            </span>
          </div>
        </div>

        {bills.overdueCount > 0 && (
          <span className="px-2 py-0.5 rounded-full text-widget-meta font-semibold bg-destructive/12 text-destructive shrink-0">
            {bills.overdueCount} overdue
          </span>
        )}
      </div>

      <div
        className={cn(
          "flex-1 min-h-0 flex flex-col gap-1",
          showAll ? "overflow-y-auto overflow-x-hidden pr-1 hide-scrollbar" : "overflow-hidden"
        )}
      >
        {visible.map((bill) => (
          <div
            key={bill.id}
            className="flex items-center justify-between gap-2 py-1.5 px-2 -mx-2 rounded-lg hover:bg-accent/45 transition-colors group shrink-0"
          >
            <Link
              href="/dashboard/transactions"
              className="flex items-center gap-2.5 min-w-0 flex-1"
            >
              <div
                className={cn(
                  "size-widget-icon rounded-full flex items-center justify-center shrink-0",
                  bill.isOverdue
                    ? "bg-destructive/12 text-destructive"
                    : "bg-accent/70 text-muted-foreground group-hover:text-primary"
                )}
              >
                <RefreshCw className="size-widget-glyph" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <TruncatedLabel
                  text={bill.merchant || bill.categoryName}
                  className="text-widget-body font-medium text-foreground group-hover:text-primary transition-colors"
                />
                <p className="text-widget-meta text-muted-foreground truncate">
                  {bill.dueFormatted} · {bill.frequency}
                </p>
              </div>
            </Link>

            <div className="flex items-center gap-2 shrink-0">
              <div className="text-right">
                <span className="text-widget-body font-numbers font-semibold block">
                  <Money cents={bill.amountCents} />
                </span>
                <span
                  className={cn(
                    "text-[10px] font-medium",
                    bill.isOverdue
                      ? "text-destructive font-semibold"
                      : bill.daysUntil <= 3
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-muted-foreground"
                  )}
                >
                  {dueBadgeText(bill.daysUntil)}
                </span>
              </div>
              {onLogBill && (
                <button
                  type="button"
                  data-swatch="true"
                  onClick={() => onLogBill(bill)}
                  aria-label={`Log ${bill.merchant || bill.categoryName} bill`}
                  className="px-2 py-1 rounded-md text-[11px] font-medium border border-border/70 bg-background/80 text-foreground hover:border-primary hover:text-primary transition-colors cursor-pointer shrink-0"
                >
                  Log
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <MoreItemsFooter
        remainingCount={remainingCount}
        href="/dashboard/transactions"
        label="more bills"
        expanded={showAll && remainingCount > 0}
        onToggle={remainingCount > 0 ? () => setShowAll((v) => !v) : undefined}
      />
    </div>
  );
}

export function QuickAddWidget({
  accounts = [],
  categories = [],
  transactions = [],
  dismissedSuggestions = [],
}: {
  widget?: unknown;
  accounts: any[];
  categories: any[];
  transactions: any[];
  dismissedSuggestions?: string[];
}) {
  const { tier } = useWidgetSize();

  return (
    <div className="h-full flex flex-col justify-center gap-2.5 min-w-0 overflow-y-auto hide-scrollbar">
      <QuickAddBar
        accounts={accounts}
        categories={categories}
        transactions={transactions}
        className="mb-0"
      />
      {(tier === "L" || tier === "XL") && (
        <PresetStrip
          accounts={accounts}
          categories={categories}
          transactions={transactions}
          dismissedSuggestions={dismissedSuggestions}
          className="mb-0"
        />
      )}
    </div>
  );
}
