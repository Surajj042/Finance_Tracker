import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { apiGet } from "@/lib/api/server";
import type { NepseHomePageData, PublicOffering } from "@/types/nepse";
import { InvestmentNavHeader } from "@/components/investments/investment-nav-header";
import { IpoClient } from "./ipo-client";

export default async function IpoTrackerPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [offerings, stocks] = await Promise.all([
    apiGet<PublicOffering[]>("/investments/ipo"),
    apiGet<NepseHomePageData>("/investments/market"),
  ]);

  return (
    <div className="space-y-6">
      <InvestmentNavHeader stocks={stocks.allStocks} />
      <IpoClient offerings={offerings} />
    </div>
  );
}
