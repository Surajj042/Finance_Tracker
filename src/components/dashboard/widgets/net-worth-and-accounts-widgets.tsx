"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownRight,
  ArrowUpRight,
  Briefcase,
  Building,
  CreditCard,
  Landmark,
  Wallet,
} from "lucide-react";
import { Money } from "@/components/ui/money";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
import { convertMinorUsingBaseRates, formatCompactAxisTick } from "@/lib/currency";
import type { DashboardAggregates } from "@/types/finance";
import {
  HeroMoney,
  MiniSparkline,
  MoreItemsFooter,
  TruncatedLabel,
  WidgetEmptyState,
} from "../widget-primitives";
import { useFittingRowCount, useWidgetSize } from "../widget-size-context";
import { useKpiCalculations } from "./kpi-calculations";
import { buildMonthlySeries } from "./widget-utils";
import { cn } from "cn";

function isLiabilityAccount(type?: string | null): boolean {
  const t = (type || "").toLowerCase();
  return t.includes("credit") || t.includes("loan") || t.includes("liab");
}

function getAccountIcon(type?: string | null) {
  const t = (type || "").toLowerCase();
  if (t.includes("credit") || t.includes("loan")) return CreditCard;
  if (t.includes("invest")) return Briefcase;
  if (t.includes("saving")) return Landmark;
  if (t.includes("bank") || t.includes("check")) return Building;
  return Wallet;
}

export function NetWorthWidget({
  accounts = [],
  transactions = [],
  allTransactions,
  selectedPeriod,
  aggregates,
  budgetCycle: propBudgetCycle,
  settings,
  selectedAccountId = null,
  onSelectAccount,
}: {
  widget?: unknown;
  accounts: any[];
  transactions: any[];
  allTransactions?: any[];
  selectedPeriod?: any;
  aggregates?: DashboardAggregates | null;
  budgetCycle?: Partial<import("@/lib/budget-cycle").BudgetCycleConfig> | null;
  settings?: Record<string, unknown>;
  selectedAccountId?: string | null;
  onSelectAccount?: (accountId: string) => void;
}) {
  const { tier, width } = useWidgetSize();
  const { currency, formatCurrency, currencySymbol, budgetCycle: ctxBudgetCycle } = usePreferences();
  const budgetCycle = propBudgetCycle ?? ctxBudgetCycle;
  const { isPrivacyMode, settings: privacySettings } = usePrivacy();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [showAllAccounts, setShowAllAccounts] = useState(false);

  const activeAccounts = useMemo(
    () => (accounts || []).filter((a) => !a.isArchived),
    [accounts]
  );

  const { assetsCents, liabilitiesCents, netWorthCents } = useMemo(() => {
    let assets = 0;
    let liab = 0;
    const fxRates = aggregates?.fxRates ?? null;
    for (const a of activeAccounts) {
      const bal = Number(a.balance || 0);
      const conv = convertMinorUsingBaseRates(bal, a.currency || currency, currency, fxRates);
      const val = conv ?? bal;
      if (isLiabilityAccount(a.type)) liab += Math.abs(val);
      else assets += val;
    }
    return {
      assetsCents: assets,
      liabilitiesCents: liab,
      netWorthCents: assets - liab,
    };
  }, [activeAccounts, aggregates?.fxRates, currency]);

  const txSource = allTransactions && allTransactions.length > 0 ? allTransactions : transactions;
  const { balanceTrend, isBalanceUp, hasPriorBalanceData, isCustomCycle } = useKpiCalculations(
    activeAccounts,
    transactions,
    txSource,
    selectedPeriod,
    aggregates
  );

  const balanceScope = settings?.balanceScope === "assets" ? "assets" : "net";
  const heroTotalCents = balanceScope === "assets" ? assetsCents : netWorthCents;

  const history = useMemo(() => {
    const months = buildMonthlySeries(txSource, aggregates, 12, new Date(), false, budgetCycle);
    let runningCents = heroTotalCents;
    for (let i = months.length - 1; i >= 0; i--) {
      const m = months[i];
      m.netWorth = runningCents / 100;
      runningCents -= m.incomeCents - m.expenseCents;
    }
    return months;
  }, [txSource, aggregates, heroTotalCents, budgetCycle]);

  const fittingAccounts = useFittingRowCount({ reservedPx: 210, rowHeightPx: 38, minRows: 2, maxRows: 5 });

  if (activeAccounts.length === 0) {
    return (
      <WidgetEmptyState
        icon={Wallet}
        title="No accounts yet"
        description="Add bank, cash, or credit accounts to track net worth."
        ctaLabel="Add Account"
        ctaHref="/dashboard/accounts"
      />
    );
  }

  const vsLabel = isCustomCycle ? "vs last cycle" : "vs last month";
  const sparkValues = history.map((h) => h.netWorth ?? 0);
  const topAccounts = [...activeAccounts].sort(
    (a, b) => Math.abs(b.balance || 0) - Math.abs(a.balance || 0)
  );

  if (tier === "XS") {
    return (
      <div className="h-full flex flex-col justify-center min-w-0">
        <HeroMoney cents={heroTotalCents} />
        <p className="text-widget-meta text-muted-foreground truncate mt-0.5">
          {balanceScope === "assets" ? "Assets only · " : ""}
          {activeAccounts.length} {activeAccounts.length === 1 ? "account" : "accounts"}
        </p>
      </div>
    );
  }

  if (tier === "S") {
    if (showBreakdown) {
      return (
        <div className="h-full flex flex-col justify-between gap-1.5 min-w-0">
          <div className="flex items-center justify-between gap-2 pb-1 border-b border-border/50 text-widget-meta">
            <span className="font-medium text-foreground">
              Assets <strong className="font-numbers text-emerald-600 dark:text-emerald-400"><Money cents={assetsCents} /></strong>
            </span>
            {liabilitiesCents > 0 && (
              <span className="font-medium text-muted-foreground">
                Debt <strong className="font-numbers text-rose-600 dark:text-rose-400"><Money cents={liabilitiesCents} /></strong>
              </span>
            )}
            <button
              type="button"
              data-swatch="true"
              onClick={() => setShowBreakdown(false)}
              aria-label="Show Net Worth trend"
              className="px-1.5 py-0.5 rounded-md bg-accent/60 hover:bg-accent text-[11px] font-medium text-foreground cursor-pointer shrink-0"
            >
              Trend
            </button>
          </div>
          <div className="flex-1 min-h-0 flex flex-col justify-center gap-1">
            {topAccounts.slice(0, 2).map((acc) => {
              const liab = isLiabilityAccount(acc.type);
              const bal = liab ? -Math.abs(acc.balance || 0) : Number(acc.balance || 0);
              const isSelected = Boolean(selectedAccountId && selectedAccountId === acc.id);
              const inner = (
                <>
                  <TruncatedLabel text={acc.name} className="text-widget-meta text-muted-foreground" />
                  <span className={cn("text-widget-meta font-numbers font-medium shrink-0", liab && "text-rose-600 dark:text-rose-400")}>
                    <Money cents={bal} currency={acc.currency} />
                  </span>
                </>
              );
              return onSelectAccount ? (
                <button
                  key={acc.id}
                  type="button"
                  data-swatch="true"
                  aria-pressed={isSelected}
                  onClick={() => onSelectAccount(acc.id)}
                  className={cn(
                    "w-full text-left flex items-center justify-between gap-2 px-1 -mx-1 rounded transition-colors cursor-pointer",
                    isSelected ? "bg-primary/10 ring-1 ring-primary/40" : "hover:bg-accent/45"
                  )}
                >
                  {inner}
                </button>
              ) : (
                <div key={acc.id} className="flex items-center justify-between gap-2">
                  {inner}
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    const scrubPoint = hoverIdx !== null && history[hoverIdx] ? history[hoverIdx] : null;
    const displayCents = scrubPoint
      ? Math.round((scrubPoint.netWorth ?? 0) * 100)
      : heroTotalCents;

    return (
      <div className="h-full flex flex-col justify-between gap-1.5 min-w-0">
        <div className="min-w-0">
          <HeroMoney cents={displayCents} />
          <div className="flex items-center justify-between gap-1.5 mt-1 text-widget-meta">
            <div className="flex items-center gap-1.5 min-w-0">
              {scrubPoint ? (
                <span className="font-medium text-primary truncate">
                  {scrubPoint.monthName} balance
                </span>
              ) : hasPriorBalanceData ? (
                <>
                  <span
                    className={cn(
                      "inline-flex items-center font-semibold font-numbers shrink-0",
                      isBalanceUp
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    )}
                  >
                    {isBalanceUp ? (
                      <ArrowUpRight size={12} className="mr-0.5" />
                    ) : (
                      <ArrowDownRight size={12} className="mr-0.5" />
                    )}
                    {balanceTrend}
                  </span>
                  <span className="text-muted-foreground truncate">{vsLabel}</span>
                </>
              ) : (
                <span className="text-muted-foreground truncate">
                  {activeAccounts.length} active {activeAccounts.length === 1 ? "account" : "accounts"}
                </span>
              )}
            </div>
            <button
              type="button"
              data-swatch="true"
              onClick={() => {
                setHoverIdx(null);
                setShowBreakdown(true);
              }}
              aria-label="Show Net Worth breakdown"
              className="px-1.5 py-0.5 rounded-md bg-accent/55 hover:bg-accent text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
            >
              Split
            </button>
          </div>
        </div>
        <MiniSparkline
          values={sparkValues}
          color="var(--chart-3)"
          activeIndex={hoverIdx}
          onHoverIndex={setHoverIdx}
          ariaLabel="12-cycle net worth trend"
        />
      </div>
    );
  }

  const showSideBreakdown = tier === "XL" && width >= 720;

  return (
    <div className="h-full flex flex-col justify-between gap-2.5 min-w-0 min-h-0">
      <div className="flex flex-wrap items-end justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <HeroMoney cents={heroTotalCents} />
          <div className="flex items-center gap-2 mt-0.5 text-widget-meta">
            {hasPriorBalanceData ? (
              <span
                className={cn(
                  "inline-flex items-center font-semibold font-numbers",
                  isBalanceUp
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                )}
              >
                {isBalanceUp ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                {balanceTrend} <span className="text-muted-foreground font-normal ml-1">{vsLabel}</span>
              </span>
            ) : (
              <span className="text-muted-foreground">
                {balanceScope === "assets" ? "Total positive assets" : "Current net balance"}
              </span>
            )}
          </div>
        </div>

        {(tier === "L" || tier === "XL") && (
          <div className="flex items-center gap-3 text-widget-meta shrink-0">
            <div>
              <span className="text-muted-foreground block">Assets</span>
              <span className="font-numbers font-semibold text-emerald-600 dark:text-emerald-400">
                <Money cents={assetsCents} />
              </span>
            </div>
            {liabilitiesCents > 0 && (
              <div className="pl-3 border-l border-border/60">
                <span className="text-muted-foreground block">Debt</span>
                <span className="font-numbers font-semibold text-rose-600 dark:text-rose-400">
                  <Money cents={liabilitiesCents} />
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      <div
        className={cn(
          "flex-1 min-h-0 flex gap-4",
          showSideBreakdown ? "flex-row items-stretch" : "flex-col"
        )}
      >
        <div
          className={cn(
            "flex-1 min-h-[110px] min-w-0 transition-[filter,opacity] duration-200 motion-reduce:transition-none",
            isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none"
          )}
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1} initialDimension={{ width: 280, height: 140 }}>
            <AreaChart data={history} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="nwGradV2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--chart-3)" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="var(--chart-3)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" opacity={0.45} />
              <XAxis
                dataKey="monthName"
                axisLine={false}
                tickLine={false}
                interval={width < 420 ? 2 : "preserveStartEnd"}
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
                  formatter={(val: any) => [
                    formatCurrency(Math.round(Number(val || 0) * 100)),
                    "Net Worth",
                  ]}
                />
              )}
              <Area
                type="monotone"
                dataKey="netWorth"
                stroke="var(--chart-3)"
                strokeWidth={2}
                fill="url(#nwGradV2)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {showSideBreakdown && (
          <div className="w-[240px] shrink-0 border-l border-border/50 pl-4 flex flex-col justify-between min-h-0">
            <div
              className={cn(
                "space-y-1.5 min-h-0",
                showAllAccounts ? "overflow-y-auto overflow-x-hidden pr-1 hide-scrollbar" : "overflow-hidden"
              )}
            >
              <p className="text-widget-meta font-semibold uppercase tracking-wider text-muted-foreground">
                Top Accounts
              </p>
              {(showAllAccounts ? topAccounts : topAccounts.slice(0, fittingAccounts)).map((acc) => {
                const liab = isLiabilityAccount(acc.type);
                const bal = liab ? -Math.abs(acc.balance || 0) : Number(acc.balance || 0);
                const isSelected = Boolean(selectedAccountId && selectedAccountId === acc.id);
                const inner = (
                  <>
                    <TruncatedLabel text={acc.name} className="text-widget-body font-medium" />
                    <span
                      className={cn(
                        "text-widget-body font-numbers font-medium shrink-0",
                        bal < 0 ? "text-rose-600 dark:text-rose-400" : "text-foreground"
                      )}
                    >
                      <Money cents={bal} currency={acc.currency} />
                    </span>
                  </>
                );
                return onSelectAccount ? (
                  <button
                    key={acc.id}
                    type="button"
                    data-swatch="true"
                    aria-pressed={isSelected}
                    onClick={() => onSelectAccount(acc.id)}
                    className={cn(
                      "w-full text-left flex items-center justify-between gap-2 py-1 px-1.5 -mx-1.5 rounded-md transition-colors cursor-pointer",
                      isSelected ? "bg-primary/10 ring-1 ring-primary/40" : "hover:bg-accent/40"
                    )}
                  >
                    {inner}
                  </button>
                ) : (
                  <Link
                    key={acc.id}
                    href="/dashboard/accounts"
                    className="flex items-center justify-between gap-2 py-1 px-1.5 -mx-1.5 rounded-md hover:bg-accent/40 transition-colors"
                  >
                    {inner}
                  </Link>
                );
              })}
            </div>
            <MoreItemsFooter
              remainingCount={Math.max(0, topAccounts.length - fittingAccounts)}
              href="/dashboard/accounts"
              label="more accounts"
              expanded={showAllAccounts && topAccounts.length > fittingAccounts}
              onToggle={topAccounts.length > fittingAccounts ? () => setShowAllAccounts((v) => !v) : undefined}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export function AccountsOverviewWidget({
  accounts = [],
  aggregates = null,
  selectedAccountId = null,
  onSelectAccount,
}: {
  widget?: unknown;
  accounts: any[];
  aggregates?: DashboardAggregates | null;
  selectedAccountId?: string | null;
  onSelectAccount?: (accountId: string) => void;
}) {
  const { tier } = useWidgetSize();
  const { currency: baseCurrency } = usePreferences();
  const [showAll, setShowAll] = useState(false);
  const fxRates = aggregates?.fxRates ?? null;

  const active = useMemo(
    () =>
      (accounts || [])
        .filter((a) => !a.isArchived)
        .sort((a, b) => {
          const av = convertMinorUsingBaseRates(Math.abs(a.balance || 0), a.currency || baseCurrency, baseCurrency, fxRates) ?? Math.abs(a.balance || 0);
          const bv = convertMinorUsingBaseRates(Math.abs(b.balance || 0), b.currency || baseCurrency, baseCurrency, fxRates) ?? Math.abs(b.balance || 0);
          return bv - av;
        }),
    [accounts, baseCurrency, fxRates]
  );

  const summary = useMemo(() => {
    let liquidCents = 0;
    let debtCents = 0;
    let creditUsed = 0;
    let creditLimit = 0;
    const byCurrency = new Map<string, number>();

    for (const a of active) {
      const bal = Number(a.balance || 0);
      const cur = typeof a.currency === "string" && a.currency ? a.currency.toUpperCase() : null;
      const baseBal = convertMinorUsingBaseRates(bal, cur || baseCurrency, baseCurrency, fxRates) ?? bal;
      if (isLiabilityAccount(a.type)) {
        debtCents += Math.abs(baseBal);
        if (a.creditLimit && a.creditLimit > 0) {
          const baseLim = convertMinorUsingBaseRates(Number(a.creditLimit), cur || baseCurrency, baseCurrency, fxRates) ?? Number(a.creditLimit);
          creditUsed += Math.abs(baseBal);
          creditLimit += baseLim;
        }
        if (cur) byCurrency.set(cur, (byCurrency.get(cur) || 0) - Math.abs(bal));
      } else {
        liquidCents += baseBal;
        if (cur) byCurrency.set(cur, (byCurrency.get(cur) || 0) + bal);
      }
    }

    return {
      liquidCents,
      debtCents,
      netCents: liquidCents - debtCents,
      creditUtilizationPct: creditLimit > 0 ? Math.round((creditUsed / creditLimit) * 100) : null,
      currencies: Array.from(byCurrency.entries()),
    };
  }, [active, baseCurrency, fxRates]);

  const reservedPx = tier === "L" || tier === "XL" ? 112 : 68;
  const maxVisible = useFittingRowCount({
    reservedPx,
    rowHeightPx: 44,
    minRows: 2,
    maxRows: 8,
  });

  if (active.length === 0) {
    return (
      <WidgetEmptyState
        icon={Building}
        title="No active accounts"
        description="Connect or create accounts to view balances in one place."
        ctaLabel="Add Account"
        ctaHref="/dashboard/accounts"
      />
    );
  }

  if (tier === "XS") {
    return (
      <div className="h-full flex flex-col justify-center min-w-0">
        <HeroMoney cents={summary.liquidCents} />
        <p className="text-widget-meta text-muted-foreground truncate mt-0.5">
          Cash &amp; assets · {active.length} {active.length === 1 ? "wallet" : "wallets"}
        </p>
      </div>
    );
  }

  if (tier === "S") {
    const topTwo = active.slice(0, 2);
    return (
      <div className="h-full flex flex-col justify-between gap-1.5 min-w-0">
        <div className="flex items-baseline justify-between gap-2 min-w-0">
          <HeroMoney cents={summary.liquidCents} />
          <span className="text-widget-meta text-muted-foreground shrink-0">
            {active.length} accts
          </span>
        </div>
        <div className="space-y-1 min-h-0">
          {topTwo.map((acc) => {
            const liab = isLiabilityAccount(acc.type);
            const bal = liab ? -Math.abs(acc.balance || 0) : Number(acc.balance || 0);
            return (
              <div key={acc.id} className="flex items-center justify-between gap-2 text-widget-meta">
                <TruncatedLabel text={acc.name} className="text-muted-foreground" />
                <span className={cn("font-numbers font-medium shrink-0", liab && "text-rose-600 dark:text-rose-400")}>
                  <Money cents={bal} currency={acc.currency} />
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const collapsedVisible = active.slice(0, maxVisible);
  const visible = showAll ? active : collapsedVisible;
  const remainingCount = active.length - collapsedVisible.length;

  return (
    <div className="h-full flex flex-col justify-between gap-2 min-w-0 min-h-0">
      {(tier === "L" || tier === "XL") && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/50 shrink-0">
          <div className="flex items-center gap-4">
            <div>
              <span className="text-widget-meta text-muted-foreground block">Assets</span>
              <span className="text-widget-stat font-semibold font-numbers text-foreground">
                <Money cents={summary.liquidCents} />
              </span>
            </div>
            {summary.debtCents > 0 && (
              <div className="pl-3 border-l border-border/60">
                <span className="text-widget-meta text-muted-foreground block">Credit / Debt</span>
                <span className="text-widget-stat font-semibold font-numbers text-rose-600 dark:text-rose-400">
                  <Money cents={summary.debtCents} />
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {summary.creditUtilizationPct !== null && (
              <span
                className={cn(
                  "px-2 py-0.5 rounded-full text-widget-meta font-numbers font-medium",
                  summary.creditUtilizationPct > 30
                    ? "bg-amber-500/12 text-amber-600 dark:text-amber-400"
                    : "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                )}
              >
                {summary.creditUtilizationPct}% credit used
              </span>
            )}
            {summary.currencies.length > 1 &&
              summary.currencies.map(([code, amt]) => (
                <span
                  key={code}
                  className="px-2 py-0.5 rounded-full bg-accent/60 text-widget-meta font-numbers font-medium"
                >
                  {code}: <Money cents={amt} currency={code} />
                </span>
              ))}
          </div>
        </div>
      )}

      <div
        className={cn(
          "flex-1 min-h-0 flex flex-col gap-1",
          showAll ? "overflow-y-auto overflow-x-hidden pr-1 hide-scrollbar" : "overflow-hidden"
        )}
      >
        {visible.map((acc) => {
          const Icon = getAccountIcon(acc.type);
          const liab = isLiabilityAccount(acc.type);
          const bal = liab ? -Math.abs(acc.balance || 0) : Number(acc.balance || 0);
          const isSelected = Boolean(selectedAccountId && selectedAccountId === acc.id);
          const isDimmed = Boolean(selectedAccountId && !isSelected);
          const inner = (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="size-widget-icon rounded-lg bg-accent/70 text-muted-foreground group-hover:text-primary group-hover:bg-primary/10 flex items-center justify-center shrink-0 transition-colors">
                  <Icon className="size-widget-glyph" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <TruncatedLabel
                    text={acc.name}
                    className="text-widget-body font-medium text-foreground group-hover:text-primary transition-colors"
                  />
                  <p className="text-widget-meta text-muted-foreground truncate">
                    {acc.institution ? `${acc.institution} · ${acc.type}` : acc.type || "Account"}
                  </p>
                </div>
              </div>

              <span
                className={cn(
                  "text-widget-body font-numbers font-semibold shrink-0",
                  liab ? "text-rose-600 dark:text-rose-400" : "text-foreground"
                )}
              >
                <Money cents={bal} currency={acc.currency} />
              </span>
            </>
          );

          return onSelectAccount ? (
            <button
              key={acc.id}
              type="button"
              data-swatch="true"
              aria-pressed={isSelected}
              onClick={() => onSelectAccount(acc.id)}
              className={cn(
                "w-full text-left flex items-center justify-between gap-2.5 py-1.5 px-2 -mx-2 rounded-lg transition-all group shrink-0 cursor-pointer",
                isSelected ? "bg-primary/10 ring-1 ring-primary/40" : "hover:bg-accent/45",
                isDimmed && "opacity-60"
              )}
            >
              {inner}
            </button>
          ) : (
            <Link
              key={acc.id}
              href="/dashboard/accounts"
              className="flex items-center justify-between gap-2.5 py-1.5 px-2 -mx-2 rounded-lg hover:bg-accent/45 transition-colors group shrink-0"
            >
              {inner}
            </Link>
          );
        })}
      </div>

      <MoreItemsFooter
        remainingCount={remainingCount}
        href="/dashboard/accounts"
        label="more accounts"
        expanded={showAll && remainingCount > 0}
        onToggle={remainingCount > 0 ? () => setShowAll((v) => !v) : undefined}
      />
    </div>
  );
}
