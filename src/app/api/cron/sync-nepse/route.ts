import { NextResponse } from 'next/server';
import { db } from '@/db';
import { portfolios, portfolioHoldings, portfolioSnapshots } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { getAllStockPrices } from '@/lib/services/sharehub-service';

async function syncNepse(request: Request) {
  try {
    const authHeader = request.headers.get('Authorization');
    const expectedSecret = process.env.CRON_SECRET;

    if (!expectedSecret || authHeader !== `Bearer ${expectedSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const allPortfolios = await db.select().from(portfolios);
    const stockPrices = await getAllStockPrices();
    const priceMap = new Map(stockPrices.map(s => [s.symbol.toUpperCase(), s.ltp * 100])); // in paisa

    const now = new Date();
    // One snapshot per portfolio per UTC day.
    const snapshotDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    let recordedCount = 0;

    for (const portfolio of allPortfolios) {
      const holdings = await db.select().from(portfolioHoldings).where(eq(portfolioHoldings.portfolioId, portfolio.id));

      let totalInvested = 0;
      let currentValue = 0;

      for (const h of holdings) {
        totalInvested += h.totalInvested;
        const currentLtp = priceMap.get(h.symbol.toUpperCase()) || h.avgBuyPrice;
        currentValue += h.quantity * currentLtp;
      }

      const unrealizedPnl = currentValue - totalInvested;

      const inserted = await db.insert(portfolioSnapshots).values({
        portfolioId: portfolio.id,
        userId: portfolio.userId,
        date: snapshotDate,
        totalInvested,
        currentValue,
        unrealizedPnl,
        realizedPnl: 0,
      }).onConflictDoNothing().returning({ id: portfolioSnapshots.id });

      if (inserted.length > 0) recordedCount++;
    }

    return NextResponse.json({ success: true, snapshotsRecorded: recordedCount });
  } catch (error) {
    console.error('Error executing NEPSE snapshot sync:', error);
    return NextResponse.json({ error: 'Failed to record snapshots' }, { status: 500 });
  }
}

// Vercel Cron sends GET; keep POST for manual invocation.
export const GET = syncNepse;
export const POST = syncNepse;
