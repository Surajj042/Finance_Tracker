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
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 shrink-0 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-1">
            Notification Preferences
          </h1>
          <p className="text-muted-foreground text-sm">
            Configure email digests, spending limit alerts, and threshold warnings.
          </p>
        </div>
      </div>

      <NotificationsForm initialData={initialData} />
    </div>
  );
}
