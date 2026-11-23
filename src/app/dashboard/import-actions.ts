"use server";

/** Thin façades over FastAPI /transactions/import and /recurring. */

import { revalidatePath } from "next/cache";
import { apiDelete, apiPost, getApiToken } from "@/lib/api/server";
import { calculateTransactionAmount, parseUserAmount } from "@/lib/financial";

export async function importTransactions(records: Array<{ accountId: string; categoryId?: string; amount: string; type: string; merchant?: string; date: string; notes?: string }>) {
  const token = await getApiToken();
  if (!token) return { success: false, error: "Unauthorized" };

  if (!records || records.length === 0) {
    return { success: false, error: "No records to import" };
  }

  try {
    // Parse amounts client-side (backend re-validates bounds and ownership).
    const sanitized = [];
    for (const r of records) {
      const parsed = parseUserAmount(r.amount);
      if (!Number.isFinite(parsed) || parsed <= 0) continue;
      const txType = r.type === "income" ? "income" : "expense";
      const signed = calculateTransactionAmount(parsed, txType);
      sanitized.push({
        accountId: r.accountId,
        categoryId: r.categoryId || undefined,
        amount: Math.abs(signed),
        type: txType,
        merchant: r.merchant || undefined,
        date: r.date,
        notes: r.notes || undefined,
      });
    }

    if (sanitized.length === 0) {
      return { success: false, error: "No valid transaction rows found in file" };
    }

    const result = await apiPost<{ success: boolean; count: number; error?: string }>(
      "/transactions/import",
      { records: sanitized }
    );

    if (!result.success) {
      return { success: false, error: result.error || "Import failed" };
    }

    revalidatePath("/dashboard/transactions");
    revalidatePath("/dashboard/accounts");
    revalidatePath("/dashboard/reports");
    revalidatePath("/dashboard/budgets");
    revalidatePath("/dashboard");

    return { success: true, count: result.count };
  } catch (error: unknown) {
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

export async function saveRecurringTransaction(data: any) {
  const token = await getApiToken();
  if (!token) return { success: false, error: "Unauthorized" };

  try {
    const rawAmount = parseUserAmount(data.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      return { success: false, error: "Amount must be a positive number" };
    }

    const txType = data.type === "income" ? "income" : "expense";
    const signed = calculateTransactionAmount(rawAmount, txType);

    await apiPost("/recurring", {
      id: data.id || undefined,
      accountId: data.accountId,
      categoryId: data.categoryId || undefined,
      amount: Math.abs(signed),
      type: txType,
      merchant: data.merchant || undefined,
      frequency: data.frequency,
      startDate: data.startDate,
      endDate: data.endDate || undefined,
      nextDate: data.nextDate,
      notes: data.notes || undefined,
      status: data.status || "active",
    });

    revalidatePath("/dashboard/transactions");
    return { success: true };
  } catch (error: unknown) {
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

export async function deleteRecurringTransaction(id: string) {
  const token = await getApiToken();
  if (!token) return { success: false, error: "Unauthorized" };

  try {
    await apiDelete(`/recurring/${id}`);
    revalidatePath("/dashboard/transactions");
    return { success: true };
  } catch (error: unknown) {
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}
