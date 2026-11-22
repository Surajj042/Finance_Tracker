"use server";

import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { db } from "@/db";
import { 
  profiles, dashboardLayouts, accounts, categories, transactions, budgets, 
  savingsGoals, recurringTransactions, portfolios, portfolioHoldings, 
  portfolioTransactions, portfolioSnapshots, watchlists, watchlistItems, plaidItems
} from "@/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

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

  // Update in auth if needed, but primarily our profile table.
  // Never save base64 data URLs in auth.users user_metadata because GoTrue serializes
  // user_metadata into JWTs and crashes with 500 Internal Server Error when metadata exceeds payload limits.
  if (fullName || avatarUrl !== null) {
    const isBase64 = avatarUrl?.startsWith("data:");
    await supabase.auth.updateUser({
      data: { 
        ...(fullName ? { full_name: fullName } : {}),
        avatar_url: (!isBase64 && avatarUrl) ? avatarUrl : null,
      }
    });
  }

  await db.update(profiles)
    .set({
      fullName,
      phone,
      country,
      bio,
      ...(avatarUrl !== null ? { avatarUrl } : {}),
      updatedAt: new Date(),
    })
    .where(eq(profiles.id, user.id));

  revalidatePath('/profile/personal-information');
  revalidatePath('/profile');
  revalidatePath('/dashboard');
  revalidatePath('/', 'layout');
  return { success: true };
}

import { setUiPreferencesCookie } from '@/lib/ui-preferences';

// Update Theme and Appearance
export async function updateAppearance(
  themePreference: string, 
  accentColor: string, 
  compactDensity: boolean, 
  reducedMotion: boolean,
  navPlacement: 'side' | 'top' = 'side'
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  await setUiPreferencesCookie({
    nav: navPlacement,
    accent: accentColor,
    compact: compactDensity,
    reducedMotion: reducedMotion,
  });

  const currentProfile = await db.query.profiles.findFirst({
    where: eq(profiles.id, user.id)
  });

  const preferences = (currentProfile?.preferences as Record<string, any>) || {};

  await db.update(profiles)
    .set({
      themePreference,
      preferences: {
        ...preferences,
        accentColor,
        compactDensity,
        reducedMotion,
        navPlacement,
      },
      updatedAt: new Date(),
    })
    .where(eq(profiles.id, user.id));

  revalidatePath('/', 'layout');
  return { success: true };
}

// Instant Navigation Placement update
export async function setNavPlacementAction(placement: 'side' | 'top') {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  await setUiPreferencesCookie({ nav: placement });

  if (user) {
    const currentProfile = await db.query.profiles.findFirst({
      where: eq(profiles.id, user.id)
    });
    const preferences = (currentProfile?.preferences as Record<string, any>) || {};
    await db.update(profiles)
      .set({
        preferences: {
          ...preferences,
          navPlacement: placement,
        },
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, user.id));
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
  budgetWarningThreshold: number
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  await setUiPreferencesCookie({
    currency,
    numberFormatting,
    decimalPrecision,
    budgetWarningThreshold,
    defaultReportingPeriod,
  });

  const currentProfile = await db.query.profiles.findFirst({
    where: eq(profiles.id, user.id)
  });

  const preferences = (currentProfile?.preferences as Record<string, any>) || {};

  await db.update(profiles)
    .set({
      currency,
      preferences: {
        ...preferences,
        numberFormatting,
        decimalPrecision,
        fiscalYearStart,
        defaultReportingPeriod,
        budgetWarningThreshold,
      },
      updatedAt: new Date(),
    })
    .where(eq(profiles.id, user.id));

  revalidatePath('/', 'layout');
  revalidatePath('/settings/financial-preferences');
  revalidatePath('/profile/financial-preferences');
  revalidatePath('/settings');
  revalidatePath('/profile');
  return { success: true };
}

// Update generic preferences (useful for other settings pages)
export async function updatePreferences(newPreferences: Record<string, any>) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const currentProfile = await db.query.profiles.findFirst({
    where: eq(profiles.id, user.id)
  });

  const preferences = (currentProfile?.preferences as Record<string, any>) || {};

  await db.update(profiles)
    .set({
      preferences: {
        ...preferences,
        ...newPreferences
      },
      updatedAt: new Date(),
    })
    .where(eq(profiles.id, user.id));

  revalidatePath('/settings');
  revalidatePath('/profile');
  revalidatePath('/settings/dashboard-preferences');
  revalidatePath('/profile/dashboard-preferences');
  revalidatePath('/settings/notifications');
  revalidatePath('/profile/notifications');
  revalidatePath('/dashboard');
  return { success: true };
}

// Reset Dashboard Layout
export async function resetDashboardLayout() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  await db.delete(dashboardLayouts).where(eq(dashboardLayouts.userId, user.id));
  
  revalidatePath('/dashboard');
  revalidatePath('/settings/dashboard-preferences');
  revalidatePath('/profile/dashboard-preferences');
  return { success: true };
}

// Update Password
export async function updatePassword(password: string) {
  const supabase = await createClient();
  
  const { error } = await supabase.auth.updateUser({
    password
  });

  if (error) {
    throw new Error(error.message);
  }

  return { success: true };
}

// Sign out other sessions using Supabase Auth scope
export async function signOutOtherSessions() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: 'others' });
  if (error) {
    throw new Error(error.message);
  }
  return { success: true, message: "Successfully signed out of all other sessions." };
}

// Delete Account
export async function deleteAccount() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  // Delete the auth user first. Without this the user can sign in again and
  // the profile trigger recreates an empty account, so data erasure is incomplete.
  const admin = createAdminClient();
  const { error: authDeleteError } = await admin.auth.admin.deleteUser(user.id);
  if (authDeleteError) {
    throw new Error(`Failed to delete account: ${authDeleteError.message}`);
  }

  // Explicitly delete user records to guarantee complete data erasure across all tables
  await db.transaction(async (tx) => {
    await tx.delete(portfolioTransactions).where(eq(portfolioTransactions.userId, user.id));
    await tx.delete(portfolioHoldings).where(eq(portfolioHoldings.userId, user.id));
    await tx.delete(portfolioSnapshots).where(eq(portfolioSnapshots.userId, user.id));
    await tx.delete(portfolios).where(eq(portfolios.userId, user.id));
    await tx.delete(watchlistItems).where(eq(watchlistItems.userId, user.id));
    await tx.delete(watchlists).where(eq(watchlists.userId, user.id));
    await tx.delete(transactions).where(eq(transactions.userId, user.id));
    await tx.delete(budgets).where(eq(budgets.userId, user.id));
    await tx.delete(savingsGoals).where(eq(savingsGoals.userId, user.id));
    await tx.delete(recurringTransactions).where(eq(recurringTransactions.userId, user.id));
    await tx.delete(categories).where(eq(categories.userId, user.id));
    await tx.delete(accounts).where(eq(accounts.userId, user.id));
    await tx.delete(plaidItems).where(eq(plaidItems.userId, user.id));
    await tx.delete(dashboardLayouts).where(eq(dashboardLayouts.userId, user.id));
    await tx.delete(profiles).where(eq(profiles.id, user.id));
  });

  // Sign out user session
  await supabase.auth.signOut();
  
  redirect('/login');
}
