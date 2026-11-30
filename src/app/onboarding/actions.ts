"use server";

/**
 * Onboarding write surface.
 *
 * Every step writes to the same stores the rest of the app reads:
 * `profiles.preferences`, `profiles.currency`, `accounts`, `categories`,
 * `budgets`, plus the SSR preferences cookie. Progress is saved in the same
 * preference patch, so a refresh or device switch resumes correctly.
 */

import { revalidatePath } from "next/cache";
import { apiGet, apiPatch, apiPost, getApiToken } from "@/lib/api/server";
import { setUiPreferencesCookie } from "@/lib/ui-preferences";
import { parseUserAmount, toMinorUnits } from "@/lib/financial";
import { BudgetCycleSettingsSchema } from "@/lib/schemas";
import type { Account, Budget, Category } from "@/types/finance";
import {
  ONBOARDING_VERSION,
  type OnboardingProgress,
} from "@/lib/onboarding/state";
import { isOnboardingStepId, type OnboardingStepId } from "@/lib/onboarding/steps";

export type OnboardingActionResult =
  | { success: true }
  | { success: false; error: string };

const ACCOUNT_TYPES = new Set(["Cash", "Bank Account", "Savings", "Credit Card", "Investment"]);
const NUMBER_FORMATS = new Set(["comma", "indian", "period", "space"]);

function nowIso() {
  return new Date().toISOString();
}

function onboardingPatch(
  nextStep: OnboardingStepId,
  extra: Partial<OnboardingProgress> = {}
): OnboardingProgress {
  return {
    version: ONBOARDING_VERSION,
    startedAt: nowIso(),
    currentStep: nextStep,
    lastStepAt: nowIso(),
    ...extra,
  };
}

function asError(error: unknown): string {
  return error instanceof Error && error.message ? error.message : "Could not save. Please try again.";
}

async function patchPreferences(
  preferences: Record<string, unknown>,
  nextStep: OnboardingStepId
): Promise<void> {
  await apiPatch("/profile/preferences", {
    preferences: {
      ...preferences,
      onboarding: onboardingPatch(nextStep),
    },
  });
}

function revalidateOnboarding() {
  revalidatePath("/onboarding", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/settings");
}

export async function saveCurrencyStep(input: {
  currency: string;
  numberFormatting: string;
  decimalPrecision: string;
  nextStep: string;
}): Promise<OnboardingActionResult> {
  const token = await getApiToken();
  if (!token) return { success: false, error: "Your session expired. Please sign in again." };
  if (!isOnboardingStepId(input.nextStep)) return { success: false, error: "Invalid step." };

  const currency = input.currency?.trim().toUpperCase();
  const numberFormatting = input.numberFormatting;
  const decimalPrecision = String(input.decimalPrecision);

  if (!currency || !/^[A-Z]{3}$/.test(currency)) {
    return { success: false, error: "Choose a valid currency." };
  }
  if (!NUMBER_FORMATS.has(numberFormatting)) {
    return { success: false, error: "Choose a valid number format." };
  }
  if (!["0", "2", "3"].includes(decimalPrecision)) {
    return { success: false, error: "Choose a valid decimal precision." };
  }

  try {
    await setUiPreferencesCookie({ currency, numberFormatting, decimalPrecision });
    await apiPatch("/profile/preferences", {
      preferences: {
        numberFormatting,
        decimalPrecision,
        onboarding: onboardingPatch(input.nextStep),
      },
    });
    await apiPatch("/profile", { currency });
    revalidatePath("/", "layout");
    revalidateOnboarding();
    return { success: true };
  } catch (error) {
    return { success: false, error: asError(error) };
  }
}

export async function saveBudgetCycleStep(input: {
  cycleStartDay: number;
  shiftWeekendToFriday: boolean;
  nextStep: string;
}): Promise<OnboardingActionResult> {
  const token = await getApiToken();
  if (!token) return { success: false, error: "Your session expired. Please sign in again." };
  if (!isOnboardingStepId(input.nextStep)) return { success: false, error: "Invalid step." };

  const parsed = BudgetCycleSettingsSchema.safeParse({
    cycleStartDay: input.cycleStartDay,
    shiftWeekendToFriday: input.shiftWeekendToFriday,
  });
  if (!parsed.success) {
    return { success: false, error: "Pick a start day between 1 and 31." };
  }

  try {
    await setUiPreferencesCookie({ budgetCycle: parsed.data });
    await apiPatch("/profile/preferences", {
      preferences: {
        budgetCycle: parsed.data,
        onboarding: onboardingPatch(input.nextStep),
      },
    });
    revalidateOnboarding();
    return { success: true };
  } catch (error) {
    return { success: false, error: asError(error) };
  }
}

export interface OnboardingAccountDraft {
  name: string;
  type: string;
  balance: string;
}

export async function saveAccountsStep(input: {
  accounts: OnboardingAccountDraft[];
  nextStep: string;
}): Promise<OnboardingActionResult> {
  const token = await getApiToken();
  if (!token) return { success: false, error: "Your session expired. Please sign in again." };
  if (!isOnboardingStepId(input.nextStep)) return { success: false, error: "Invalid step." };
  if (!Array.isArray(input.accounts) || input.accounts.length > 20) {
    return { success: false, error: "Add up to 20 accounts at a time." };
  }

  try {
    const existing = await apiGet<Account[]>("/accounts");
    const existingNames = new Set(existing.map((account) => account.name.trim().toLowerCase()));

    for (const draft of input.accounts) {
      const name = draft.name?.trim();
      if (!name) continue;
      if (name.length > 100) {
        return { success: false, error: "Account names must be 100 characters or fewer." };
      }
      if (existingNames.has(name.toLowerCase())) continue;

      const type = ACCOUNT_TYPES.has(draft.type) ? draft.type : "Cash";
      const balance = parseUserAmount(draft.balance);
      if (!Number.isFinite(balance) || Math.abs(balance) > 20_000_000) {
        return { success: false, error: `Enter a valid balance for ${name}.` };
      }

      await apiPost("/accounts", {
        name,
        type,
        balance: toMinorUnits(balance),
      });
      existingNames.add(name.toLowerCase());
    }

    // An empty step is still a working app: seed the same default the UI creates on first use.
    if (existing.length === 0 && input.accounts.every((draft) => !draft.name?.trim())) {
      await apiPost("/accounts", { name: "Cash", type: "Cash", balance: 0 });
    }

    await patchPreferences({}, input.nextStep);
    revalidateOnboarding();
    revalidatePath("/dashboard/accounts");
    return { success: true };
  } catch (error) {
    return { success: false, error: asError(error) };
  }
}

export interface OnboardingBudgetDraft {
  categoryId: string;
  amount: string;
}

export async function saveCategoriesStep(input: {
  budgets: OnboardingBudgetDraft[];
  newCategory?: { name: string; type: "expense" | "income" } | null;
  nextStep: string;
}): Promise<OnboardingActionResult> {
  const token = await getApiToken();
  if (!token) return { success: false, error: "Your session expired. Please sign in again." };
  if (!isOnboardingStepId(input.nextStep)) return { success: false, error: "Invalid step." };
  if (!Array.isArray(input.budgets) || input.budgets.length > 50) {
    return { success: false, error: "Choose up to 50 budget categories." };
  }

  try {
    const categories = await apiGet<Category[]>("/categories");
    const validIds = new Set(categories.map((category) => category.id));

    const newCategory = input.newCategory;
    if (newCategory?.name?.trim()) {
      const name = newCategory.name.trim();
      if (name.length > 255) {
        return { success: false, error: "Category names must be 255 characters or fewer." };
      }
      const duplicate = categories.some(
        (category) => category.name.trim().toLowerCase() === name.toLowerCase()
      );
      if (!duplicate) {
        await apiPost("/categories", {
          name,
          type: newCategory.type === "income" ? "income" : "expense",
          icon: "Tag",
          color: newCategory.type === "income" ? "#10B981" : "#5B8CFF",
        });
      }
    }

    const existingBudgets = await apiGet<Budget[]>("/budgets");
    const byCategory = new Map(existingBudgets.map((budget) => [budget.categoryId, budget]));

    for (const draft of input.budgets) {
      if (!validIds.has(draft.categoryId)) continue;
      const amount = parseUserAmount(draft.amount);
      if (!Number.isFinite(amount) || amount <= 0) continue;
      if (amount > 20_000_000) {
        return { success: false, error: "A monthly budget cannot exceed 20,000,000." };
      }

      const existing = byCategory.get(draft.categoryId);
      await apiPost("/budgets", {
        ...(existing ? { id: existing.id } : {}),
        categoryId: draft.categoryId,
        amount: toMinorUnits(amount),
        period: "monthly",
      });
    }

    await patchPreferences({}, input.nextStep);
    revalidateOnboarding();
    revalidatePath("/dashboard/budgets");
    revalidatePath("/settings/categories");
    return { success: true };
  } catch (error) {
    return { success: false, error: asError(error) };
  }
}

export async function savePrivacyStep(input: {
  startInPrivacyMode: boolean;
  privacyMask: boolean;
  nextStep: string;
}): Promise<OnboardingActionResult> {
  const token = await getApiToken();
  if (!token) return { success: false, error: "Your session expired. Please sign in again." };
  if (!isOnboardingStepId(input.nextStep)) return { success: false, error: "Invalid step." };

  const privacy = {
    startInPrivacyMode: Boolean(input.startInPrivacyMode),
    privacyMask: Boolean(input.privacyMask),
  };

  try {
    await setUiPreferencesCookie({ privacy });
    await apiPatch("/profile/preferences", {
      preferences: {
        privacy,
        privacyMask: privacy.privacyMask,
        onboarding: onboardingPatch(input.nextStep),
      },
    });
    revalidateOnboarding();
    return { success: true };
  } catch (error) {
    return { success: false, error: asError(error) };
  }
}

export async function saveOnboardingStep(nextStep: string): Promise<OnboardingActionResult> {
  const token = await getApiToken();
  if (!token) return { success: false, error: "Your session expired. Please sign in again." };
  if (!isOnboardingStepId(nextStep)) return { success: false, error: "Invalid step." };

  try {
    await patchPreferences({}, nextStep);
    revalidateOnboarding();
    return { success: true };
  } catch (error) {
    return { success: false, error: asError(error) };
  }
}

export async function completeOnboarding(skipped: boolean): Promise<OnboardingActionResult> {
  const token = await getApiToken();
  if (!token) return { success: false, error: "Your session expired. Please sign in again." };

  try {
    await apiPatch("/profile/preferences", {
      preferences: {
        onboarding: onboardingPatch("done", {
          ...(skipped ? { skippedAt: nowIso() } : { completedAt: nowIso() }),
        }),
      },
    });
    revalidateOnboarding();
    revalidatePath("/dashboard", "layout");
    return { success: true };
  } catch (error) {
    return { success: false, error: asError(error) };
  }
}
