"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Circle, HelpCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { completeOnboarding } from "@/app/onboarding/actions";
import {
  getApplicableSteps,
  getNextStepId,
  getPreviousStepId,
  getStepProgress,
  type OnboardingStepId,
} from "@/lib/onboarding/steps";
import { trackOnboardingEvent } from "@/lib/onboarding/analytics";
import { OnboardingPreview } from "./preview-panel";
import type { OnboardingInitialState } from "@/app/onboarding/state-loader";
import { WelcomeStep } from "./steps/welcome-step";
import { CurrencyStep } from "./steps/currency-step";
import { BudgetCycleStep } from "./steps/budget-cycle-step";
import { AccountsStep } from "./steps/accounts-step";
import { CategoriesStep } from "./steps/categories-step";
import { PrivacyStep } from "./steps/privacy-step";
import { QuickAddStep } from "./steps/quick-add-step";
import { DoneStep } from "./steps/done-step";
import type { OnboardingPreviewState, OnboardingStepProps } from "./types";

const STEPS = getApplicableSteps();

function initialPreview(state: OnboardingInitialState): OnboardingPreviewState {
  return {
    currency: state.profile.currency,
    numberFormatting: state.profile.numberFormatting,
    decimalPrecision: state.profile.decimalPrecision,
    cycleStartDay: state.profile.budgetCycle.cycleStartDay,
    shiftWeekendToFriday: state.profile.budgetCycle.shiftWeekendToFriday,
    accounts: state.accounts
      .filter((account) => !account.isArchived)
      .map((account) => ({ name: account.name, type: account.type, balance: account.balance })),
    categoryCount: state.categories.length,
    budgetTotal: state.budgets.reduce((sum, budget) => sum + Math.max(0, budget.amount), 0),
    privacyMask: state.profile.privacy.privacyMask,
  };
}

export function OnboardingFlow({
  stepId,
  initialState,
  replay,
  resumeStepId,
}: {
  stepId: OnboardingStepId;
  initialState: OnboardingInitialState;
  replay: boolean;
  resumeStepId: OnboardingStepId;
}) {
  const router = useRouter();
  const [preview, setPreview] = useState<OnboardingPreviewState>(() => initialPreview(initialState));
  const [finishing, setFinishing] = useState(false);
  const mainRef = useRef<HTMLDivElement>(null);

  const index = STEPS.findIndex((step) => step.id === stepId);
  const previousStep = getPreviousStepId(stepId);
  const nextStep = getNextStepId(stepId);
  const progress = getStepProgress(stepId);
  const stepNumber = progress.current;
  const totalSteps = progress.total;
  const current = STEPS[index] ?? STEPS[0];
  const resumeIndex = STEPS.findIndex((step) => step.id === resumeStepId);

  useEffect(() => {
    trackOnboardingEvent("step_viewed", {
      step: stepId,
      index: stepNumber,
      total: totalSteps,
      replay,
    });
    window.scrollTo({ top: 0, behavior: "auto" });
    const heading = mainRef.current?.querySelector<HTMLElement>("h1");
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      heading.style.outline = "none";
      heading.focus({ preventScroll: true });
    }
  }, [stepId, stepNumber, totalSteps, replay]);

  const goToStep = (step: OnboardingStepId) => {
    router.push(`/onboarding/${step}${replay ? "?replay=1" : ""}`);
  };

  const finish = async (skipped = false) => {
    setFinishing(true);
    try {
      const result = await completeOnboarding(skipped);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      trackOnboardingEvent(skipped ? "flow_skipped" : "flow_completed", {
        step: stepId,
        replay,
      });
      router.push("/dashboard");
      router.refresh();
    } catch {
      toast.error("Could not finish setup. Please try again.");
    } finally {
      setFinishing(false);
    }
  };

  const updatePreview = (partial: Partial<OnboardingPreviewState>) => {
    setPreview((value) => ({ ...value, ...partial }));
  };

  const stepProps: OnboardingStepProps = {
    state: initialState,
    stepId,
    preview,
    updatePreview,
    nextStep,
    previousStep,
    replay,
    goToStep,
    finish,
  };

  const content = useMemo(() => {
    switch (stepId) {
      case "welcome":
        return <WelcomeStep {...stepProps} />;
      case "currency":
        return <CurrencyStep {...stepProps} />;
      case "budget-cycle":
        return <BudgetCycleStep {...stepProps} />;
      case "accounts":
        return <AccountsStep {...stepProps} />;
      case "categories":
        return <CategoriesStep {...stepProps} />;
      case "privacy":
        return <PrivacyStep {...stepProps} />;
      case "quick-add":
        return <QuickAddStep {...stepProps} />;
      case "done":
        return <DoneStep {...stepProps} />;
      default:
        return <WelcomeStep {...stepProps} />;
    }
    // stepProps.preview changes on every keystroke and must reach the preview panel,
    // not re-render the step component from scratch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepId, initialState, preview, nextStep, previousStep, replay]);

  const canJumpTo = (target: OnboardingStepId, targetIndex: number) => {
    if (replay) return true;
    return targetIndex <= Math.max(index, resumeIndex);
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-7xl 2xl:max-w-[1600px] items-center justify-between gap-1.5 min-[360px]:gap-2 sm:gap-3 px-2.5 min-[360px]:px-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <BrandLogo className="h-7 min-[360px]:h-9 sm:h-10 w-auto" href="/" />
            <span className="hidden rounded-full border border-border bg-card/60 px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground sm:inline">
              Setup{replay ? " · replay" : ""}
            </span>
          </div>
          <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
            <span className="text-xs text-muted-foreground whitespace-nowrap shrink-0 lg:hidden" aria-hidden="true">
              {progress.current}
              <span className="hidden min-[360px]:inline"> of </span>
              <span className="min-[360px]:hidden">/</span>
              {progress.total}
            </span>
            <Link
              href="/help"
              className="hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:inline-flex"
            >
              <HelpCircle className="size-4" />
              Help
            </Link>
            <ThemeToggle />
            {stepId !== "done" && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void finish(true)}
                disabled={finishing}
                className="px-2 min-[360px]:px-3 text-xs sm:text-sm text-muted-foreground whitespace-nowrap shrink-0"
              >
                {finishing ? <Loader2 className="size-3.5 animate-spin" /> : null}
                <span>
                  Skip<span className="sr-only min-[360px]:not-sr-only"> setup</span>
                </span>
              </Button>
            )}
          </div>
        </div>

        {/* Mobile / tablet progress: slim segments, not a wide stepper. */}
        <div className="mx-auto flex w-full max-w-7xl 2xl:max-w-[1600px] gap-1 px-4 pb-2 sm:px-6 lg:hidden" aria-hidden="true">
          {STEPS.map((step, stepIndex) => (
            <span
              key={step.id}
              className={`h-1 flex-1 rounded-full transition-colors ${
                stepIndex <= index ? "bg-primary" : "bg-muted"
              }`}
            />
          ))}
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-7xl 2xl:max-w-[1600px] flex-1 items-start gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-10 lg:px-8 lg:py-12 xl:grid-cols-[260px_minmax(0,1fr)_380px] 2xl:grid-cols-[280px_minmax(0,1fr)_420px]">
        <aside className="hidden lg:block" aria-label="Onboarding progress">
          <nav className="sticky top-24 space-y-1.5">
            <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {replay ? "Replay setup" : "First-run setup"}
            </p>
            {STEPS.map((step, stepIndex) => {
              const active = step.id === stepId;
              const complete = stepIndex < index;
              const enabled = canJumpTo(step.id, stepIndex);
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => enabled && goToStep(step.id)}
                  disabled={!enabled}
                  aria-current={active ? "step" : undefined}
                  className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                    active
                      ? "bg-primary/10 text-primary"
                      : enabled
                        ? "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                        : "cursor-not-allowed text-muted-foreground/45"
                  }`}
                >
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center">
                    {complete ? (
                      <span className="flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="size-3" />
                      </span>
                    ) : active ? (
                      <span className="size-3 rounded-full bg-primary ring-4 ring-primary/15" />
                    ) : (
                      <Circle className="size-3.5" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{step.shortTitle}</span>
                    <span className="mt-0.5 block text-xs leading-snug opacity-80">
                      {step.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        <main className="mx-auto w-full max-w-2xl min-w-0 lg:mx-0 lg:max-w-none">
          <div
            ref={mainRef}
            className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-8 lg:p-10"
          >
            <div key={stepId} className="animate-in fade-in-50 duration-200">
              {content}
            </div>
          </div>

          <p className="mx-auto mt-4 max-w-2xl text-center text-xs leading-relaxed text-muted-foreground lg:mx-0 lg:text-left">
            Your data stays private. Setup writes to the same account, category and preference
            records you use in the app.
          </p>
        </main>

        <aside className="hidden xl:block" aria-label="Live preview">
          <div className="sticky top-24">
            <OnboardingPreview preview={preview} />
          </div>
        </aside>
      </div>

      <footer className="border-t border-border/50 py-4">
        <div className="mx-auto flex max-w-7xl 2xl:max-w-[1600px] flex-col items-center justify-between gap-2 px-4 text-xs text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
          <span>© {new Date().getFullYear()} FinSpace</span>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="transition-colors hover:text-foreground">
              Privacy
            </Link>
            <Link href="/terms" className="transition-colors hover:text-foreground">
              Terms
            </Link>
            <Link href="/help" className="transition-colors hover:text-foreground">
              Concierge
            </Link>
          </div>
        </div>
      </footer>

      <span className="sr-only" role="status" aria-live="polite">
        Step {progress.current} of {progress.total}: {current.title}
      </span>
    </div>
  );
}
