import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { InvestmentsShell } from "@/components/investments/investments-shell";

export default async function InvestmentsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return <InvestmentsShell user={user}>{children}</InvestmentsShell>;
}

