import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/utils/supabase/server';
import { db } from '@/db';
import { accounts, plaidItems, transactions } from '@/db/schema';
import { and, eq } from 'drizzle-orm';
import { getAccounts, mapPlaidTransactionToLedger, syncTransactions } from '@/lib/services/plaid-service';
import { decryptToken } from '@/lib/services/plaid-crypto';

const MAX_PAGES = 10;

export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const items = await db.select().from(plaidItems).where(eq(plaidItems.userId, user.id));
    if (items.length === 0) {
      return NextResponse.json({ error: 'No linked Plaid items' }, { status: 400 });
    }

    let imported = 0;
    let updated = 0;
    let removed = 0;
    const errors: string[] = [];

    for (const item of items) {
      try {
        const accessToken = decryptToken(item.accessTokenEncrypted);

        const localAccounts = await db
          .select()
          .from(accounts)
          .where(and(eq(accounts.userId, user.id), eq(accounts.plaidItemId, item.id)));
        const accountByPlaidId = new Map(
          localAccounts.filter((a) => a.plaidAccountId).map((a) => [a.plaidAccountId as string, a])
        );

        let cursor = item.transactionsCursor;
        let hasMore = true;
        let pages = 0;

        while (hasMore && pages < MAX_PAGES) {
          const page = await syncTransactions(accessToken, cursor);

          for (const tx of page.added) {
            if (tx.pending) continue;
            const localAccount = accountByPlaidId.get(tx.account_id);
            if (!localAccount) continue;
            const inserted = await db
              .insert(transactions)
              .values(mapPlaidTransactionToLedger(user.id, localAccount.id, tx))
              .onConflictDoNothing({ target: [transactions.userId, transactions.plaidTransactionId] })
              .returning({ id: transactions.id });
            imported += inserted.length;
          }

          for (const tx of page.modified) {
            if (tx.pending) continue;
            const localAccount = accountByPlaidId.get(tx.account_id);
            if (!localAccount) continue;
            const result = await db
              .update(transactions)
              .set(mapPlaidTransactionToLedger(user.id, localAccount.id, tx))
              .where(
                and(
                  eq(transactions.userId, user.id),
                  eq(transactions.plaidTransactionId, tx.transaction_id)
                )
              )
              .returning({ id: transactions.id });
            updated += result.length;
          }

          for (const tx of page.removed) {
            const result = await db
              .delete(transactions)
              .where(
                and(
                  eq(transactions.userId, user.id),
                  eq(transactions.plaidTransactionId, tx.transaction_id)
                )
              )
              .returning({ id: transactions.id });
            removed += result.length;
          }

          cursor = page.nextCursor;
          hasMore = page.hasMore;
          pages++;
        }

        await db
          .update(plaidItems)
          .set({ transactionsCursor: cursor, updatedAt: new Date() })
          .where(and(eq(plaidItems.id, item.id), eq(plaidItems.userId, user.id)));

        // Balances are authoritative from Plaid, so set rather than increment.
        const plaidAccounts = await getAccounts(accessToken);
        for (const acc of plaidAccounts) {
          const localAccount = accountByPlaidId.get(acc.account_id);
          if (!localAccount) continue;
          const rawBalance = acc.balances?.current ?? acc.balances?.available ?? 0;
          const balanceMinor = Number.isFinite(rawBalance) ? Math.round(rawBalance * 100) : 0;
          await db
            .update(accounts)
            .set({ balance: balanceMinor, updatedAt: new Date() })
            .where(and(eq(accounts.id, localAccount.id), eq(accounts.userId, user.id)));
        }
      } catch (error) {
        console.error(`Error syncing Plaid item ${item.itemId}:`, error);
        errors.push(error instanceof Error ? error.message : 'Unknown Plaid sync error');
      }
    }

    if (errors.length === items.length) {
      return NextResponse.json({ error: errors[0] }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      imported,
      updated,
      removed,
      errors,
    });
  } catch (error: any) {
    console.error('Error in Plaid sync:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
