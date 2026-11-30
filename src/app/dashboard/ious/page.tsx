import { redirect } from "next/navigation";
import { getCurrentUser } from "@/utils/supabase/server";
import { apiGet, getDashboardData } from "@/lib/api/server";
import type { IouOverviewData } from "@/lib/ious";
import { IousClient } from "./ious-client";

export default async function IousPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const [dashboard, overview] = await Promise.all([
    getDashboardData(),
    apiGet<IouOverviewData>("/ious").catch(() => ({ people: [], ious: [] })),
  ]);

  return (
    <IousClient
      initialPeople={overview.people || []}
      initialIous={overview.ious || []}
      accounts={dashboard.accounts || []}
      categories={dashboard.categories || []}
    />
  );
}
