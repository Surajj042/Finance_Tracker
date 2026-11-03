"use server";

import { createClient } from "@/utils/supabase/server";
import { db } from "@/db";
import { 
  portfolios, portfolioHoldings, portfolioTransactions, 
  watchlists, watchlistItems 
} from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { 
  calculateNewWac, 
  calculateRealizedPnl, 
  calculateHoldingAfterSell, 
  calculateTotalTransactionFeesPaisa 
} from "@/lib/nepse-wac";
import { parseUserAmount } from "@/lib/financial";
import { getStockBySymbol } from "@/lib/services/sharehub-service";

/**
 * Ensures a user has at least one default portfolio.
 */
export async function ensureDefaultPortfolio(userId: string) {
  const existing = await db.query.portfolios.findFirst({
    where: eq(portfolios.userId, userId),
  });

  if (existing) return existing;

  const [created] = await db.insert(portfolios).values({
    userId,
    name: "Main Portfolio",
    description: "Primary equity holdings on the Nepal Stock Exchange",
    isDefault: true,
  }).returning();

  return created;
}

/**
 * Create a new user portfolio.
 */
export async function createPortfolio(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const name = formData.get("name") as string;
  const description = formData.get("description") as string | null;
  const isDefault = formData.get("isDefault") === "true";

  if (!name || name.trim().length === 0) {
    throw new Error("Portfolio name is required");
  }

  if (isDefault) {
    // Unset other defaults
    await db.update(portfolios)
      .set({ isDefault: false })
      .where(eq(portfolios.userId, user.id));
  }

  const [newPortfolio] = await db.insert(portfolios).values({
    userId: user.id,
    name: name.trim(),
    description: description?.trim() || null,
    isDefault,
  }).returning();

  revalidatePath("/dashboard/investments");
  revalidatePath("/dashboard/investments/portfolios");
  return { success: true, portfolio: newPortfolio };
}

/**
 * Update an existing portfolio.
 */
export async function updatePortfolio(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const id = formData.get("id") as string;
  const name = formData.get("name") as string;
  const description = formData.get("description") as string | null;
  const isDefault = formData.get("isDefault") === "true";

  if (!id || !name) throw new Error("Missing required fields");

  if (isDefault) {
    await db.update(portfolios)
      .set({ isDefault: false })
      .where(eq(portfolios.userId, user.id));
  }

  await db.update(portfolios)
    .set({
      name: name.trim(),
      description: description?.trim() || null,
      isDefault,
      updatedAt: new Date(),
    })
    .where(and(eq(portfolios.id, id), eq(portfolios.userId, user.id)));

  revalidatePath("/dashboard/investments");
  revalidatePath("/dashboard/investments/portfolios");
  return { success: true };
}

/**
 * Delete a portfolio.
 */
export async function deletePortfolio(portfolioId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  await db.delete(portfolios)
    .where(and(eq(portfolios.id, portfolioId), eq(portfolios.userId, user.id)));

  revalidatePath("/dashboard/investments");
  revalidatePath("/dashboard/investments/portfolios");
  return { success: true };
}

/**
 * Record a stock transaction (Buy or Sell) with automated WAC / Realized P&L calculations.
 */
export async function recordStockTransaction(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const portfolioId = formData.get("portfolioId") as string;
  const symbol = (formData.get("symbol") as string || "").trim().toUpperCase();
  const type = (formData.get("type") as string || "buy").toLowerCase() as 'buy' | 'sell';
  const quantity = parseInt(formData.get("quantity") as string, 10);
  const priceRupees = parseUserAmount(formData.get("price") as string);
  const rawFees = formData.get("fees") as string | null;
  const customFeesRupees = rawFees && rawFees.trim().length > 0 ? parseUserAmount(rawFees) : null;
  const broker = formData.get("broker") as string | null;
  const notes = formData.get("notes") as string | null;

  if (!portfolioId || !symbol || !quantity || isNaN(quantity) || quantity <= 0 || !priceRupees || priceRupees <= 0) {
    throw new Error("Invalid transaction parameters");
  }

  // Convert to minor units (paisa)
  const pricePaisa = Math.round(priceRupees * 100);
  const grossAmountPaisa = quantity * pricePaisa;

  // Auto-calculate SEBON fees and brokerage if custom fee is omitted
  const feesPaisa = customFeesRupees !== null && !isNaN(customFeesRupees)
    ? Math.round(customFeesRupees * 100)
    : calculateTotalTransactionFeesPaisa(grossAmountPaisa);

  // Verify portfolio ownership
  const portfolio = await db.query.portfolios.findFirst({
    where: and(eq(portfolios.id, portfolioId), eq(portfolios.userId, user.id)),
  });
  if (!portfolio) throw new Error("Portfolio not found or access denied");

  // Fetch stock profile for name and sector
  const stockInfo = await getStockBySymbol(symbol);
  const companyName = stockInfo?.companyName || `${symbol} Limited`;
  const sector = stockInfo?.sector || "General";

  await db.transaction(async (tx) => {
    // Check if existing holding exists
    const existingHolding = await tx.query.portfolioHoldings.findFirst({
      where: and(
        eq(portfolioHoldings.portfolioId, portfolioId),
        eq(portfolioHoldings.symbol, symbol),
        eq(portfolioHoldings.userId, user.id)
      ),
    });

    if (type === "buy") {
      let holdingId: string;
      const totalCostPaisa = grossAmountPaisa + feesPaisa;

      if (existingHolding) {
        holdingId = existingHolding.id;
        const newWacPaisa = calculateNewWac(
          existingHolding.quantity,
          existingHolding.avgBuyPrice,
          quantity,
          pricePaisa
        );
        const newQuantity = existingHolding.quantity + quantity;
        const newTotalInvested = newQuantity * newWacPaisa;

        await tx.update(portfolioHoldings)
          .set({
            quantity: newQuantity,
            avgBuyPrice: newWacPaisa,
            totalInvested: newTotalInvested,
            broker: broker || existingHolding.broker,
            notes: notes || existingHolding.notes,
            updatedAt: new Date(),
          })
          .where(eq(portfolioHoldings.id, existingHolding.id));
      } else {
        const [newHolding] = await tx.insert(portfolioHoldings).values({
          portfolioId,
          userId: user.id,
          symbol,
          companyName,
          sector,
          quantity,
          avgBuyPrice: pricePaisa,
          totalInvested: quantity * pricePaisa,
          broker,
          notes,
        }).returning();
        holdingId = newHolding.id;
      }

      // Record transaction
      await tx.insert(portfolioTransactions).values({
        holdingId,
        portfolioId,
        userId: user.id,
        type: "buy",
        symbol,
        quantity,
        price: pricePaisa,
        fees: feesPaisa,
        totalAmount: totalCostPaisa,
        realizedPnl: 0,
        notes,
      });

    } else if (type === "sell") {
      if (!existingHolding || existingHolding.quantity < quantity) {
        throw new Error(`Insufficient shares to execute sell. Available: ${existingHolding?.quantity || 0}`);
      }

      const realizedPnlPaisa = calculateRealizedPnl(
        quantity,
        pricePaisa,
        existingHolding.avgBuyPrice,
        feesPaisa
      );

      const { remainingQty, wacPaisa } = calculateHoldingAfterSell(
        existingHolding.quantity,
        existingHolding.avgBuyPrice,
        quantity
      );

      if (remainingQty === 0) {
        // Sold entire holding
        await tx.delete(portfolioHoldings).where(eq(portfolioHoldings.id, existingHolding.id));
      } else {
        await tx.update(portfolioHoldings)
          .set({
            quantity: remainingQty,
            totalInvested: remainingQty * wacPaisa,
            updatedAt: new Date(),
          })
          .where(eq(portfolioHoldings.id, existingHolding.id));
      }

      const totalReceivedPaisa = grossAmountPaisa - feesPaisa;

      // Record transaction
      await tx.insert(portfolioTransactions).values({
        holdingId: remainingQty > 0 ? existingHolding.id : null,
        portfolioId,
        userId: user.id,
        type: "sell",
        symbol,
        quantity,
        price: pricePaisa,
        fees: feesPaisa,
        totalAmount: totalReceivedPaisa,
        realizedPnl: realizedPnlPaisa,
        notes,
      });
    }
  });

  revalidatePath("/dashboard/investments");
  revalidatePath("/dashboard/investments/portfolios");
  revalidatePath(`/dashboard/investments/stocks/${symbol}`);
  revalidatePath("/dashboard");
  return { success: true };
}

/**
 * Delete a holding directly.
 */
export async function deleteHolding(holdingId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  await db.delete(portfolioHoldings)
    .where(and(eq(portfolioHoldings.id, holdingId), eq(portfolioHoldings.userId, user.id)));

  revalidatePath("/dashboard/investments");
  revalidatePath("/dashboard/investments/portfolios");
  return { success: true };
}

/**
 * Create a new watchlist.
 */
export async function createWatchlist(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const name = formData.get("name") as string;
  const description = formData.get("description") as string | null;

  if (!name || name.trim().length === 0) {
    throw new Error("Watchlist name is required");
  }

  const [watchlist] = await db.insert(watchlists).values({
    userId: user.id,
    name: name.trim(),
    description: description?.trim() || null,
  }).returning();

  revalidatePath("/dashboard/investments/watchlists");
  return { success: true, watchlist };
}

/**
 * Add a stock symbol to a watchlist.
 */
export async function addWatchlistItem(formData: FormData) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  const watchlistId = formData.get("watchlistId") as string;
  const symbol = (formData.get("symbol") as string || "").trim().toUpperCase();

  if (!watchlistId || !symbol) {
    throw new Error("Watchlist and Symbol are required");
  }

  // Verify watchlist ownership
  const wl = await db.query.watchlists.findFirst({
    where: and(eq(watchlists.id, watchlistId), eq(watchlists.userId, user.id)),
  });
  if (!wl) throw new Error("Watchlist not found");

  const stockInfo = await getStockBySymbol(symbol);

  // Check if item already exists
  const existing = await db.query.watchlistItems.findFirst({
    where: and(
      eq(watchlistItems.watchlistId, watchlistId),
      eq(watchlistItems.symbol, symbol),
      eq(watchlistItems.userId, user.id)
    ),
  });

  if (!existing) {
    await db.insert(watchlistItems).values({
      watchlistId,
      userId: user.id,
      symbol,
      companyName: stockInfo?.companyName || symbol,
      sector: stockInfo?.sector || "General",
    });
  }

  revalidatePath("/dashboard/investments/watchlists");
  revalidatePath(`/dashboard/investments/stocks/${symbol}`);
  return { success: true };
}

/**
 * Remove an item from a watchlist.
 */
export async function removeWatchlistItem(itemId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  await db.delete(watchlistItems)
    .where(and(eq(watchlistItems.id, itemId), eq(watchlistItems.userId, user.id)));

  revalidatePath("/dashboard/investments/watchlists");
  return { success: true };
}

/**
 * Delete an entire watchlist.
 */
export async function deleteWatchlist(watchlistId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Unauthorized");

  await db.delete(watchlists)
    .where(and(eq(watchlists.id, watchlistId), eq(watchlists.userId, user.id)));

  revalidatePath("/dashboard/investments/watchlists");
  return { success: true };
}

