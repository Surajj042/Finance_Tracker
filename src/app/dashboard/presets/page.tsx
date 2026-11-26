import { redirect } from "next/navigation";
import { getCurrentUser } from "@/utils/supabase/server";
import { getDashboardData } from "@/lib/api/server";
import { ManagePresetsClient } from "@/components/presets/manage-presets-client";

export default async function ManagePresetsPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const data = await getDashboardData();
  return (
    <ManagePresetsClient
      initialPresets={data.presets || []}
      accounts={data.accounts}
      categories={data.categories}
    />
  );
}
