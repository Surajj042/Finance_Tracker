import { apiGet } from "@/lib/api/server";
import { getCurrentUser } from "@/utils/supabase/server";
import { normalizeBudgetCycleConfig } from "@/lib/budget-cycle";
import { readOnboardingProgress } from "@/lib/onboarding/state";
import type { Account, Budget, Category, Profile } from "@/types/finance";

export interface OnboardingProfileView {
  currency: string;
  numberFormatting: string;
  decimalPrecision: string;
  budgetCycle: { cycleStartDay: number; shiftWeekendToFriday: boolean };
  privacy: {
    privacyMask: boolean;
    startInPrivacyMode: boolean;
    peekOnHold: boolean;
    blurCharts: boolean;
  };
  reducedMotion: boolean;
}

export interface OnboardingInitialState {
  user: { id: string; email: string; name: string };
  profile: OnboardingProfileView;
  accounts: Account[];
  categories: Category[];
  budgets: Budget[];
  progress: ReturnType<typeof readOnboardingProgress>;
}

export async function loadOnboardingInitialState(): Promise<OnboardingInitialState | null> {
  const user = await getCurrentUser();
  if (!user) return null;

  const [profile, accounts, categories, budgets] = await Promise.all([
    apiGet<Profile | null>("/profile").catch(() => null),
    apiGet<Account[]>("/accounts").catch(() => []),
    apiGet<Category[]>("/categories").catch(() => []),
    apiGet<Budget[]>("/budgets").catch(() => []),
  ]);

  const prefs = (profile?.preferences as Record<string, unknown> | undefined) ?? {};
  const cycle = normalizeBudgetCycleConfig(
    (prefs.budgetCycle as { cycleStartDay?: number; shiftWeekendToFriday?: boolean } | undefined) ?? null
  );
  const privacy = (prefs.privacy as Record<string, unknown> | undefined) ?? {};
  const format = String(prefs.numberFormatting ?? "comma");
  const precision = String(prefs.decimalPrecision ?? "2");

  return {
    user: {
      id: user.id,
      email: user.email ?? "",
      name:
        profile?.fullName ||
        (typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "") ||
        (user.email ? user.email.split("@")[0] : "there"),
    },
    profile: {
      currency: (profile?.currency || "NPR").toUpperCase(),
      numberFormatting: ["comma", "indian", "period", "space"].includes(format) ? format : "comma",
      decimalPrecision: ["0", "2", "3"].includes(precision) ? precision : "2",
      budgetCycle: cycle,
      privacy: {
        privacyMask: Boolean(privacy.privacyMask ?? prefs.privacyMask ?? false),
        startInPrivacyMode: Boolean(privacy.startInPrivacyMode ?? false),
        peekOnHold: privacy.peekOnHold !== false,
        blurCharts: Boolean(privacy.blurCharts ?? false),
      },
      reducedMotion: Boolean(prefs.reducedMotion ?? false),
    },
    accounts,
    categories,
    budgets,
    progress: readOnboardingProgress(prefs),
  };
}
