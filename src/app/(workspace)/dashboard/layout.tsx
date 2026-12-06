import React from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/utils/supabase/server";
import { getDashboardData } from "@/lib/api/server";
import { isOnboardingRequired } from "@/lib/onboarding/state";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (user) {
    const data = await getDashboardData();
    if (
      isOnboardingRequired({
        profile: data.profile,
        accounts: data.accounts,
        transactions: data.transactions,
      })
    ) {
      redirect("/onboarding/welcome");
    }
  }

  return <>{children}</>;
}
