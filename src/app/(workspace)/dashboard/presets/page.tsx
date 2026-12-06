import { redirect } from "next/navigation";
import { getCurrentUser } from "@/utils/supabase/server";

export default async function ManagePresetsPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  redirect("/dashboard/transactions?tab=presets");
}
