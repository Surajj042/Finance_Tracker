"use client";

import { EyeOff, Landmark, Sparkles, Wallet } from "lucide-react";
import { formatMoney } from "@/lib/currency";
import { getCurrentCycle, shiftCycle } from "@/lib/budget-cycle";
import { Progress } from "@/components/ui/progress";
import type { OnboardingPreviewState } from "./types";

const DEMO_ACCOUNTS = [
  { name: "Everyday checking", type: "Bank Account", balance: 482_500 },
  { name: "Cash wallet", type: "Cash", balance: 12_000 },
];

export function OnboardingPreview({ preview }: { preview: OnboardingPreviewState }) {
  const cycle = getCurrentCycle({
    cycleStartDay: preview.cycleStartDay,
    shiftWeekendToFriday: preview.shiftWeekendToFriday,
  });
  const next = shiftCycle(cycle, 1, {
    cycleStartDay: preview.cycleStartDay,
    shiftWeekendToFriday: preview.shiftWeekendToFriday,
  });
  const accounts = preview.accounts.length > 0 ? preview.accounts : DEMO_ACCOUNTS;
  const total = accounts.reduce((sum, account) => sum + account.balance, 0);
  const budget = preview.budgetTotal;
  const spent = Math.round(budget * 0.42);

  const money = (value: number) =>
    formatMoney(value, {
      currency: preview.currency,
      numberFormatting: preview.numberFormatting,
      decimalPrecision: preview.decimalPrecision,
      privacy: preview.privacyMask,
    });

  return (
    <section
      aria-label="Live workspace preview"
      className="rounded-2xl border border-border bg-card/70 p-5 sm:p-6 shadow-xs backdrop-blur-sm"
    >
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Preview
          </p>
          <h2 className="mt-1 text-base font-semibold">Your workspace</h2>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
          <Sparkles className="size-3.5" />
          Live
        </span>
      </div>

      <div className="rounded-xl border border-border/70 bg-background/60 p-4 sm:p-5">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">Net worth</p>
        <p className="mt-1.5 font-numbers text-3xl font-semibold tracking-tight">{money(total)}</p>
        <p className="mt-1.5 text-xs text-muted-foreground">
          {accounts.length} {accounts.length === 1 ? "account" : "accounts"} · {preview.currency}
        </p>
      </div>

      <div className="mt-4 space-y-2.5">
        {accounts.slice(0, 4).map((account) => (
          <div
            key={`${account.name}-${account.type}`}
            className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/40 px-3.5 py-2.5"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                {account.type === "Cash" ? <Wallet className="size-4" /> : <Landmark className="size-4" />}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{account.name}</p>
                <p className="truncate text-xs text-muted-foreground">{account.type}</p>
              </div>
            </div>
            <span className="font-numbers text-sm font-medium">{money(account.balance)}</span>
          </div>
        ))}
      </div>

      <div className="mt-4 rounded-xl border border-border/60 bg-background/40 p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Budget cycle</p>
            <p className="mt-0.5 text-sm font-medium">{cycle.rangeLabel}</p>
          </div>
          <span className="rounded-full border border-border px-2.5 py-0.5 text-xs text-muted-foreground">
            Next {next.shortLabel}
          </span>
        </div>
        {budget > 0 ? (
          <div className="mt-3 space-y-1.5">
            <Progress value={Math.min(100, Math.round((spent / budget) * 100))} aria-label="Budget used preview" />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{money(spent)} used</span>
              <span>{money(budget)} budgeted</span>
            </div>
          </div>
        ) : (
          <p className="mt-2.5 text-xs text-muted-foreground">
            No envelopes yet · {preview.categoryCount} categories ready
          </p>
        )}
      </div>

      {preview.privacyMask && (
        <p className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-muted/60 px-2.5 py-1.5 text-xs text-muted-foreground">
          <EyeOff className="size-3.5" />
          Privacy mode on — amounts are masked
        </p>
      )}
    </section>
  );
}
