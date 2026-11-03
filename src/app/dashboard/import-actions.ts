"use server";

import { db } from "@/db";
import { accounts, categories, transactions, recurringTransactions } from "@/db/schema";
import { createClient } from "@/utils/supabase/server";
import { revalidatePath } from "next/cache";
import { eq, and } from "drizzle-orm";
import { calculateTransactionAmount, parseUserAmount } from "@/lib/financial";

export async function importTransactions(records: Array<{ accountId: string; categoryId?: string; amount: string; type: string; merchant?: string; date: string; notes?: string }>) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, error: "Unauthorized" };
  }

  if (!records || records.length === 0) {
    return { success: false, error: "No records to import" };
  }

  try {
    // 1. Fetch all user accounts to verify account ownership (prevents IDOR)
    const userAccounts = await db.select().from(accounts).where(eq(accounts.userId, user.id));
    const userAccountIds = new Set(userAccounts.map(a => a.id));
    const userAccountMap = new Map(userAccounts.map(a => [a.id, a]));

    // 2. Fetch all user categories if categoryIds are supplied
    const userCategories = await db.select().from(categories).where(eq(categories.userId, user.id));
    const userCategoryIds = new Set(userCategories.map(c => c.id));

    // 3. Filter and sanitize records
    const validRecords: Array<{
      userId: string;
      accountId: string;
      categoryId: string | null;
      amount: number;
      type: string;
      merchant: string;
      date: Date;
      notes: string;
      status: string;
    }> = [];

    const accountDeltas: Record<string, number> = {};

    for (const r of records) {
      if (!r.accountId || !userAccountIds.has(r.accountId)) {
        continue; // Skip invalid or unauthorized account
      }

      const parsedAmount = parseUserAmount(r.amount);
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        continue; // Skip non-positive or invalid amounts
      }

      const parsedDate = new Date(r.date);
      if (isNaN(parsedDate.getTime())) {
        continue; // Skip invalid dates
      }

      const txType = (r.type === 'income') ? 'income' : 'expense';
      const signedAmount = calculateTransactionAmount(parsedAmount, txType);
      const verifiedCategoryId = (r.categoryId && userCategoryIds.has(r.categoryId)) ? r.categoryId : null;

      validRecords.push({
        userId: user.id,
        accountId: r.accountId,
        categoryId: verifiedCategoryId,
        amount: signedAmount,
        type: txType,
        merchant: r.merchant?.trim() || (txType === 'income' ? 'Imported Income' : 'Imported Expense'),
        date: parsedDate,
        notes: r.notes || '',
        status: 'completed',
      });

      accountDeltas[r.accountId] = (accountDeltas[r.accountId] || 0) + signedAmount;
    }

    if (validRecords.length === 0) {
      return { success: false, error: "No valid transaction rows found in file" };
    }

    // 4. Atomically insert transactions and update account balances
    await db.transaction(async (tx) => {
      await tx.insert(transactions).values(validRecords);

      for (const [accountId, delta] of Object.entries(accountDeltas)) {
        const acc = userAccountMap.get(accountId);
        if (acc) {
          await tx.update(accounts)
            .set({
              balance: acc.balance + delta,
              updatedAt: new Date(),
            })
            .where(eq(accounts.id, accountId));
        }
      }
    });

    revalidatePath("/dashboard/transactions");
    revalidatePath("/dashboard/accounts");
    revalidatePath("/dashboard/reports");
    revalidatePath("/dashboard/budgets");
    revalidatePath("/dashboard");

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
    // Verify target account ownership
    const targetAccount = await db.query.accounts.findFirst({
      where: and(eq(accounts.id, data.accountId), eq(accounts.userId, user.id)),
    });
    if (!targetAccount) {
      return { success: false, error: "Account not found or access denied" };
    }

    // Verify category if provided
    if (data.categoryId) {
      const targetCategory = await db.query.categories.findFirst({
        where: and(eq(categories.id, data.categoryId), eq(categories.userId, user.id)),
      });
      if (!targetCategory) {
        data.categoryId = null;
      }
    }

    const rawAmount = parseUserAmount(data.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      return { success: false, error: "Amount must be a positive number" };
    }

    const txType = data.type === 'income' ? 'income' : 'expense';
    const amountMinor = calculateTransactionAmount(rawAmount, txType);

    if (data.id) {
      await db.update(recurringTransactions).set({
        accountId: data.accountId,
        categoryId: data.categoryId || null,
        amount: amountMinor,
        type: txType,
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
        categoryId: data.categoryId || null,
        amount: amountMinor,
        type: txType,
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
