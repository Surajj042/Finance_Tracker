"use client";

/**
 * Feature 4 — Forecast section: projected vs historical monthly spend,
 * current-month pace, per-category trends, and the AI narrative. Every number
 * shown was computed by the backend's quantitative engine; the narrative is
 * generated from those exact figures.
 */

import React, { useState } from "react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from "recharts";
import { Brain, CalendarClock, Loader2, TrendingDown, TrendingUp, Minus, Sparkles, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getForecast, type AiForecast } from "@/app/(workspace)/dashboard/actions/ai-actions";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
import { Money } from "@/components/ui/money";
import { redactMonetaryText, formatCompactAxisTick } from "@/lib/currency";
import { cn } from "cn";

const TREND_ICON: Record<string, React.ElementType> = {
  up: TrendingUp,
  down: TrendingDown,
  flat: Minus,
};

const TREND_COLOR: Record<string, string> = {
  up: "text-red-500",
  down: "text-emerald-500",
  flat: "text-muted-foreground",
};

export function ForecastSection() {
  const [forecast, setForecast] = useState<AiForecast | null>(null);
  const [loading, setLoading] = useState(false);
  const { preferences, currencySymbol } = usePreferences();
  const { isPrivacyMode, settings: privacySettings } = usePrivacy();

  const fetchForecast = async () => {
    setLoading(true);
    try {
      const data = await getForecast();
      setForecast(data);
      toast.success("Forecast computed successfully");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Forecast unavailable");
    } finally {
      setLoading(false);
    }
  };

  const fmt = (minor: number, fractionDigits = 0) =>
    `${preferences.currency} ${(minor / 100).toLocaleString(undefined, {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    })}`;

  if (!forecast) {
    return (
      <section className="mb-10 bg-card/20 border border-border rounded-2xl p-6 relative overflow-hidden">
        <div className="flex items-center gap-2 mb-2">
          <Brain className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-medium uppercase tracking-widest text-primary">Expense Forecast</h3>
        </div>
        <p className="text-sm text-muted-foreground mb-5 max-w-2xl">
          Predict next month&apos;s spending pace and evaluate budget health using regression models and narrative AI.
        </p>
        <div>
          <Button
            onClick={fetchForecast}
            disabled={loading}
            className="h-10 rounded-xl px-4 bg-primary text-primary-foreground shadow-[0_0_15px_rgba(37,99,255,0.25)] cursor-pointer font-medium inline-flex items-center justify-center"
          >
            {loading ? <Loader2 size={14} className="mr-2 animate-spin" /> : <Sparkles size={14} className="mr-2" />}
            {loading ? "Computing forecast…" : "Compute forecast"}
          </Button>
        </div>
      </section>
    );
  }

  const chartData = [
    ...forecast.history.slice(-8).map(h => ({ label: h.month, expense: h.expense, forecast: undefined as number | undefined })),
    { label: forecast.forecast.month, expense: undefined as number | undefined, forecast: forecast.forecast.amount },
  ];

  return (
    <section className="mb-10 bg-card/20 border border-border rounded-2xl p-6 relative overflow-hidden">
      <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-primary/5 blur-[100px] rounded-full pointer-events-none" />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 flex-wrap">
          <Brain className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-medium uppercase tracking-widest text-primary">Expense Forecast</h3>
          <span className="text-xs text-muted-foreground">
            method: {forecast.forecast.method.replace("-", " ")} · computed from your ledger
          </span>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={fetchForecast}
          disabled={loading}
          className="h-8 rounded-lg px-2.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer shrink-0 self-start sm:self-auto"
        >
          {loading ? <Loader2 size={12} className="mr-1.5 animate-spin" /> : <RefreshCw size={12} className="mr-1.5" />}
          {loading ? "Recomputing…" : "Recompute"}
        </Button>
      </div>

      <p className="text-sm text-foreground/90 leading-relaxed mb-6 relative z-10 max-w-3xl">
        {isPrivacyMode ? redactMonetaryText(forecast.narrative) : forecast.narrative}
        {!forecast.aiAvailable && (
          <span className="text-xs text-muted-foreground">
            {" "}
            (deterministic summary —{" "}
            <Link href="/settings/ai" className="text-primary hover:underline font-medium">
              add your API key in Settings → AI &amp; Models
            </Link>{" "}
            for AI narrative)
          </span>
        )}
      </p>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6 relative z-10">
        <StatCard label="Next month forecast" value={<Money cents={forecast.forecast.amount} decimalPrecision={0} />} />
        <StatCard label="Spent this month" value={<Money cents={forecast.pace.spentSoFar} decimalPrecision={0} />} />
        <StatCard
          label="Full-month pace"
          value={<Money cents={forecast.pace.projectedTotal} decimalPrecision={0} />}
          hint={`${forecast.pace.daysElapsed}/${forecast.pace.daysInMonth} days elapsed`}
        />
        <StatCard
          label="Budgets at risk"
          value={String(forecast.pace.budgetAlerts.length)}
          hint={
            forecast.pace.budgetAlerts[0]
              ? <>{forecast.pace.budgetAlerts[0].name} +<Money cents={forecast.pace.budgetAlerts[0].overBy} decimalPrecision={0} /></>
              : "all on track"
          }
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 relative z-10">
        <div className="h-[300px] w-full bg-card/10 border border-border/50 rounded-xl p-4">
          <p className="text-xs text-muted-foreground mb-2">Historical vs projected monthly expenses</p>
          <div className={cn("h-[90%] w-full transition-[filter,opacity] duration-200 motion-reduce:transition-none", isPrivacyMode && privacySettings.blurCharts && "blur-md opacity-70 pointer-events-none select-none")}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} dy={10} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={isPrivacyMode ? 8 : undefined}
                  tick={isPrivacyMode ? false : { fill: "var(--muted-foreground)", fontSize: 11 }}
                  tickFormatter={val => isPrivacyMode ? "" : formatCompactAxisTick(Number(val) / 100, currencySymbol)}
                />
                {!isPrivacyMode && (
                  <RechartsTooltip
                    contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px", color: "var(--foreground)" }}
                    formatter={value => (value == null ? "—" : fmt(Number(value), 2))}
                  />
                )}
                <Bar dataKey="expense" fill="#2563FF" radius={[4, 4, 0, 0]} maxBarSize={40} name="Actual" />
                <Bar dataKey="forecast" fill="#7c5cff" radius={[4, 4, 0, 0]} maxBarSize={40} name="Forecast" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-card/10 border border-border/50 rounded-xl p-4">
          <p className="text-xs text-muted-foreground mb-3">Top category trends (recent 3-month average)</p>
          <div className="space-y-2">
            {forecast.forecast.perCategory.length === 0 && (
              <p className="text-sm text-muted-foreground">Not enough categorized history yet.</p>
            )}
            {forecast.forecast.perCategory.map(c => {
              const Icon = TREND_ICON[c.trend] ?? Minus;
              return (
                <div key={c.categoryId} className="flex items-center justify-between text-sm border-b border-border/40 pb-2 last:border-0">
                  <span className="flex items-center gap-2">
                    <Icon size={14} className={TREND_COLOR[c.trend]} /> {c.name}
                  </span>
                  <span className="font-numbers text-muted-foreground">
                    <Money cents={c.forecast} decimalPrecision={0} />
                    <span className="text-xs ml-2 opacity-70">(<Money cents={c.spentThisMonth} decimalPrecision={0} /> this month)</span>
                  </span>
                </div>
              );
            })}
          </div>
          {forecast.pace.budgetAlerts.length > 0 && (
            <div className="mt-4 space-y-2">
              {forecast.pace.budgetAlerts.map(b => (
                <div key={b.categoryId} className="flex items-center gap-2 text-xs text-amber-500 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2">
                  <CalendarClock size={13} />
                  <span>On pace to exceed {b.name}: <Money cents={b.projectedSpend} decimalPrecision={0} /> vs budget <Money cents={b.budgetAmount} decimalPrecision={0} /></span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function StatCard({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-background/50 border border-border/50 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-medium font-numbers mt-1">{value}</p>
      {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
    </div>
  );
}
