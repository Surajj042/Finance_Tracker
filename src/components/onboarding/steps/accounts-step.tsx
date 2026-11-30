"use client";

import { useEffect, useState } from "react";
import { Landmark, Trash2, Wallet } from "lucide-react";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { saveAccountsStep, saveOnboardingStep } from "@/app/onboarding/actions";
import { formatMoney } from "@/lib/currency";
import { parseUserAmount, toMinorUnits } from "@/lib/financial";
import { trackOnboardingEvent } from "@/lib/onboarding/analytics";
import { StepActions } from "../step-actions";
import type { OnboardingStepProps } from "../types";

interface DraftAccount {
  key: string;
  name: string;
  type: string;
  balance: string;
}

const ACCOUNT_TYPES = ["Cash", "Bank Account", "Savings", "Credit Card", "Investment"];

const QUICK_ADD = [
  { type: "Cash", label: "Cash", icon: Wallet },
  { type: "Bank Account", label: "Bank", icon: Landmark },
  { type: "Savings", label: "Savings", icon: Landmark },
  { type: "Credit Card", label: "Card", icon: Wallet },
];

function uniqueAccountName(base: string, taken: Set<string>) {
  if (!taken.has(base.toLowerCase())) return base;
  let index = 2;
  while (taken.has(`${base} ${index}`.toLowerCase())) index += 1;
  return `${base} ${index}`;
}

export function AccountsStep({
  state,
  nextStep,
  previousStep,
  goToStep,
  updatePreview,
}: OnboardingStepProps) {
  const existing = state.accounts.filter((account) => !account.isArchived);
  const [drafts, setDrafts] = useState<DraftAccount[]>(() =>
    existing.length === 0
      ? [{ key: "new-0", name: "Cash", type: "Cash", balance: "" }]
      : []
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const taken = new Set(existing.map((account) => account.name.toLowerCase()));
    const draftPreview = drafts
      .filter((draft) => draft.name.trim())
      .map((draft) => {
        const name = draft.name.trim();
        const key = name.toLowerCase();
        // Duplicates of already-saved accounts are ignored by the server.
        if (taken.has(key)) return null;
        const amount = parseUserAmount(draft.balance);
        return {
          name,
          type: draft.type,
          balance: Number.isFinite(amount) ? toMinorUnits(amount) : 0,
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    updatePreview({
      accounts: [
        ...existing.map((account) => ({
          name: account.name,
          type: account.type,
          balance: account.balance,
        })),
        ...draftPreview,
      ],
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drafts]);

  const addDraft = (type: string, label: string) => {
    setDrafts((current) => {
      const taken = new Set([
        ...existing.map((account) => account.name.toLowerCase()),
        ...current.map((draft) => draft.name.toLowerCase()),
      ]);
      return [
        ...current,
        {
          key: `draft-${Date.now()}-${current.length}`,
          name: uniqueAccountName(label, taken),
          type,
          balance: "",
        },
      ];
    });
  };

  const updateDraft = (key: string, patch: Partial<DraftAccount>) => {
    setDrafts((current) =>
      current.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft))
    );
  };

  const removeDraft = (key: string) => {
    setDrafts((current) => current.filter((draft) => draft.key !== key));
  };

  const save = async () => {
    if (!nextStep) return;
    setSaving(true);
    setError(null);
    const result = await saveAccountsStep({
      accounts: drafts.map(({ name, type, balance }) => ({ name, type, balance })),
      nextStep,
    });
    setSaving(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    trackOnboardingEvent("step_completed", { step: "accounts" });
    goToStep(nextStep);
  };

  const skip = async () => {
    if (!nextStep) return;
    setSaving(true);
    setError(null);
    // Empty drafts still seed a default Cash account when the user has none.
    const result =
      existing.length === 0
        ? await saveAccountsStep({ accounts: [], nextStep })
        : await saveOnboardingStep(nextStep);
    setSaving(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    trackOnboardingEvent("step_skipped", { step: "accounts" });
    goToStep(nextStep);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
          Accounts
        </span>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Add your accounts</h1>
        <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">
          Start with the money you check most often. You can add more anytime — nothing is linked
          to a bank here.
        </p>
      </div>

      {existing.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">Already in your workspace</p>
          <div className="space-y-2">
            {existing.map((account) => (
              <div
                key={account.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/40 px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    {account.type === "Cash" ? <Wallet className="size-4" /> : <Landmark className="size-4" />}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{account.name}</p>
                    <p className="text-[11px] text-muted-foreground">{account.type}</p>
                  </div>
                </div>
                <span className="font-numbers text-xs font-medium">
                  {formatMoney(account.balance, {
                    currency: state.profile.currency,
                    numberFormatting: state.profile.numberFormatting,
                    decimalPrecision: state.profile.decimalPrecision,
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {QUICK_ADD.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.type}
              type="button"
              onClick={() => addDraft(item.type, item.label)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-card/60 px-3 text-xs font-medium transition-colors hover:border-primary/40 hover:bg-primary/5"
            >
              <Icon className="size-3.5 text-muted-foreground" />
              {item.label}
            </button>
          );
        })}
      </div>

      {drafts.length > 0 && (
        <div className="space-y-3">
          {drafts.map((draft, index) => (
            <div key={draft.key} className="rounded-xl border border-border bg-background/50 p-3.5">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-medium text-muted-foreground">
                  {existing.length > 0 ? `New account ${index + 1}` : "Your first account"}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => removeDraft(draft.key)}
                  aria-label={`Remove ${draft.name || "account"}`}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Account name</label>
                  <Input
                    value={draft.name}
                    onChange={(event) => updateDraft(draft.key, { name: event.target.value })}
                    placeholder="e.g. Everyday checking"
                    maxLength={100}
                    autoComplete="off"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Type</label>
                  <Select
                    value={draft.type}
                    onValueChange={(value) => {
                      if (value) updateDraft(draft.key, { type: value });
                    }}
                  >
                    <SelectTrigger className="w-full" aria-label={`Type for ${draft.name || "account"}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ACCOUNT_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {type}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-medium">Starting balance</label>
                  <CurrencyInput
                    value={draft.balance}
                    onChange={(event) => updateDraft(draft.key, { balance: event.target.value })}
                    placeholder="0.00"
                    inputMode="decimal"
                    aria-label={`Starting balance for ${draft.name || "account"}`}
                    currencyPrefix={
                      state.profile.currency === "NPR" ? "Rs" : undefined
                    }
                  />
                  <p className="text-[11px] text-muted-foreground">
                    For a credit card, enter the amount owed as a negative number.
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {existing.length === 0 && drafts.length === 0 && (
        <div className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-6 text-center">
          <p className="text-sm font-medium">No accounts yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Continue and we&apos;ll create a simple Cash account so the dashboard works immediately.
          </p>
        </div>
      )}

      <StepActions
        onBack={previousStep ? () => goToStep(previousStep) : undefined}
        onSkip={skip}
        onNext={save}
        saving={saving}
        error={error}
        nextLabel={drafts.some((draft) => draft.name.trim()) ? "Add accounts" : "Continue"}
      />
    </div>
  );
}
