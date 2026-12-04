"use client";

import { useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, Sparkles, Wand2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { saveOnboardingStep } from "@/app/onboarding/actions";
import { parseQuickAdd } from "@/lib/quick-add/parser";
import { formatMoney } from "@/lib/currency";
import { trackOnboardingEvent } from "@/lib/onboarding/analytics";
import { StepActions } from "../step-actions";
import type { OnboardingStepProps } from "../types";

const EXAMPLES = ["Coffee 350 cash", "Salary 85000 bank", "yesterday 1.2k internet card"];

export function QuickAddStep({
  state,
  nextStep,
  previousStep,
  goToStep,
}: OnboardingStepProps) {
  const [value, setValue] = useState("Coffee 350 cash");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = useMemo(
    () =>
      parseQuickAdd(value, {
        accounts: state.accounts.map((account) => ({
          id: account.id,
          name: account.name,
          type: account.type,
          institution: account.institution,
          isArchived: account.isArchived,
        })),
        categories: state.categories.map((category) => ({
          id: category.id,
          name: category.name,
          type: category.type,
          icon: category.icon,
          color: category.color,
        })),
        defaultCurrency: state.profile.currency,
      }),
    [value, state.accounts, state.categories, state.profile.currency]
  );

  const amountLabel =
    parsed.amount.value === null
      ? "—"
      : formatMoney(parsed.amount.value, {
          currency: parsed.currency,
          numberFormatting: state.profile.numberFormatting,
          decimalPrecision: state.profile.decimalPrecision,
        });

  const save = async () => {
    if (!nextStep) return;
    setSaving(true);
    setError(null);
    const result = await saveOnboardingStep(nextStep);
    setSaving(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    trackOnboardingEvent("step_completed", { step: "quick-add" });
    goToStep(nextStep);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
          Quick add
        </span>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Type it the way you say it
        </h1>
        <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">
          FinSpace reads a short line and fills the amount, category, account and date. Try it — this
          preview is safe and saves nothing.
        </p>
      </div>

      <div className="space-y-2">
        <label htmlFor="quick-add-demo" className="text-xs font-medium">
          Try a transaction
        </label>
        <div className="relative">
          <Wand2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-primary" />
          <Input
            id="quick-add-demo"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="e.g. Coffee 350 cash"
            className="h-11 pl-10 text-sm"
            autoComplete="off"
            inputMode="text"
            enterKeyHint="done"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void save();
              }
            }}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => setValue(example)}
              className="rounded-full border border-border bg-card/50 px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
            >
              {example}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-background/50 p-4" aria-live="polite">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-xs font-medium">Parsed preview</p>
          <span className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
            <Sparkles className="size-3" />
            {Math.round(parsed.overallConfidence * 100)}% confident
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-lg border border-border/60 bg-card/40 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Merchant</p>
            <p className="truncate text-sm font-medium">{parsed.merchant.value || "—"}</p>
          </div>
          <div className="rounded-lg border border-border/60 bg-card/40 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Amount</p>
            <p className="font-numbers text-sm font-medium">{amountLabel}</p>
          </div>
          <div className="rounded-lg border border-border/60 bg-card/40 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Category</p>
            <p className="truncate text-sm font-medium">{parsed.category.value?.name || "Uncategorized"}</p>
          </div>
          <div className="rounded-lg border border-border/60 bg-card/40 px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Account</p>
            <p className="truncate text-sm font-medium">{parsed.account.value?.name || "Default account"}</p>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <span className="rounded-full bg-muted px-2 py-0.5 capitalize">{parsed.type.value}</span>
          <span>{parsed.date.value}</span>
          <span className="inline-flex items-center gap-1 text-emerald-800 dark:text-emerald-400">
            <CheckCircle2 className="size-3" />
            Ready to log
          </span>
        </div>

        {parsed.warnings.length > 0 && (
          <p className="mt-2 text-[11px] text-muted-foreground">{parsed.warnings[0]}</p>
        )}
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
        <ArrowRight className="mt-0.5 size-3.5 shrink-0 text-primary" />
        In the app, press Enter to save. Use the same bar on the dashboard or transactions page.
      </div>

      <StepActions
        onBack={previousStep ? () => goToStep(previousStep) : undefined}
        onSkip={save}
        skipLabel="Finish"
        onNext={save}
        nextLabel="Finish setup"
        saving={saving}
        error={error}
      />
    </div>
  );
}
