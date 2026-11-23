import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { apiGet, apiPost } from "@/lib/api/server";
import type { NepseHomePageData } from "@/types/nepse";
import type { Watchlist, WatchlistItem } from "@/types/finance";
import { InvestmentNavHeader } from "@/components/investments/investment-nav-header";
import { WatchlistsClient } from "./watchlists-client";

interface WatchlistsPayload {
  watchlists: Watchlist[];
  items: WatchlistItem[];
}

export interface WatchlistWithItems {
  id: string;
  name: string;
  description: string | null;
  items: Array<{
    id: string;
    symbol: string;
    companyName: string | null;
    sector: string | null;
    targetBuyPrice: number | null;
    targetSellPrice: number | null;
  }>;
}

export default async function WatchlistsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // Fetch watchlists and stock prices concurrently from the backend
  const [payload, stocks] = await Promise.all([
    apiGet<WatchlistsPayload>("/investments/watchlists"),
    apiGet<NepseHomePageData>("/investments/market"),
  ]);

  let lists = payload.watchlists;

  // If user has no watchlists, create a starter one with two tickers
  if (lists.length === 0) {
    const created = await apiPost<{ success: boolean; watchlist: Watchlist }>(
      "/investments/watchlists",
      { name: "Primary Watchlist", description: "Favorite NEPSE tickers" }
    );
    const starter = created.watchlist;
    if (starter) {
      await apiPost(`/investments/watchlists/${starter.id}/items`, { symbol: "NABIL" });
      await apiPost(`/investments/watchlists/${starter.id}/items`, { symbol: "CHCL" });
      const refreshed = await apiGet<WatchlistsPayload>("/investments/watchlists");
      lists = refreshed.watchlists;
      payload.items = refreshed.items;
    }
  }

  // Nest items under their watchlists (backend returns them flat)
  const userWatchlists: WatchlistWithItems[] = lists.map((wl) => ({
    id: wl.id,
    name: wl.name,
    description: wl.description ?? null,
    items: payload.items
      .filter((item) => item.watchlistId === wl.id)
      .map((item) => ({
        id: item.id,
        symbol: item.symbol,
        companyName: item.companyName ?? null,
        sector: item.sector ?? null,
        targetBuyPrice: item.targetBuyPrice ?? null,
        targetSellPrice: item.targetSellPrice ?? null,
      })),
  }));

  return (
    <div className="space-y-6">
      <InvestmentNavHeader stocks={stocks.allStocks} />
      <WatchlistsClient
        watchlists={userWatchlists}
        stocks={stocks.allStocks}
      />
    </div>
  );
}
