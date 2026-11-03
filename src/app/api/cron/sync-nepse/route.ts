import { NextResponse } from 'next/server';
import { db } from '@/db';
import { portfolios, portfolioHoldings, portfolioSnapshots } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { getAllStockPrices } from '@/lib/services/sharehub-service';

export async function POST(request: Request) {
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

      await db.insert(portfolioSnapshots).values({
        portfolioId: portfolio.id,
        userId: portfolio.userId,
        date: now,
        totalInvested,
        currentValue,
        unrealizedPnl,
        realizedPnl: 0,
      });

      recordedCount++;
    }

    return NextResponse.json({ success: true, snapshotsRecorded: recordedCount });
  } catch (error) {
    console.error('Error executing NEPSE snapshot sync:', error);
    return NextResponse.json({ error: 'Failed to record snapshots' }, { status: 500 });
  }
}

