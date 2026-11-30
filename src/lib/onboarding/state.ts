/**
 * Onboarding persistence + route-guard rules.
 *
 * Progress lives in `profiles.preferences.onboarding` (the same JSONB store the
 * rest of the product uses). The version lets a future flow change without
 * trapping users on stale step names.
 */

import {
  getApplicableSteps,
  getStepOrNull,
  type OnboardingStepId,
  type OnboardingFeatureFlags,
} from "./steps";

export const ONBOARDING_VERSION = 1;

/**
 * Accounts created before this cutover are existing users and are never forced
 * through the first-run flow. Bump this when the flow should apply to a later
 * cohort; never lower it.
 */
export const ONBOARDING_CUTOVER = Date.parse("2026-11-30T00:00:00.000Z");

export interface OnboardingProgress {
  version: number;
  currentStep?: OnboardingStepId;
  startedAt?: string;
  lastStepAt?: string;
  completedAt?: string;
  skippedAt?: string;
}

export interface OnboardingGuardProfile {
  createdAt?: string | null;
  preferences?: Record<string, unknown> | null;
}

export interface OnboardingGuardInput {
  profile: OnboardingGuardProfile | null | undefined;
  accounts: readonly unknown[];
  transactions: readonly unknown[];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

export function readOnboardingProgress(
  preferences: Record<string, unknown> | null | undefined
): OnboardingProgress | null {
  const raw = asRecord(preferences)?.onboarding;
  const record = asRecord(raw);
  if (!record) return null;

  const version = Number(record.version);
  return {
    version: Number.isFinite(version) && version > 0 ? version : ONBOARDING_VERSION,
    currentStep:
      typeof record.currentStep === "string" && getStepOrNull(record.currentStep)
        ? (record.currentStep as OnboardingStepId)
        : undefined,
    startedAt: typeof record.startedAt === "string" ? record.startedAt : undefined,
    lastStepAt: typeof record.lastStepAt === "string" ? record.lastStepAt : undefined,
    completedAt: typeof record.completedAt === "string" ? record.completedAt : undefined,
    skippedAt: typeof record.skippedAt === "string" ? record.skippedAt : undefined,
  };
}

export function hasFinishedOnboarding(
  preferences: Record<string, unknown> | null | undefined
): boolean {
  const progress = readOnboardingProgress(preferences);
  return Boolean(progress?.completedAt || progress?.skippedAt);
}

/**
 * True only for a brand-new account: created after the cutover, no ledger data
 * yet, and no completion/skip marker. Grandfathers every existing user.
 */
export function isOnboardingRequired({ profile, accounts, transactions }: OnboardingGuardInput): boolean {
  if (!profile) return false;
  if (hasFinishedOnboarding(profile.preferences)) return false;
  if (accounts.length > 0 || transactions.length > 0) return false;

  const created = profile.createdAt ? Date.parse(profile.createdAt) : NaN;
  if (!Number.isFinite(created)) return false;
  return created >= ONBOARDING_CUTOVER;
}

/** Resume at the saved step when it is still a valid step in this flow. */
export function resolveResumeStep(
  savedStep: OnboardingStepId | undefined,
  flags?: OnboardingFeatureFlags
): OnboardingStepId {
  const steps = getApplicableSteps(flags);
  if (savedStep && steps.some((step) => step.id === savedStep)) return savedStep;
  return steps[0].id;
}

/** Keep deep links honest: unknown or inapplicable steps fall back to the resume step. */
export function normalizeRequestedStep(
  requested: string,
  savedStep: OnboardingStepId | undefined,
  flags?: OnboardingFeatureFlags
): OnboardingStepId {
  const steps = getApplicableSteps(flags);
  if (steps.some((step) => step.id === requested)) {
    return requested as OnboardingStepId;
  }
  return resolveResumeStep(savedStep, flags);
}
