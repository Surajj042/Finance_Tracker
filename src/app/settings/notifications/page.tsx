import React from "react";
import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { eq } from "drizzle-orm";
import { NotificationsForm } from "@/app/profile/notifications/NotificationsForm";

export default async function SettingsNotificationsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const dbProfile = await db.query.profiles.findFirst({
    where: eq(profiles.id, user.id)
  });

  const preferences = (dbProfile?.preferences as Record<string, any>) || {};
  const notificationPrefs = preferences.notifications || {};

  const defaultToggles = {
    budgetLimits: { email: true, push: true },
    largeSpending: { email: false, push: true },
    upcomingBills: { email: true, push: true },
    savingsGoals: { email: false, push: true },
    newSignins: { email: true, push: true },
    monthlySummaries: { email: true, push: false },
    productAnnouncements: { email: false, push: false },
  };

  const initialData = {
    toggles: notificationPrefs.toggles || defaultToggles,
    timeZone: notificationPrefs.timeZone || "local",
    quietHours: notificationPrefs.quietHours || "night",
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Notification Preferences</h2>
        <p className="text-muted-foreground text-sm">Configure email digests, spending limit notifications, and alerts.</p>
      </div>

      <NotificationsForm initialData={initialData} />
    </div>
  );
}

