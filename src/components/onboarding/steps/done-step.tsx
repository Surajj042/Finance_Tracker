"use client";

import { useState } from "react";
import { ArrowRight, CalendarRange, CheckCircle2, Coins, EyeOff, Landmark, Tag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/currency";
import type { OnboardingStepProps } from "../types";

export function DoneStep({ state, preview, finish }: OnboardingStepProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = async () => {
    setSaving(true);
    setError(null);
    await finish(false);
    setSaving(false);
  };

  const accountCount = preview.accounts.length;
  const rows = [
    {
      icon: Coins,
      label: "Currency",
      value: `${preview.currency} · ${preview.numberFormatting} · ${preview.decimalPrecision} dp`,
    },
    {
      icon: CalendarRange,
      label: "Budget cycle",
      value: `Starts day ${preview.cycleStartDay}${preview.shiftWeekendToFriday ? " · Friday shift" : ""}`,
    },
    {
      icon: Landmark,
      label: "Accounts",
      value: accountCount === 0 ? "Cash account ready" : `${accountCount} ${accountCount === 1 ? "account" : "accounts"}`,
    },
    {
      icon: Tag,
      label: "Budgets",
      value:
        preview.budgetTotal > 0
          ? `${formatMoney(preview.budgetTotal, {
              currency: preview.currency,
              numberFormatting: preview.numberFormatting,
              decimalPrecision: preview.decimalPrecision,
            })} / month`
          : `${preview.categoryCount} categories ready`,
    },
    {
      icon: EyeOff,
      label: "Privacy",
      value: preview.privacyMask ? "Amounts start hidden" : "Amounts visible",
    },
  ];

  return (
    <div className="space-y-7">
      <div className="space-y-3">
        <span className="flex size-12 items-center justify-center rounded-full border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="size-6" />
        </span>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          You&apos;re set up{state.user.name ? `, ${state.user.name}` : ""}.
        </h1>
        <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
          Your workspace has the essentials. The dashboard is already populated — start with one
          transaction, or explore at your own pace.
        </p>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2">
        {rows.map((row) => {
          const Icon = row.icon;
          return (
            <li
              key={row.label}
              className="flex items-start gap-3 rounded-xl border border-border/70 bg-background/40 px-4 py-3"
            >
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground" aria-hidden="true">
                <Icon className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-wider text-muted-foreground">
                  {row.label}
                </p>
                <p className="mt-0.5 truncate text-sm font-medium">{row.value}</p>
              </div>
            </li>
          );
        })}
      </ul>

      {error && (
        <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Button type="button" onClick={go} disabled={saving} className="h-11 gap-2 px-6 text-sm">
          {saving ? "Opening dashboard…" : "Go to dashboard"}
          {!saving && <ArrowRight className="size-4" />}
        </Button>
        <p className="text-sm text-muted-foreground">
          You can replay this setup anytime in Settings.
        </p>
      </div>
    </div>
  );
}
