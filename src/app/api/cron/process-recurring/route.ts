import { NextResponse } from 'next/server';
import { db } from '@/db';
import { accounts, transactions, recurringTransactions, recurringExecutions } from '@/db/schema';
import { eq, lte, and } from 'drizzle-orm';

function calculateNextDate(currentDate: Date, frequency: string): Date {
  const next = new Date(currentDate);
  if (frequency === 'daily') {
    next.setDate(next.getDate() + 1);
  } else if (frequency === 'weekly') {
    next.setDate(next.getDate() + 7);
  } else if (frequency === 'monthly') {
    const originalDay = next.getDate();
    next.setMonth(next.getMonth() + 1);
    // Adjust for shorter months (e.g. Jan 31 -> Feb 28/29 instead of Mar 3)
    if (next.getDate() !== originalDay) {
      next.setDate(0);
    }
  } else if (frequency === 'yearly') {
    next.setFullYear(next.getFullYear() + 1);
  }
  return next;
}

export async function POST(request: Request) {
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
    
    // Find due recurring transactions
    const dueTransactions = await db.select().from(recurringTransactions)
      .where(
        and(
          eq(recurringTransactions.status, 'active'),
          lte(recurringTransactions.nextDate, now)
        )
      );

    const results = [];

    for (const rt of dueTransactions) {
      if (rt.endDate && rt.endDate < now) {
        // Expired, mark as paused/completed
        await db.update(recurringTransactions)
          .set({ status: 'paused', updatedAt: new Date() })
          .where(eq(recurringTransactions.id, rt.id));
        continue;
      }

      try {
        await db.transaction(async (tx) => {
          // 1. Create transaction record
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

          // 2. Synchronize account balance with transaction creation
          const targetAccount = await tx.query.accounts.findFirst({
            where: and(eq(accounts.id, rt.accountId), eq(accounts.userId, rt.userId))
          });
          if (targetAccount) {
            await tx.update(accounts)
              .set({ balance: targetAccount.balance + rt.amount, updatedAt: new Date() })
              .where(eq(accounts.id, targetAccount.id));
          }

          // 3. Calculate next date
          const next = calculateNextDate(rt.nextDate, rt.frequency);

          // 4. Update recurring record
          await tx.update(recurringTransactions)
            .set({ nextDate: next, updatedAt: new Date() })
            .where(eq(recurringTransactions.id, rt.id));

          // 5. Log execution
          await tx.insert(recurringExecutions).values({
            recurringId: rt.id,
            status: 'success',
            scheduledFor: rt.nextDate,
            executedAt: new Date()
          });
        });

        results.push({ id: rt.id, status: 'success' });
      } catch (err: any) {
        // Log failure
        await db.insert(recurringExecutions).values({
          recurringId: rt.id,
          status: 'failed',
          errorMessage: err.message,
          scheduledFor: rt.nextDate,
          executedAt: new Date()
        });
        results.push({ id: rt.id, status: 'failed', error: err.message });
      }
    }

    return NextResponse.json({ success: true, processed: results.length, results });
  } catch (error: any) {
    console.error("Cron Error:", error);
    return NextResponse.json({ error: 'Internal Server Error', details: error.message }, { status: 500 });
  }
}
