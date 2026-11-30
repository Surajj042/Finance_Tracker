"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Plus, Tag } from "lucide-react";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveCategoriesStep, saveOnboardingStep } from "@/app/onboarding/actions";
import { formatMoney } from "@/lib/currency";
import { fromMinorUnits, parseUserAmount, toMinorUnits } from "@/lib/financial";
import { trackOnboardingEvent } from "@/lib/onboarding/analytics";
import { StepActions } from "../step-actions";
import type { OnboardingStepProps } from "../types";

export function CategoriesStep({
  state,
  nextStep,
  previousStep,
  goToStep,
  updatePreview,
}: OnboardingStepProps) {
  const initialBudgets = useMemo(() => {
    const entries = state.budgets
      .filter((budget) => budget.amount > 0)
      .map((budget) => [budget.categoryId, String(fromMinorUnits(budget.amount))] as const);
    return { ids: new Set(entries.map(([id]) => id)), amounts: Object.fromEntries(entries) };
  }, [state.budgets]);

  const [selected, setSelected] = useState<Set<string>>(initialBudgets.ids);
  const [amounts, setAmounts] = useState<Record<string, string>>(initialBudgets.amounts);
  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<"expense" | "income">("expense");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sortedCategories = useMemo(
    () =>
      [...state.categories].sort((a, b) => {
        if (a.type !== b.type) return a.type === "expense" ? -1 : 1;
        return a.name.localeCompare(b.name);
      }),
    [state.categories]
  );

  const selectedList = sortedCategories.filter((category) => selected.has(category.id));

  const total = useMemo(
    () =>
      selectedList.reduce((sum, category) => {
        const value = parseUserAmount(amounts[category.id] ?? "0");
        return sum + (Number.isFinite(value) ? toMinorUnits(value) : 0);
      }, 0),
    [selectedList, amounts]
  );

  useEffect(() => {
    updatePreview({ categoryCount: state.categories.length, budgetTotal: total });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total, state.categories.length]);

  const toggle = (categoryId: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(categoryId)) {
        next.delete(categoryId);
      } else {
        next.add(categoryId);
      }
      return next;
    });
  };

  const save = async () => {
    if (!nextStep) return;
    setSaving(true);
    setError(null);
    const budgets = selectedList
      .map((category) => ({ categoryId: category.id, amount: amounts[category.id] ?? "" }))
      .filter((item) => parseUserAmount(item.amount) > 0);

    const result = await saveCategoriesStep({
      budgets,
      newCategory: newName.trim() ? { name: newName.trim(), type: newType } : null,
      nextStep,
    });
    setSaving(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    trackOnboardingEvent("step_completed", { step: "categories" });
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
    trackOnboardingEvent("step_skipped", { step: "categories" });
    goToStep(nextStep);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
          Categories & budgets
        </span>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          A few envelopes, not a spreadsheet
        </h1>
        <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">
          Your default categories are already ready. Choose the ones you want to budget now and set
          a monthly limit — you can leave the rest for later.
        </p>
      </div>

      <div className="rounded-xl border border-border bg-background/50 p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-xs font-medium">Tap to include a category</p>
          <span className="font-numbers text-xs text-muted-foreground">
            {formatMoney(total, {
              currency: state.profile.currency,
              numberFormatting: state.profile.numberFormatting,
              decimalPrecision: state.profile.decimalPrecision,
            })}{" "}
            / month
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {sortedCategories.map((category) => {
            const active = selected.has(category.id);
            return (
              <button
                key={category.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggle(category.id)}
                className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-xs font-medium transition-colors ${
                  active
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card/50 text-muted-foreground hover:border-primary/40 hover:text-foreground"
                }`}
              >
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: category.color || "var(--primary)" }}
                  aria-hidden="true"
                />
                <span className="max-w-40 truncate">{category.name}</span>
                {active && <Check className="size-3" />}
              </button>
            );
          })}
          {sortedCategories.length === 0 && (
            <p className="py-2 text-xs text-muted-foreground">
              Categories are still loading. You can add one below.
            </p>
          )}
        </div>
      </div>

      {selectedList.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium">Monthly limits</p>
          {selectedList.map((category) => (
            <div
              key={category.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/40 px-3 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Tag className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate text-sm">{category.name}</span>
              </div>
              <div className="w-32 shrink-0">
                <CurrencyInput
                  value={amounts[category.id] ?? ""}
                  onChange={(event) =>
                    setAmounts((current) => ({ ...current, [category.id]: event.target.value }))
                  }
                  placeholder="0.00"
                  inputMode="decimal"
                  aria-label={`Monthly budget for ${category.name}`}
                  currencyPrefix={state.profile.currency === "NPR" ? "Rs" : undefined}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-dashed border-border bg-muted/20 p-3.5">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-medium">
          <Plus className="size-3.5 text-primary" />
          Add your own category
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder="e.g. Pet care"
            maxLength={80}
            autoComplete="off"
            className="flex-1"
          />
          <div className="w-full sm:w-36">
            <Select value={newType} onValueChange={(value) => { if (value) setNewType(value as "expense" | "income"); }}>
              <SelectTrigger className="w-full" aria-label="New category type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="expense">Expense</SelectItem>
                <SelectItem value="income">Income</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          Saved when you continue.
        </p>
      </div>

      <StepActions
        onBack={previousStep ? () => goToStep(previousStep) : undefined}
        onSkip={skip}
        onNext={save}
        saving={saving}
        error={error}
        nextLabel={newName.trim() ? "Save and continue" : "Continue"}
      />
    </div>
  );
}
