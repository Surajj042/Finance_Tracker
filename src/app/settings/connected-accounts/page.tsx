import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { accounts } from "@/db/schema";
import { eq } from "drizzle-orm";
import { ConnectedAccountsClient } from "@/app/profile/connected-accounts/ConnectedAccountsClient";

export default async function SettingsConnectedAccountsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [identities, userAccounts] = await Promise.all([
    Promise.resolve(user.identities || []),
    db.select().from(accounts).where(eq(accounts.userId, user.id)),
  ]);

  return (
    <ConnectedAccountsClient
      user={user}
      identities={identities}
      userAccounts={userAccounts.filter((a) => !a.isArchived)}
    />
  );
}

