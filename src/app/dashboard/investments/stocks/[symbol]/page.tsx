import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect, notFound } from "next/navigation";
import { db } from "@/db";
import { portfolios, watchlists, watchlistItems } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { 
  getStockBySymbol, 
  getStockFundamentals, 
  getStockDividends, 
  getStockAnnouncements, 
  getStockChartData 
} from "@/lib/services/sharehub-service";
import { StockDetailClient } from "./stock-detail-client";

interface StockDetailPageProps {
  params: Promise<{ symbol: string }>;
}

export default async function StockDetailPage({ params }: StockDetailPageProps) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const resolvedParams = await params;
  const symbol = resolvedParams.symbol?.toUpperCase();
  if (!symbol) notFound();

  const [stock, fundamentals, dividends, announcements, chartData, userPortfolios, userWatchlists, userBookmarks] = await Promise.all([
    getStockBySymbol(symbol),
    getStockFundamentals(symbol),
    getStockDividends(symbol),
    getStockAnnouncements(symbol),
    getStockChartData(symbol, "1M"),
    db.query.portfolios.findMany({
      where: eq(portfolios.userId, user.id),
      columns: { id: true, name: true },
    }),
    db.query.watchlists.findMany({
      where: eq(watchlists.userId, user.id),
      columns: { id: true, name: true },
    }),
    db.query.watchlistItems.findFirst({
      where: and(eq(watchlistItems.userId, user.id), eq(watchlistItems.symbol, symbol)),
    }),
  ]);

  if (!stock) notFound();

  return (
    <StockDetailClient
      stock={stock}
      fundamentals={fundamentals}
      dividends={dividends}
      announcements={announcements}
      initialChartData={chartData}
      userPortfolios={userPortfolios}
      userWatchlists={userWatchlists}
      isBookmarked={Boolean(userBookmarks)}
    />
  );
}

