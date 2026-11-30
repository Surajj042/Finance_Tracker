"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { saveOnboardingStep, savePrivacyStep } from "@/app/onboarding/actions";
import { usePreferences } from "@/components/providers/preferences-provider";
import { formatMoney } from "@/lib/currency";
import { trackOnboardingEvent } from "@/lib/onboarding/analytics";
import { StepActions } from "../step-actions";
import type { OnboardingStepProps } from "../types";

function Toggle({
  checked,
  onToggle,
  label,
}: {
  checked: boolean;
  onToggle: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`h-5 w-10 shrink-0 rounded-full p-0.5 transition-colors ${
        checked ? "bg-primary" : "border border-border bg-muted"
      }`}
    >
      <span
        className={`block size-4 rounded-full bg-white shadow-xs transition-transform ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

export function PrivacyStep({
  state,
  nextStep,
  previousStep,
  goToStep,
  updatePreview,
}: OnboardingStepProps) {
  const { updateClientPreferences } = usePreferences();
  const [startInPrivacyMode, setStartInPrivacyMode] = useState(
    state.profile.privacy.startInPrivacyMode
  );
  const [privacyMask, setPrivacyMask] = useState(state.profile.privacy.privacyMask);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    updatePreview({ privacyMask });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [privacyMask]);

  const sample = formatMoney(482_500, {
    currency: state.profile.currency,
    numberFormatting: state.profile.numberFormatting,
    decimalPrecision: state.profile.decimalPrecision,
    privacy: privacyMask,
  });

  const save = async () => {
    if (!nextStep) return;
    setSaving(true);
    setError(null);
    const result = await savePrivacyStep({ startInPrivacyMode, privacyMask, nextStep });
    setSaving(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    updateClientPreferences({
      privacyMask,
      privacy: {
        ...state.profile.privacy,
        startInPrivacyMode,
        privacyMask,
      },
    });
    trackOnboardingEvent("step_completed", { step: "privacy" });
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
    trackOnboardingEvent("step_skipped", { step: "privacy" });
    goToStep(nextStep);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
          Privacy
        </span>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Your eyes only</h1>
        <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">
          FinSpace can hide every balance behind a tap. Choose the default that fits how you use
          your screen.
        </p>
      </div>

      <div className="rounded-xl border border-border bg-background/50 p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Everyday checking
            </p>
            <p className="mt-1 font-numbers text-xl font-semibold">{sample}</p>
          </div>
          <span className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            {privacyMask ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </span>
        </div>
        {privacyMask && (
          <p className="mt-2 text-[11px] text-muted-foreground">
            Balance hidden. Hold or hover to peek for 3 seconds.
          </p>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-background/40 p-4">
          <div>
            <p className="text-sm font-medium">Hide amounts right now</p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Mask balances and totals with •••• across the app.
            </p>
          </div>
          <Toggle
            checked={privacyMask}
            onToggle={() => setPrivacyMask((value) => !value)}
            label="Hide amounts right now"
          />
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-background/40 p-4">
          <div>
            <p className="text-sm font-medium">Start every session hidden</p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Open a new tab or device with balances already masked.
            </p>
          </div>
          <Toggle
            checked={startInPrivacyMode}
            onToggle={() => setStartInPrivacyMode((value) => !value)}
            label="Start every session in privacy mode"
          />
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
        Shortcut: Shift + P toggles privacy mode anywhere. Nothing is hidden from you permanently.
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
