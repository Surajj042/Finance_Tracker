import React from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/utils/supabase/server";
import { getAiSettingsOverview } from "@/app/(workspace)/dashboard/actions/ai-actions";
import { AiSettingsForm } from "@/components/settings/AiSettingsForm";

export default async function SettingsAiPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const overview = await getAiSettingsOverview();
  return <AiSettingsForm initialData={overview} />;
}
