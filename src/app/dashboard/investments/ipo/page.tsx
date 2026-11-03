import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { getPublicOfferings, getAllStockPrices } from "@/lib/services/sharehub-service";
import { InvestmentNavHeader } from "@/components/investments/investment-nav-header";
import { IpoClient } from "./ipo-client";

export default async function IpoTrackerPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [offerings, stocks] = await Promise.all([
    getPublicOfferings(),
    getAllStockPrices(),
  ]);

  return (
    <div className="space-y-6">
      <InvestmentNavHeader stocks={stocks} />
      <IpoClient offerings={offerings} />
    </div>
  );
}

