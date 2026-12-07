"use server";

/** Profile & settings actions. DB writes go through FastAPI /profile;
 * GoTrue metadata/session operations stay on Supabase Auth (unchanged UX). */

import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { apiDelete, apiPatch, getApiToken } from '@/lib/api/server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { setUiPreferencesCookie } from '@/lib/ui-preferences';
import { BudgetCycleSettingsSchema, PartialPrivacySettingsSchema } from '@/lib/schemas';

// Update Personal Information
export async function updatePersonalInfo(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const fullName = formData.get("fullName") as string;
  const phone = formData.get("phone") as string;
  const country = formData.get("country") as string;
  const bio = formData.get("bio") as string;
  const avatarUrl = formData.get("avatarUrl") as string | null;

  // Never save base64 data URLs in auth.users user_metadata (GoTrue JWT bloat, HTTP 500).
  if (fullName || avatarUrl !== null) {
    const isBase64 = avatarUrl?.startsWith("data:");
    await supabase.auth.updateUser({
      data: {
        ...(fullName ? { full_name: fullName } : {}),
        avatar_url: (!isBase64 && avatarUrl) ? avatarUrl : null,
      }
    });
  }

  await apiPatch('/profile', {
    fullName,
    phone,
    country,
    bio,
    avatarUrl: avatarUrl !== null ? avatarUrl : undefined,
  });

  revalidatePath('/profile/personal-information');
  revalidatePath('/profile');
  revalidatePath('/dashboard');
  revalidatePath('/', 'layout');
  return { success: true };
}

// Update Theme and Appearance
export async function updateAppearance(
  themePreference: string,
  accentColor: string,
  compactDensity: boolean,
  reducedMotion: boolean,
  navPlacement: 'side' | 'top' = 'side'
) {
  const token = await getApiToken();
  if (!token) throw new Error("Unauthorized");

  await setUiPreferencesCookie({
    nav: navPlacement,
    accent: accentColor,
    compact: compactDensity,
    reducedMotion: reducedMotion,
  });

  await apiPatch('/profile/preferences', {
    preferences: {
      accentColor,
      compactDensity,
      reducedMotion,
      navPlacement,
      themePreference,
    },
  });

  revalidatePath('/', 'layout');
  return { success: true };
}

// Instant Navigation Placement update
export async function setNavPlacementAction(placement: 'side' | 'top') {
  const token = await getApiToken();

  await setUiPreferencesCookie({ nav: placement });

  if (token) {
    await apiPatch('/profile/preferences', {
      preferences: { navPlacement: placement },
    });
  }

  revalidatePath('/', 'layout');
  return { success: true };
}

// Update Financial Preferences
export async function updateFinancialPreferences(
  currency: string,
  numberFormatting: string,
  decimalPrecision: string,
  fiscalYearStart: string,
  defaultReportingPeriod: string,
  budgetWarningThreshold: number,
  budgetCycle?: { cycleStartDay: number; shiftWeekendToFriday: boolean }
) {
  const token = await getApiToken();
  if (!token) throw new Error("Unauthorized");

  const parsedBudgetCycle = budgetCycle
    ? BudgetCycleSettingsSchema.parse(budgetCycle)
    : undefined;

  await setUiPreferencesCookie({
    currency,
    numberFormatting,
    decimalPrecision,
    budgetWarningThreshold,
    defaultReportingPeriod,
    ...(parsedBudgetCycle ? { budgetCycle: parsedBudgetCycle } : {}),
  });

  await apiPatch('/profile/preferences', {
    preferences: {
      currency,
      numberFormatting,
      decimalPrecision,
      fiscalYearStart,
      defaultReportingPeriod,
      budgetWarningThreshold,
      ...(parsedBudgetCycle ? { budgetCycle: parsedBudgetCycle } : {}),
    },
  });
  await apiPatch('/profile', { currency });

  revalidatePath('/', 'layout');
  revalidatePath('/dashboard');
  revalidatePath('/dashboard/budgets');
  revalidatePath('/dashboard/reports');
  revalidatePath('/settings/financial-preferences');
  revalidatePath('/profile/financial-preferences');
  revalidatePath('/settings');
  revalidatePath('/profile');
  return { success: true };
}

// Update generic preferences (useful for other settings pages)
export async function updatePreferences(newPreferences: Record<string, any>) {
  const token = await getApiToken();
  if (!token) throw new Error("Unauthorized");

  const payload = { ...newPreferences };
  if (payload.privacy) {
    payload.privacy = PartialPrivacySettingsSchema.parse(payload.privacy);
  }
  if (payload.budgetCycle) {
    payload.budgetCycle = BudgetCycleSettingsSchema.parse(payload.budgetCycle);
  }

  if (payload.notifications || payload.privacy || payload.budgetCycle || payload.defaultLandingPage) {
    await setUiPreferencesCookie({
      ...(payload.notifications ? { notifications: payload.notifications } : {}),
      ...(payload.privacy ? { privacy: payload.privacy } : {}),
      ...(payload.budgetCycle ? { budgetCycle: payload.budgetCycle } : {}),
      ...(typeof payload.defaultLandingPage === 'string'
        ? { defaultLandingPage: payload.defaultLandingPage }
        : {}),
    });
  }

  const timezone = typeof payload.timezone === 'string' ? payload.timezone : undefined;
  delete payload.timezone;

  if (timezone !== undefined) {
    await apiPatch('/profile', { timezone });
  }
  if (Object.keys(payload).length > 0) {
    await apiPatch('/profile/preferences', { preferences: payload });
  }

  revalidatePath('/');
  revalidatePath('/settings');
  revalidatePath('/profile');
  revalidatePath('/settings/dashboard-preferences');
  revalidatePath('/profile/dashboard-preferences');
  revalidatePath('/settings/notifications');
  revalidatePath('/profile/notifications');
  revalidatePath('/settings/privacy-security');
  revalidatePath('/profile/privacy-security');
  revalidatePath('/dashboard');
  revalidatePath('/dashboard/budgets');
  revalidatePath('/dashboard/reports');
  return { success: true };
}

// Lightweight persistence for instant privacy mode toggles (avoids revalidating /dashboard RSC).
export async function persistPrivacyPreferences(privacyPatch: Record<string, unknown>) {
  const parsed = PartialPrivacySettingsSchema.parse(privacyPatch);
  await setUiPreferencesCookie({ privacy: parsed });

  const token = await getApiToken();
  if (token) {
    await apiPatch('/profile/preferences', { preferences: { privacy: parsed } });
  }

  revalidatePath('/settings/privacy-security');
  revalidatePath('/profile/privacy-security');
  return { success: true };
}

// Reset Dashboard Layout
export async function resetDashboardLayout() {
  const token = await getApiToken();
  if (!token) throw new Error("Unauthorized");

  await apiDelete('/dashboard/layout');

  revalidatePath('/dashboard');
  revalidatePath('/settings/dashboard-preferences');
  revalidatePath('/profile/dashboard-preferences');
  return { success: true };
}

// Update Password (Supabase Auth — unchanged)
export async function updatePassword(password: string) {
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    throw new Error(error.message);
  }
  return { success: true };
}

// Sign out other sessions using Supabase Auth scope (unchanged)
export async function signOutOtherSessions() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: 'others' });
  if (error) {
    throw new Error(error.message);
  }
  return { success: true, message: "Successfully signed out of all other sessions." };
}

// Delete Account: FastAPI erases DB rows; GoTrue admin deletion + sign-out stay here
export async function deleteAccount() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  // Erase all application data (one backend transaction).
  await apiDelete('/profile/data');

  // Delete the auth user first. Without this the user can sign in again and
  // the profile trigger recreates an empty account, so data erasure is incomplete.
  const admin = createAdminClient();
  const { error: authDeleteError } = await admin.auth.admin.deleteUser(user.id);
  if (authDeleteError) {
    throw new Error(`Failed to delete account: ${authDeleteError.message}`);
  }

  // Sign out user session
  await supabase.auth.signOut();

  redirect('/login');
}
