import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { portfolios, portfolioHoldings } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getAllStockPrices } from "@/lib/services/sharehub-service";
import { ensureDefaultPortfolio } from "../actions";
import { InvestmentNavHeader } from "@/components/investments/investment-nav-header";
import { PortfoliosClient } from "./portfolios-client";

export default async function PortfoliosPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // Fetch portfolios, holdings, and stock prices concurrently
  const [initialPortfolios, userHoldings, stocks] = await Promise.all([
    db.query.portfolios.findMany({
      where: eq(portfolios.userId, user.id),
      orderBy: (p, { desc }) => [desc(p.isDefault), desc(p.createdAt)],
    }),
    db.query.portfolioHoldings.findMany({
      where: eq(portfolioHoldings.userId, user.id),
    }),
    getAllStockPrices(),
  ]);

  let userPortfolios = initialPortfolios;

  // Lazy initialize default portfolio only if user has none
  if (userPortfolios.length === 0) {
    const defaultPortfolio = await ensureDefaultPortfolio(user.id);
    userPortfolios = [defaultPortfolio];
  }

  return (
    <div className="space-y-6">
      <InvestmentNavHeader stocks={stocks} />
      <PortfoliosClient
        portfolios={userPortfolios}
        holdings={userHoldings}
        stocks={stocks}
      />
    </div>
  );
}

