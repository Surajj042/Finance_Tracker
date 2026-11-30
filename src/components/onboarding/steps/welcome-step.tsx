"use client";

import { useState } from "react";
import { ArrowRight, Landmark, ShieldCheck, Sparkles, Tags, WalletCards } from "lucide-react";
import { Button } from "@/components/ui/button";
import { saveOnboardingStep } from "@/app/onboarding/actions";
import { trackOnboardingEvent } from "@/lib/onboarding/analytics";
import type { OnboardingStepProps } from "../types";

const FEATURES = [
  {
    icon: Landmark,
    title: "One clear picture",
    body: "Cash, bank, savings and cards side by side.",
  },
  {
    icon: Tags,
    title: "Categories that fit",
    body: "Smart defaults, ready the moment you arrive.",
  },
  {
    icon: WalletCards,
    title: "Fast everyday logging",
    body: "Type “coffee 350 cash” and keep moving.",
  },
];

export function WelcomeStep({ state, nextStep, goToStep, finish }: OnboardingStepProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    if (!nextStep) return;
    setSaving(true);
    setError(null);
    trackOnboardingEvent("flow_started", { replay: false });
    const result = await saveOnboardingStep(nextStep);
    setSaving(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    goToStep(nextStep);
  };

  const skip = async () => {
    setSaving(true);
    setError(null);
    await finish(true);
    setSaving(false);
  };

  return (
    <div className="space-y-7">
      <div className="space-y-3">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
          <Sparkles className="size-3" />
          Welcome, {state.user.name}
        </span>
        <h1 className="max-w-xl text-3xl font-semibold tracking-tight sm:text-4xl">
          Your money, finally in clear focus.
        </h1>
        <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">
          FinSpace is a private, editorial home for your accounts, budgets and investments.
          Set up the essentials now — or skip and explore with sensible defaults.
        </p>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-3">
        {FEATURES.map((feature) => {
          const Icon = feature.icon;
          return (
            <div
              key={feature.title}
              className="flex items-start gap-3 rounded-xl border border-border/70 bg-background/40 p-3 sm:block sm:p-4"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary sm:mb-3 sm:size-9">
                <Icon className="size-4" />
              </span>
              <div>
                <p className="text-sm font-medium">{feature.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground sm:mt-1">
                  {feature.body}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="hidden items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground sm:flex">
        <ShieldCheck className="size-4 shrink-0 text-primary" />
        Your records stay yours. Nothing is shared, and you can export or erase everything.
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Button type="button" onClick={start} disabled={saving} className="h-10 gap-2 px-5">
          {saving ? "Opening…" : "Get started"}
          {!saving && <ArrowRight className="size-4" />}
        </Button>
        <button
          type="button"
          onClick={skip}
          disabled={saving}
          className="px-1 py-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
        >
          Skip setup for now
        </button>
      </div>
    </div>
  );
}
