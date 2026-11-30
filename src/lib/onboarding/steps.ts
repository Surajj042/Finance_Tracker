/**
 * Onboarding step registry.
 *
 * Steps are data. The flow renders whatever `getApplicableSteps()` returns, so
 * adding/removing/reordering a step is a change to this file plus its component
 * mapping — not scattered booleans in the shell.
 */

export type OnboardingStepId =
  | "welcome"
  | "currency"
  | "budget-cycle"
  | "accounts"
  | "categories"
  | "privacy"
  | "quick-add"
  | "done";

/**
 * Feature flags for capabilities that do not exist yet. A step whose feature is
 * false simply disappears; when the capability ships, flip its flag and the
 * step appears automatically. Only implemented capabilities are true today.
 */
export interface OnboardingFeatureFlags {
  multiCurrencyConversion: boolean;
  customBudgetCycle: boolean;
  accounts: boolean;
  budgets: boolean;
  privacyMode: boolean;
  quickAdd: boolean;
  recurringBills: boolean;
  hoursWorked: boolean;
  virtualRoundUps: boolean;
  ious: boolean;
  tripTags: boolean;
  smartTransferMatching: boolean;
  wrappedRecap: boolean;
}

export const ONBOARDING_FEATURES: OnboardingFeatureFlags = {
  multiCurrencyConversion: false,
  customBudgetCycle: true,
  accounts: true,
  budgets: true,
  privacyMode: true,
  quickAdd: true,
  recurringBills: true,
  hoursWorked: false,
  virtualRoundUps: false,
  ious: true,
  tripTags: false,
  smartTransferMatching: false,
  wrappedRecap: false,
};

export interface OnboardingStep {
  id: OnboardingStepId;
  index: number;
  title: string;
  shortTitle: string;
  description: string;
  /** Every step except the final one can be left without completing its data. */
  skippable: boolean;
  isApplicable: (flags: OnboardingFeatureFlags) => boolean;
}

export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: "welcome",
    index: 0,
    title: "Welcome to FinSpace",
    shortTitle: "Welcome",
    description: "A calm, private home for your money.",
    skippable: true,
    isApplicable: () => true,
  },
  {
    id: "currency",
    index: 1,
    title: "Currency & region",
    shortTitle: "Currency",
    description: "Choose how amounts are shown across the app.",
    skippable: true,
    isApplicable: () => true,
  },
  {
    id: "budget-cycle",
    index: 2,
    title: "When does your month start?",
    shortTitle: "Cycle",
    description: "Anchor budgets and reports to your payday.",
    skippable: true,
    isApplicable: (flags) => flags.customBudgetCycle,
  },
  {
    id: "accounts",
    index: 3,
    title: "Add your accounts",
    shortTitle: "Accounts",
    description: "Cash, bank, savings, cards — one clear picture.",
    skippable: true,
    isApplicable: (flags) => flags.accounts,
  },
  {
    id: "categories",
    index: 4,
    title: "Categories & budgets",
    shortTitle: "Categories",
    description: "Start from the defaults and set a few envelopes.",
    skippable: true,
    isApplicable: (flags) => flags.budgets,
  },
  {
    id: "privacy",
    index: 5,
    title: "Privacy preferences",
    shortTitle: "Privacy",
    description: "Decide who can see your balances, and when.",
    skippable: true,
    isApplicable: (flags) => flags.privacyMode,
  },
  {
    id: "quick-add",
    index: 6,
    title: "Log money in plain language",
    shortTitle: "Quick add",
    description: "Try the fastest way to record a transaction.",
    skippable: true,
    isApplicable: (flags) => flags.quickAdd,
  },
  {
    id: "done",
    index: 7,
    title: "You're set up",
    shortTitle: "Done",
    description: "Your workspace is ready.",
    skippable: false,
    isApplicable: () => true,
  },
];

export function getApplicableSteps(
  flags: OnboardingFeatureFlags = ONBOARDING_FEATURES
): OnboardingStep[] {
  return ONBOARDING_STEPS.filter((step) => step.isApplicable(flags));
}

export function isOnboardingStepId(value: unknown): value is OnboardingStepId {
  return typeof value === "string" && ONBOARDING_STEPS.some((step) => step.id === value);
}

export function getStep(id: OnboardingStepId, steps = getApplicableSteps()): OnboardingStep {
  return steps.find((step) => step.id === id) ?? steps[0];
}

export function getStepOrNull(
  id: string,
  steps = getApplicableSteps()
): OnboardingStep | null {
  return steps.find((step) => step.id === id) ?? null;
}

export function getNextStepId(
  id: OnboardingStepId,
  steps = getApplicableSteps()
): OnboardingStepId | null {
  const index = steps.findIndex((step) => step.id === id);
  if (index < 0 || index === steps.length - 1) return null;
  return steps[index + 1].id;
}

export function getPreviousStepId(
  id: OnboardingStepId,
  steps = getApplicableSteps()
): OnboardingStepId | null {
  const index = steps.findIndex((step) => step.id === id);
  if (index <= 0) return null;
  return steps[index - 1].id;
}

export function getStepProgress(
  id: OnboardingStepId,
  steps = getApplicableSteps()
): { current: number; total: number; percent: number } {
  const index = steps.findIndex((step) => step.id === id);
  const total = steps.length;
  if (index < 0) return { current: 1, total, percent: 0 };
  return {
    current: index + 1,
    total,
    percent: total <= 1 ? 100 : Math.round(((index + 1) / total) * 100),
  };
}

export function isFinalStep(id: OnboardingStepId): boolean {
  return id === "done";
}
