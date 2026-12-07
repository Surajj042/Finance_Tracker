import { redirect } from "next/navigation";
import { apiGet, getDashboardData, getDashboardDevice } from "@/lib/api/server";
import { parseAndMigrateLayout } from "@/lib/dashboard/layout-schema";
import type { IouOverviewData } from "@/lib/ious";
import type { Budget, RecurringTransaction } from "@/types/finance";
import type { NepseHomePageData } from "@/types/nepse";
import { getCurrentUser } from "@/utils/supabase/server";
import { type AiAnomaly, getAnomalies } from "./actions/ai-actions";
import DashboardClient from "./dashboard-client";

export default async function DashboardPage(props: {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const searchParams = props.searchParams ? await props.searchParams : undefined;
  const initialEditMode =
    searchParams?.edit === "true" ||
    searchParams?.editor === "true" ||
    searchParams?.customize === "true";

  const initialBreakpoint = await getDashboardDevice();

  const loadErrors: string[] = [];
  const track = <T,>(label: string, p: Promise<T>, fallback: T): Promise<T> =>
    p.catch(() => {
      loadErrors.push(label);
      return fallback;
    });

  const [data, anomalies, nepseMarket, budgets, recurring, iouOverview] =
    await Promise.all([
      getDashboardData(),
      track("anomalies", getAnomalies(), { anomalies: [] as AiAnomaly[] }),
      track<NepseHomePageData | null>("market data", apiGet<NepseHomePageData>("/investments/market"), null),
      track("budgets", apiGet<Budget[]>("/budgets"), [] as Budget[]),
      track("recurring bills", apiGet<RecurringTransaction[]>("/recurring"), [] as RecurringTransaction[]),
      track("IOUs", apiGet<IouOverviewData>("/ious"), { people: [], ious: [] }),
    ]);

  const initialLayouts = {
    desktop: parseAndMigrateLayout(data.layout, "desktop").layout,
    tablet: parseAndMigrateLayout(data.layoutTablet, "tablet").layout,
    mobile: parseAndMigrateLayout(data.layoutMobile, "mobile").layout,
  };

  return (
    <DashboardClient
      accounts={data.accounts}
      categories={data.categories}
      transactions={data.transactions}
      goals={data.goals}
      user={user}
      profile={data.profile}
      initialLayouts={initialLayouts}
      initialBreakpoint={initialBreakpoint}
      nepseMarket={nepseMarket}
      holdings={data.holdings}
      aggregates={data.aggregates}
      budgets={budgets}
      recurring={recurring}
      ious={iouOverview.ious || []}
      anomalies={anomalies.anomalies}
      dismissedSuggestions={
        ((data.profile?.preferences as Record<string, unknown> | undefined)
          ?.dismissedPresetSuggestions as string[] | undefined) ?? []
      }
      initialEditMode={initialEditMode}
      partialLoadErrors={loadErrors}
    />
  );
}
