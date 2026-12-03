"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Globe2, Search, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveCurrencyStep, saveOnboardingStep } from "@/app/onboarding/actions";
import { formatMoney, SUPPORTED_CURRENCIES } from "@/lib/currency";
import { detectCurrencyFromLocale } from "@/lib/onboarding/currency";
import { trackOnboardingEvent } from "@/lib/onboarding/analytics";
import { StepActions } from "../step-actions";
import type { OnboardingStepProps } from "../types";

const FLAGS: Record<string, string> = {
  USD: "🇺🇸",
  EUR: "🇪🇺",
  GBP: "🇬🇧",
  JPY: "🇯🇵",
  NPR: "🇳🇵",
  INR: "🇮🇳",
  CAD: "🇨🇦",
  AUD: "🇦🇺",
};

const CURRENCIES = Object.values(SUPPORTED_CURRENCIES);

const FORMATS = [
  { id: "comma", label: "1,234,567.89", hint: "US / international" },
  { id: "indian", label: "12,34,567.89", hint: "Lakh / crore" },
  { id: "period", label: "1.234.567,89", hint: "European" },
  { id: "space", label: "1 234 567.89", hint: "Space grouped" },
];

export function CurrencyStep({
  state,
  nextStep,
  previousStep,
  goToStep,
  replay,
  updatePreview,
}: OnboardingStepProps) {
  const [currency, setCurrency] = useState(state.profile.currency);
  const [format, setFormat] = useState(state.profile.numberFormatting);
  const [precision, setPrecision] = useState(state.profile.decimalPrecision);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detected, setDetected] = useState<string | null>(null);

  const fresh = !state.progress?.currentStep && !replay;

  useEffect(() => {
    if (!fresh || state.profile.currency !== "USD") return;
    const suggestion = detectCurrencyFromLocale(
      typeof navigator !== "undefined" ? navigator.language : undefined
    );
    if (!suggestion || suggestion === "USD") return;
    // Defer to the next task so the browser-locale suggestion never causes a
    // synchronous cascading render during hydration.
    const id = window.setTimeout(() => {
      setDetected(suggestion);
      setCurrency(suggestion);
    }, 0);
    return () => window.clearTimeout(id);
    // Run once on mount; the user can override immediately after.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    updatePreview({ currency, numberFormatting: format, decimalPrecision: precision });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currency, format, precision]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CURRENCIES;
    return CURRENCIES.filter(
      (item) =>
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.symbol.toLowerCase().includes(q)
    );
  }, [query]);

  const sample = formatMoney(123_456_789, {
    currency,
    numberFormatting: format,
    decimalPrecision: precision,
  });

  const save = async () => {
    if (!nextStep) return;
    setSaving(true);
    setError(null);
    const result = await saveCurrencyStep({
      currency,
      numberFormatting: format,
      decimalPrecision: precision,
      nextStep,
    });
    setSaving(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    trackOnboardingEvent("step_completed", { step: "currency" });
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
    trackOnboardingEvent("step_skipped", { step: "currency" });
    goToStep(nextStep);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
          Currency & region
        </span>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          How should money read?
        </h1>
        <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">
          Pick your primary currency. We&apos;ll use it for balances, budgets and reports — you
          can change it later in Settings.
        </p>
      </div>

      {detected && (
        <p className="inline-flex flex-wrap max-w-full items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-[11px] text-primary">
          <Sparkles className="size-3 shrink-0" />
          <span>Suggested from your browser: {detected}</span>
        </p>
      )}

      <div className="rounded-xl border border-border bg-background/50 p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <label htmlFor="currency-search" className="text-xs font-medium">
            Primary currency
          </label>
          <span className="font-numbers text-xs text-muted-foreground">{sample}</span>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="currency-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search code or name…"
            className="h-10 pl-9"
            autoComplete="off"
          />
        </div>

        <div
          role="radiogroup"
          aria-label="Primary currency"
          className="mt-3 grid max-h-56 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2"
        >
          {filtered.map((item) => {
            const selected = currency === item.code;
            return (
              <button
                key={item.code}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setCurrency(item.code)}
                className={`flex min-h-11 items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors ${
                  selected
                    ? "border-primary bg-primary/10"
                    : "border-border/70 bg-card/40 hover:border-primary/40 hover:bg-card"
                }`}
              >
                <span className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span className="text-base shrink-0" aria-hidden="true">{FLAGS[item.code] ?? "◆"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold">{item.code}</span>
                    <span className="block truncate text-[10px] text-muted-foreground">{item.name}</span>
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                  {item.symbol}
                  {selected && <Check className="size-3.5 text-primary" />}
                </span>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <p className="col-span-full py-4 text-center text-xs text-muted-foreground">
              No currencies match “{query}”.
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 *:min-w-0">
        <div className="space-y-2 min-w-0">
          <label className="text-xs font-medium">Number grouping</label>
          <Select value={format} onValueChange={(value) => { if (value) setFormat(value); }}>
            <SelectTrigger className="w-full" aria-label="Number grouping">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FORMATS.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.label} · {item.hint}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2 min-w-0">
          <label className="text-xs font-medium">Decimal places</label>
          <Select value={precision} onValueChange={(value) => { if (value) setPrecision(value); }}>
            <SelectTrigger className="w-full" aria-label="Decimal places">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">0 — whole amounts</SelectItem>
              <SelectItem value="2">2 — standard</SelectItem>
              <SelectItem value="3">3 — high precision</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
        <Globe2 className="mt-0.5 size-3.5 shrink-0 text-primary" />
        Amounts stay in integer minor units, so changing display format never changes stored value.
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
