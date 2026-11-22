import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { watchlists, watchlistItems } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getAllStockPrices } from "@/lib/services/sharehub-service";
import { InvestmentNavHeader } from "@/components/investments/investment-nav-header";
import { WatchlistsClient } from "./watchlists-client";

export default async function WatchlistsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // Fetch watchlists and stock prices concurrently
  const [initialWatchlists, stocks] = await Promise.all([
    db.query.watchlists.findMany({
      where: eq(watchlists.userId, user.id),
      with: {
        items: true,
      },
      orderBy: (w, { desc }) => [desc(w.createdAt)],
    }),
    getAllStockPrices(),
  ]);

  let userWatchlists = initialWatchlists;

  // If user has no watchlists, create a starter one
  if (userWatchlists.length === 0) {
    const [created] = await db.insert(watchlists).values({
      userId: user.id,
      name: "Primary Watchlist",
      description: "Favorite NEPSE tickers",
    }).returning();

    // Add 2 initial tickers for nice first impression
    await db.insert(watchlistItems).values([
      { watchlistId: created.id, userId: user.id, symbol: "NABIL", companyName: "Nabil Bank Limited", sector: "Commercial Banks" },
      { watchlistId: created.id, userId: user.id, symbol: "CHCL", companyName: "Chilime Hydropower Co. Ltd.", sector: "Hydropower" },
    ]);

    userWatchlists = await db.query.watchlists.findMany({
      where: eq(watchlists.userId, user.id),
      with: {
        items: true,
      },
    });
  }

  return (
    <div className="space-y-6">
      <InvestmentNavHeader stocks={stocks} />
      <WatchlistsClient
        watchlists={userWatchlists}
        stocks={stocks}
      />
    </div>
  );
}

