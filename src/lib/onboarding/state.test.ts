import { describe, expect, it } from "vitest";
import {
  ONBOARDING_CUTOVER,
  hasFinishedOnboarding,
  isOnboardingRequired,
  normalizeRequestedStep,
  readOnboardingProgress,
  resolveResumeStep,
} from "./state";
import {
  ONBOARDING_FEATURES,
  getApplicableSteps,
  getNextStepId,
  getPreviousStepId,
  getStepProgress,
  isOnboardingStepId,
} from "./steps";
import { detectCurrencyFromLocale } from "./currency";

const NEW_PROFILE = {
  createdAt: new Date(ONBOARDING_CUTOVER + 60_000).toISOString(),
  preferences: {},
};

describe("onboarding step registry", () => {
  it("is data-driven and contains the expected flow", () => {
    const ids = getApplicableSteps().map((step) => step.id);
    expect(ids).toEqual([
      "welcome",
      "currency",
      "budget-cycle",
      "accounts",
      "categories",
      "privacy",
      "quick-add",
      "done",
    ]);
  });

  it("drops steps whose feature flag is off", () => {
    const ids = getApplicableSteps({
      ...ONBOARDING_FEATURES,
      accounts: false,
      customBudgetCycle: false,
    }).map((step) => step.id);

    expect(ids).not.toContain("accounts");
    expect(ids).not.toContain("budget-cycle");
    expect(ids[ids.length - 1]).toBe("done");
  });

  it("walks forward and backward, and reports progress", () => {
    expect(getNextStepId("welcome")).toBe("currency");
    expect(getPreviousStepId("welcome")).toBeNull();
    expect(getPreviousStepId("currency")).toBe("welcome");
    expect(getNextStepId("done")).toBeNull();

    const progress = getStepProgress("accounts");
    expect(progress.current).toBe(4);
    expect(progress.total).toBe(8);
    expect(progress.percent).toBe(50);
  });

  it("validates step ids", () => {
    expect(isOnboardingStepId("currency")).toBe(true);
    expect(isOnboardingStepId("billing")).toBe(false);
    expect(isOnboardingStepId(null)).toBe(false);
  });
});

describe("onboarding persistence", () => {
  it("reads a versioned progress object and ignores invalid steps", () => {
    expect(
      readOnboardingProgress({ onboarding: { version: 1, currentStep: "currency" } })
    ).toMatchObject({ version: 1, currentStep: "currency" });

    expect(
      readOnboardingProgress({ onboarding: { version: 1, currentStep: "gone" } })?.currentStep
    ).toBeUndefined();
    expect(readOnboardingProgress({})).toBeNull();
  });

  it("recognises completed and skipped flows", () => {
    expect(hasFinishedOnboarding({})).toBe(false);
    expect(hasFinishedOnboarding({ onboarding: { completedAt: "2026-11-30T10:00:00Z" } })).toBe(true);
    expect(hasFinishedOnboarding({ onboarding: { skippedAt: "2026-11-30T10:00:00Z" } })).toBe(true);
  });

  it("resumes at the saved applicable step", () => {
    expect(resolveResumeStep("privacy")).toBe("privacy");
    expect(resolveResumeStep("gone" as never)).toBe("welcome");
    expect(
      resolveResumeStep("accounts", { ...ONBOARDING_FEATURES, accounts: false })
    ).toBe("welcome");
  });

  it("normalizes unknown deep links to the resume step", () => {
    expect(normalizeRequestedStep("currency", "privacy")).toBe("currency");
    expect(normalizeRequestedStep("nope", "privacy")).toBe("privacy");
    expect(normalizeRequestedStep("accounts", "privacy", {
      ...ONBOARDING_FEATURES,
      accounts: false,
    })).toBe("privacy");
  });
});

describe("first-run guard", () => {
  it("requires onboarding for a brand-new account with no data", () => {
    expect(
      isOnboardingRequired({ profile: NEW_PROFILE, accounts: [], transactions: [] })
    ).toBe(true);
  });

  it("never re-runs for completed, skipped, existing, or populated accounts", () => {
    expect(
      isOnboardingRequired({
        profile: { ...NEW_PROFILE, preferences: { onboarding: { completedAt: "2026-11-30T10:00:00Z" } } },
        accounts: [],
        transactions: [],
      })
    ).toBe(false);

    expect(
      isOnboardingRequired({
        profile: { ...NEW_PROFILE, preferences: { onboarding: { skippedAt: "2026-11-30T10:00:00Z" } } },
        accounts: [],
        transactions: [],
      })
    ).toBe(false);

    expect(
      isOnboardingRequired({
        profile: {
          createdAt: new Date(ONBOARDING_CUTOVER - 86_400_000).toISOString(),
          preferences: {},
        },
        accounts: [],
        transactions: [],
      })
    ).toBe(false);

    expect(
      isOnboardingRequired({
        profile: NEW_PROFILE,
        accounts: [{ id: "a" }],
        transactions: [],
      })
    ).toBe(false);

    expect(
      isOnboardingRequired({
        profile: NEW_PROFILE,
        accounts: [],
        transactions: [{ id: "t" }],
      })
    ).toBe(false);
  });
});

describe("currency auto-detection", () => {
  it("maps common browser locales to supported currencies", () => {
    expect(detectCurrencyFromLocale("en-US")).toBe("USD");
    expect(detectCurrencyFromLocale("en-IN")).toBe("INR");
    expect(detectCurrencyFromLocale("ne-NP")).toBe("NPR");
    expect(detectCurrencyFromLocale("de-DE")).toBe("EUR");
    expect(detectCurrencyFromLocale("ja-JP")).toBe("JPY");
    expect(detectCurrencyFromLocale("en-GB")).toBe("GBP");
  });

  it("falls back cleanly for unknown or missing locales", () => {
    expect(detectCurrencyFromLocale(undefined)).toBe("USD");
    expect(detectCurrencyFromLocale("xx-XX")).toBe("USD");
    expect(detectCurrencyFromLocale("en-US", "NPR")).toBe("USD");
  });
});
