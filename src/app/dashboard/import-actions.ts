"use server";

import { db } from "@/db";
import { transactions, recurringTransactions } from "@/db/schema";
import { createClient } from "@/utils/supabase/server";
import { revalidatePath } from "next/cache";
import { eq, and } from "drizzle-orm";
import { toMinorUnits } from "@/lib/financial";

export async function importTransactions(records: Array<{ accountId: string; categoryId?: string; amount: string; type: string; merchant?: string; date: string; notes?: string }>) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Unauthorized" };
  }

  try {
    const validRecords = records.map(r => ({
      userId: user.id,
      accountId: r.accountId,
      categoryId: r.categoryId,
      amount: toMinorUnits(parseFloat(r.amount)),
      type: r.type,
      merchant: r.merchant || 'Imported Transaction',
      date: new Date(r.date),
      notes: r.notes || '',
      status: 'completed'
    }));

    if (validRecords.length > 0) {
      await db.insert(transactions).values(validRecords);
      revalidatePath("/dashboard/transactions");
      revalidatePath("/dashboard");
    }

    return { success: true, count: validRecords.length };
  } catch (error: unknown) {
    console.error("Import error:", error);
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

export async function saveRecurringTransaction(data: any) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Unauthorized" };
  }

  try {
    const amountMinor = toMinorUnits(parseFloat(data.amount));
    
    if (data.id) {
      await db.update(recurringTransactions).set({
        accountId: data.accountId,
        categoryId: data.categoryId,
        amount: amountMinor,
        type: data.type,
        merchant: data.merchant,
        frequency: data.frequency,
        startDate: new Date(data.startDate),
        endDate: data.endDate ? new Date(data.endDate) : null,
        nextDate: new Date(data.nextDate),
        notes: data.notes,
        status: data.status,
        updatedAt: new Date(),
      }).where(and(eq(recurringTransactions.id, data.id), eq(recurringTransactions.userId, user.id)));
    } else {
      await db.insert(recurringTransactions).values({
        userId: user.id,
        accountId: data.accountId,
        categoryId: data.categoryId,
        amount: amountMinor,
        type: data.type,
        merchant: data.merchant,
        frequency: data.frequency,
        startDate: new Date(data.startDate),
        endDate: data.endDate ? new Date(data.endDate) : null,
        nextDate: new Date(data.nextDate),
        notes: data.notes || '',
        status: data.status || 'active',
      });
    }

    revalidatePath("/dashboard/transactions");
    return { success: true };
  } catch (error: unknown) {
    console.error("Save recurring error:", error);
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

export async function deleteRecurringTransaction(id: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) return { success: false, error: "Unauthorized" };

  try {
    await db.delete(recurringTransactions).where(and(eq(recurringTransactions.id, id), eq(recurringTransactions.userId, user.id)));
    revalidatePath("/dashboard/transactions");
    return { success: true };
  } catch (error: unknown) {
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}
