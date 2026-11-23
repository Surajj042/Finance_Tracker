import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { apiGet } from '@/lib/api/server';
import type { Account } from '@/types/finance';
import { ConnectedAccountsClient } from "@/app/profile/connected-accounts/ConnectedAccountsClient";

export default async function SettingsConnectedAccountsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [identities, userAccounts] = await Promise.all([
    Promise.resolve(user.identities || []),
    apiGet<Account[]>('/accounts'),
  ]);

  return (
    <ConnectedAccountsClient
      user={user}
      identities={identities}
      userAccounts={userAccounts.filter((a) => !a.isArchived)}
    />
  );
}

