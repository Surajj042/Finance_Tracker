"use server";

/** Thin façades over FastAPI /investments (logic: backend investment_service). */

import { revalidatePath } from "next/cache";
import { apiDelete, apiPost, getApiToken } from "@/lib/api/server";
import { parseUserAmount, toMinorUnits } from "@/lib/financial";

function revalidateInvestments(symbol?: string) {
  revalidatePath("/dashboard/investments");
  revalidatePath("/dashboard/investments/portfolios");
  if (symbol) revalidatePath(`/dashboard/investments/stocks/${symbol}`);
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/accounts");
  revalidatePath("/dashboard/transactions");
  revalidatePath("/dashboard/reports");
}

export async function ensureDefaultPortfolio() {
  // Lazy creation is handled server-side by GET /investments/portfolios.
  return null;
}

export async function createPortfolio(formData: FormData) {
  const name = formData.get("name") as string;
  const description = formData.get("description") as string | null;
  const isDefault = formData.get("isDefault") === "true";

  if (!name || name.trim().length === 0) {
    throw new Error("Portfolio name is required");
  }

  const result = await apiPost<{ success: boolean; portfolio: { id: string } | null }>("/investments/portfolios", {
    name,
    description: description || undefined,
    isDefault,
  });

  revalidateInvestments();
  return { success: true, portfolio: result.portfolio };
}

export async function updatePortfolio(formData: FormData) {
  const id = formData.get("id") as string;
  const name = formData.get("name") as string;
  const description = formData.get("description") as string | null;
  const isDefault = formData.get("isDefault") === "true";

  if (!id || !name) throw new Error("Missing required fields");

  await apiPost("/investments/portfolios", {
    id,
    name,
    description: description || undefined,
    isDefault,
  });

  revalidateInvestments();
  return { success: true };
}

export async function deletePortfolio(portfolioId: string) {
  await apiDelete(`/investments/portfolios/${portfolioId}`);
  revalidateInvestments();
  return { success: true };
}

export async function recordStockTransaction(formData: FormData) {
  const token = await getApiToken();
  if (!token) throw new Error("Unauthorized");

  const portfolioId = formData.get("portfolioId") as string;
  const symbol = (formData.get("symbol") as string || "").trim().toUpperCase();
  const type = (formData.get("type") as string || "buy").toLowerCase() as "buy" | "sell" | "add";
  const accountId = ((formData.get("accountId") as string | null) || "").trim() || undefined;
  const quantity = parseInt(formData.get("quantity") as string, 10);
  const priceRupees = parseUserAmount(formData.get("price") as string);
  const rawFees = formData.get("fees") as string | null;
  const customFeesRupees = rawFees && rawFees.trim().length > 0 ? parseUserAmount(rawFees) : null;
  const broker = formData.get("broker") as string | null;
  const notes = formData.get("notes") as string | null;

  if (!["buy", "sell", "add"].includes(type)) {
    throw new Error("Invalid transaction type");
  }
  if ((type === "buy" || type === "sell") && !accountId) {
    throw new Error("Please select an account for this order");
  }
  if (!portfolioId || !symbol || !quantity || isNaN(quantity) || quantity <= 0 || !priceRupees || priceRupees <= 0) {
    throw new Error("Invalid transaction parameters");
  }

  await apiPost("/investments/transactions", {
    portfolioId,
    symbol,
    type,
    quantity,
    price: toMinorUnits(priceRupees), // paisa
    fees: customFeesRupees !== null && !isNaN(customFeesRupees) ? toMinorUnits(customFeesRupees) : undefined,
    accountId: type === "add" ? undefined : accountId,
    broker: broker || undefined,
    notes: notes || undefined,
  });

  revalidateInvestments(symbol);
  return { success: true };
}

export async function deleteHolding(holdingId: string) {
  await apiDelete(`/investments/holdings/${holdingId}`);
  revalidateInvestments();
  return { success: true };
}

export async function createWatchlist(formData: FormData) {
  const name = formData.get("name") as string;
  const description = formData.get("description") as string | null;

  if (!name || name.trim().length === 0) {
    throw new Error("Watchlist name is required");
  }

  const result = await apiPost<{ success: boolean; watchlist: { id: string } | null }>("/investments/watchlists", {
    name,
    description: description || undefined,
  });

  revalidatePath("/dashboard/investments/watchlists");
  return { success: true, watchlist: result.watchlist };
}

export async function addWatchlistItem(formData: FormData) {
  const watchlistId = formData.get("watchlistId") as string;
  const symbol = (formData.get("symbol") as string || "").trim().toUpperCase();

  if (!watchlistId || !symbol) {
    throw new Error("Watchlist and Symbol are required");
  }

  await apiPost(`/investments/watchlists/${watchlistId}/items`, { symbol });

  revalidatePath("/dashboard/investments/watchlists");
  revalidatePath(`/dashboard/investments/stocks/${symbol}`);
  return { success: true };
}

export async function removeWatchlistItem(itemId: string) {
  await apiDelete(`/investments/watchlists/items/${itemId}`);
  revalidatePath("/dashboard/investments/watchlists");
  return { success: true };
}

export async function deleteWatchlist(watchlistId: string) {
  await apiDelete(`/investments/watchlists/${watchlistId}`);
  revalidatePath("/dashboard/investments/watchlists");
  return { success: true };
}
