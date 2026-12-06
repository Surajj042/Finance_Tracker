import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect, notFound } from "next/navigation";
import { apiGet } from "@/lib/api/server";
import type { StockDetailPayload } from "@/types/nepse";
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

  // Stock data, fundamentals, dividends, announcements, chart, and the user's
  // portfolio/watchlist context — one backend endpoint.
  const payload = await apiGet<StockDetailPayload>(`/investments/stocks/${symbol}`);

  if (!payload.stock) notFound();

  return (
    <StockDetailClient
      stock={payload.stock}
      fundamentals={payload.fundamentals}
      dividends={payload.dividends}
      announcements={payload.announcements}
      initialChartData={payload.chart}
      userPortfolios={payload.userPortfolios}
      userWatchlists={payload.userWatchlists}
      isBookmarked={payload.isBookmarked}
    />
  );
}
