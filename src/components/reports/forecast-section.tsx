"use client";

/**
 * Feature 4 — Forecast section: projected vs historical monthly spend,
 * current-month pace, per-category trends, and the AI narrative. Every number
 * shown was computed by the backend's quantitative engine; the narrative is
 * generated from those exact figures.
 */

import React, { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from "recharts";
import { Brain, CalendarClock, Loader2, TrendingDown, TrendingUp, Minus } from "lucide-react";
import { toast } from "sonner";
import { getForecast, type AiForecast } from "@/app/dashboard/actions/ai-actions";
import { usePreferences } from "@/components/providers/preferences-provider";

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
  const [loading, setLoading] = useState(true);
  const { preferences } = usePreferences();

  useEffect(() => {
    let alive = true;
    getForecast()
      .then(data => alive && setForecast(data))
      .catch((err: unknown) =>
        alive && toast.error(err instanceof Error ? err.message : "Forecast unavailable")
      )
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const fmt = (minor: number, fractionDigits = 0) =>
    `${preferences.currency} ${(minor / 100).toLocaleString(undefined, {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    })}`;

  if (loading) {
    return (
      <section className="mb-10 bg-card/20 border border-border rounded-2xl p-6 flex items-center gap-3 text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin" /> Computing forecast…
      </section>
    );
  }
  if (!forecast) return null;

  const chartData = [
    ...forecast.history.slice(-8).map(h => ({ label: h.month, expense: h.expense, forecast: undefined as number | undefined })),
    { label: forecast.forecast.month, expense: undefined as number | undefined, forecast: forecast.forecast.amount },
  ];

  return (
    <section className="mb-10 bg-card/20 border border-border rounded-2xl p-6 relative overflow-hidden">
      <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-primary/5 blur-[100px] rounded-full pointer-events-none" />

      <div className="flex items-center gap-2 mb-2">
        <Brain className="w-4 h-4 text-primary" />
        <h3 className="text-sm font-medium uppercase tracking-widest text-primary">Expense Forecast</h3>
        <span className="text-xs text-muted-foreground">
          method: {forecast.forecast.method.replace("-", " ")} · computed from your ledger
        </span>
      </div>

      <p className="text-sm text-foreground/90 leading-relaxed mb-6 relative z-10 max-w-3xl">
        {forecast.narrative}
        {!forecast.aiAvailable && (
          <span className="text-xs text-muted-foreground"> (deterministic summary — set AI_API_KEY for narrative AI)</span>
        )}
      </p>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6 relative z-10">
        <StatCard label="Next month forecast" value={fmt(forecast.forecast.amount)} />
        <StatCard label="Spent this month" value={fmt(forecast.pace.spentSoFar)} />
        <StatCard
          label="Full-month pace"
          value={fmt(forecast.pace.projectedTotal)}
          hint={`${forecast.pace.daysElapsed}/${forecast.pace.daysInMonth} days elapsed`}
        />
        <StatCard
          label="Budgets at risk"
          value={String(forecast.pace.budgetAlerts.length)}
          hint={
            forecast.pace.budgetAlerts[0]
              ? `${forecast.pace.budgetAlerts[0].name} +${fmt(forecast.pace.budgetAlerts[0].overBy)}`
              : "all on track"
          }
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 relative z-10">
        <div className="h-[300px] w-full bg-card/10 border border-border/50 rounded-xl p-4">
          <p className="text-xs text-muted-foreground mb-2">Historical vs projected monthly expenses</p>
          <ResponsiveContainer width="100%" height="90%">
            <BarChart data={chartData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} dy={10} />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                tickFormatter={val => `${preferences.currency === "NPR" ? "रू" : preferences.currency}${Number(val) / 1000}k`}
              />
              <RechartsTooltip
                contentStyle={{ backgroundColor: "var(--card)", borderColor: "var(--border)", borderRadius: "8px", color: "var(--foreground)" }}
                formatter={value => (value == null ? "—" : fmt(Number(value), 2))}
              />
              <Bar dataKey="expense" fill="#2563FF" radius={[4, 4, 0, 0]} maxBarSize={40} name="Actual" />
              <Bar dataKey="forecast" fill="#7c5cff" radius={[4, 4, 0, 0]} maxBarSize={40} name="Forecast" />
            </BarChart>
          </ResponsiveContainer>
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
                    {fmt(c.forecast)}
                    <span className="text-xs ml-2 opacity-70">({fmt(c.spentThisMonth)} this month)</span>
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
                  On pace to exceed {b.name}: {fmt(b.projectedSpend)} vs budget {fmt(b.budgetAmount)}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl bg-background/50 border border-border/50 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-medium font-numbers mt-1">{value}</p>
      {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
    </div>
  );
}
