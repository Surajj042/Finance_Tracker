import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { getDashboardData } from "@/lib/api/server";
import { NotificationsForm } from "@/components/settings/NotificationsForm";
import { DEFAULT_NOTIFICATION_TOGGLES } from "@/components/providers/preferences-provider";

export default async function SettingsNotificationsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const data = await getDashboardData();
  const preferences = (data.profile?.preferences as Record<string, any>) || {};
  const notificationPrefs = preferences.notifications || {};

  return (
    <NotificationsForm
      initialData={{
        toggles: notificationPrefs.toggles || DEFAULT_NOTIFICATION_TOGGLES,
        timeZone: notificationPrefs.timeZone || "local",
        quietHours: notificationPrefs.quietHours || "night",
      }}
    />
  );
}
