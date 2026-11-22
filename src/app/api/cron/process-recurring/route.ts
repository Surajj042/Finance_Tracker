import { NextResponse } from 'next/server';
import { db } from '@/db';
import { accounts, transactions, recurringTransactions, recurringExecutions } from '@/db/schema';
import { eq, lte, and, sql } from 'drizzle-orm';
import { calculateNextRecurringDate } from '@/lib/financial';

async function processRecurring(request: Request) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret) {
      console.error("CRON_SECRET is not configured on the server");
      return NextResponse.json({ error: 'Server misconfiguration: CRON_SECRET not set' }, { status: 500 });
    }

    const authHeader = request.headers.get('authorization');
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const now = new Date();

    // Candidate ids only. Each row is locked and re-checked inside its own
    // transaction so overlapping cron runs cannot double-process it.
    const due = await db
      .select({ id: recurringTransactions.id, nextDate: recurringTransactions.nextDate })
      .from(recurringTransactions)
      .where(
        and(
          eq(recurringTransactions.status, 'active'),
          lte(recurringTransactions.nextDate, now)
        )
      );

    const results = [];

    for (const dueRow of due) {
      try {
        const result = await db.transaction(async (tx) => {
          const [rt] = await tx
            .select()
            .from(recurringTransactions)
            .where(
              and(
                eq(recurringTransactions.id, dueRow.id),
                eq(recurringTransactions.status, 'active'),
                lte(recurringTransactions.nextDate, now)
              )
            )
            .for('update', { skipLocked: true });

          // Another worker already claimed this row.
          if (!rt) return { id: dueRow.id, status: 'skipped' as const };

          if (rt.endDate && rt.endDate < now) {
            await tx
              .update(recurringTransactions)
              .set({ status: 'paused', updatedAt: new Date() })
              .where(eq(recurringTransactions.id, rt.id));
            return { id: rt.id, status: 'expired' as const };
          }

          await tx.insert(transactions).values({
            userId: rt.userId,
            accountId: rt.accountId,
            categoryId: rt.categoryId,
            amount: rt.amount,
            type: rt.type,
            date: rt.nextDate,
            merchant: rt.merchant || 'Recurring Transaction',
            notes: rt.notes,
            recurringId: rt.id,
            status: 'completed'
          });

          await tx.update(accounts)
            .set({ balance: sql`${accounts.balance} + ${rt.amount}`, updatedAt: new Date() })
            .where(and(eq(accounts.id, rt.accountId), eq(accounts.userId, rt.userId)));

          const next = calculateNextRecurringDate(rt.nextDate, rt.frequency, rt.startDate);

          await tx.update(recurringTransactions)
            .set({ nextDate: next, updatedAt: new Date() })
            .where(eq(recurringTransactions.id, rt.id));

          await tx.insert(recurringExecutions).values({
            recurringId: rt.id,
            status: 'success',
            scheduledFor: rt.nextDate,
            executedAt: new Date()
          }).onConflictDoNothing();

          return { id: rt.id, status: 'success' as const };
        });

        results.push(result);
      } catch (err: any) {
        // The failed run rolled back; log it outside the transaction.
        await db.insert(recurringExecutions).values({
          recurringId: dueRow.id,
          status: 'failed',
          errorMessage: err.message,
          scheduledFor: dueRow.nextDate,
          executedAt: new Date()
        }).onConflictDoNothing().catch(() => {});
        results.push({ id: dueRow.id, status: 'failed', error: err.message });
      }
    }

    return NextResponse.json({ success: true, processed: results.length, results });
  } catch (error: any) {
    console.error("Cron Error:", error);
    return NextResponse.json({ error: 'Internal Server Error', details: error.message }, { status: 500 });
  }
}

// Vercel Cron sends GET; keep POST for manual invocation.
export const GET = processRecurring;
export const POST = processRecurring;
