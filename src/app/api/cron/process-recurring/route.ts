import { NextResponse } from 'next/server';
import { db } from '@/db';
import { transactions, recurringTransactions, recurringExecutions } from '@/db/schema';
import { eq, lte, and } from 'drizzle-orm';



export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('authorization');
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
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
          .set({ status: 'paused' })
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

          // 2. Calculate next date
          const next = new Date(rt.nextDate);
          if (rt.frequency === 'daily') next.setDate(next.getDate() + 1);
          else if (rt.frequency === 'weekly') next.setDate(next.getDate() + 7);
          else if (rt.frequency === 'monthly') next.setMonth(next.getMonth() + 1);
          else if (rt.frequency === 'yearly') next.setFullYear(next.getFullYear() + 1);

          // 3. Update recurring record
          await tx.update(recurringTransactions)
            .set({ nextDate: next, updatedAt: new Date() })
            .where(eq(recurringTransactions.id, rt.id));

          // 4. Log execution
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
