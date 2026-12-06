import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { apiGet } from "@/lib/api/server";
import type { NepseHomePageData } from "@/types/nepse";
import { InvestmentNavHeader } from "@/components/investments/investment-nav-header";
import { PortfoliosClient } from "./portfolios-client";

interface PortfolioItem {
  id: string;
  name: string;
  description: string | null;
  isDefault: boolean;
}

interface HoldingItem {
  id: string;
  portfolioId: string;
  symbol: string;
  companyName: string;
  sector: string | null;
  quantity: number;
  avgBuyPrice: number;
  totalInvested: number;
  broker: string | null;
  notes: string | null;
}

interface PortfoliosPayload {
  portfolios: PortfolioItem[];
  holdings: HoldingItem[];
}

export default async function PortfoliosPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // Portfolios + holdings (with lazy default creation) come from the backend;
  // live LTPs come from the cached market endpoint.
  const [payload, stocks] = await Promise.all([
    apiGet<PortfoliosPayload>("/investments/portfolios"),
    apiGet<NepseHomePageData>("/investments/market"),
  ]);

  const userPortfolios = payload.portfolios;
  const userHoldings = payload.holdings;
  const allStocks = stocks.allStocks;

  return (
    <div className="space-y-6">
      <InvestmentNavHeader stocks={allStocks} />
      <PortfoliosClient
        portfolios={userPortfolios}
        holdings={userHoldings}
        stocks={allStocks}
      />
    </div>
  );
}
