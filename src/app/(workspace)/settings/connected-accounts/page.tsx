import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { getDashboardData } from "@/lib/api/server";
import { ConnectedAccountsClient } from "@/components/settings/ConnectedAccountsClient";

export default async function SettingsConnectedAccountsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const data = await getDashboardData();
  const rawProviders: string[] = Array.isArray(user.app_metadata?.providers)
    ? user.app_metadata.providers
    : user.app_metadata?.provider
      ? [String(user.app_metadata.provider)]
      : ["email"];

  const identities =
    user.identities && user.identities.length > 0
      ? user.identities
      : rawProviders.map((provider) => ({ provider }));

  return (
    <ConnectedAccountsClient
      user={user}
      identities={identities}
      userAccounts={data.accounts.filter((a) => !a.isArchived)}
    />
  );
}
