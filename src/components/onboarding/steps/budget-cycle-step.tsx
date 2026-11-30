"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";
import { saveBudgetCycleStep, saveOnboardingStep } from "@/app/onboarding/actions";
import {
  daysLeftInCycle,
  getCurrentCycle,
  shiftCycle,
} from "@/lib/budget-cycle";
import { trackOnboardingEvent } from "@/lib/onboarding/analytics";
import { StepActions } from "../step-actions";
import type { OnboardingStepProps } from "../types";

export function BudgetCycleStep({
  state,
  nextStep,
  previousStep,
  goToStep,
  updatePreview,
}: OnboardingStepProps) {
  const [day, setDay] = useState(state.profile.budgetCycle.cycleStartDay);
  const [shiftWeekend, setShiftWeekend] = useState(
    state.profile.budgetCycle.shiftWeekendToFriday
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const preview = useMemo(() => {
    const config = { cycleStartDay: day, shiftWeekendToFriday: shiftWeekend };
    const current = getCurrentCycle(config);
    const next = shiftCycle(current, 1, config);
    const left = daysLeftInCycle(config);
    return { current, next, left };
  }, [day, shiftWeekend]);

  useEffect(() => {
    updatePreview({ cycleStartDay: day, shiftWeekendToFriday: shiftWeekend });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, shiftWeekend]);

  const save = async () => {
    if (!nextStep) return;
    setSaving(true);
    setError(null);
    const result = await saveBudgetCycleStep({
      cycleStartDay: day,
      shiftWeekendToFriday: shiftWeekend,
      nextStep,
    });
    setSaving(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    trackOnboardingEvent("step_completed", { step: "budget-cycle" });
    goToStep(nextStep);
  };

  const skip = async () => {
    if (!nextStep) return;
    setSaving(true);
    setError(null);
    const result = await saveOnboardingStep(nextStep);
    setSaving(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    trackOnboardingEvent("step_skipped", { step: "budget-cycle" });
    goToStep(nextStep);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
          Budget cycle
        </span>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          When does your month start?
        </h1>
        <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">
          Most people start on the 1st. If your payday lands later, anchor budgets and reports to
          the day money actually arrives.
        </p>
      </div>

      <div className="rounded-xl border border-primary/25 bg-primary/5 p-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Current cycle
            </p>
            <p className="mt-0.5 text-sm font-semibold">{preview.current.rangeLabel}</p>
          </div>
          <div className="text-xs text-muted-foreground sm:text-right">
            <p className="font-medium text-foreground">
              {preview.left} {preview.left === 1 ? "day" : "days"} left
            </p>
            <p>Next: {preview.next.rangeLabel}</p>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-medium">Start day of the month</label>
          {day !== 1 && (
            <button
              type="button"
              onClick={() => setDay(1)}
              className="text-xs font-medium text-primary hover:underline"
            >
              Reset to 1st
            </button>
          )}
        </div>
        <div
          role="radiogroup"
          aria-label="Budget cycle start day"
          className="grid grid-cols-7 gap-1.5 sm:gap-2"
        >
          {Array.from({ length: 31 }, (_, index) => index + 1).map((value) => {
            const selected = value === day;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`Day ${value}`}
                onClick={() => setDay(value)}
                className={`min-h-10 rounded-lg border font-numbers text-xs font-medium transition-colors sm:text-sm ${
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card/50 text-foreground hover:border-primary/40 hover:bg-accent"
                }`}
              >
                {value}
              </button>
            );
          })}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Days 29–31 automatically use the last day of shorter months. Stored transactions are never
          moved.
        </p>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-background/40 p-4">
        <div>
          <p className="text-sm font-medium">Shift weekend starts to Friday</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Match payroll that clears early when payday lands on Saturday or Sunday.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={shiftWeekend}
          aria-label="Shift weekend start day to previous Friday"
          onClick={() => setShiftWeekend((value) => !value)}
          className={`h-5 w-10 shrink-0 rounded-full p-0.5 transition-colors ${
            shiftWeekend ? "bg-primary" : "border border-border bg-muted"
          }`}
        >
          <span
            className={`block size-4 rounded-full bg-white shadow-xs transition-transform ${
              shiftWeekend ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      <div className="flex items-start gap-2 text-xs text-muted-foreground">
        <CalendarDays className="mt-0.5 size-3.5 shrink-0 text-primary" />
        Dashboard, budgets and reports all follow this cycle. You can change it in Settings later.
      </div>

      <StepActions
        onBack={previousStep ? () => goToStep(previousStep) : undefined}
        onSkip={skip}
        onNext={save}
        saving={saving}
        error={error}
      />
    </div>
  );
}
