import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/utils/supabase/server';
import { db } from '@/db';
import { transactions, categories, accounts } from '@/db/schema';
import { eq, desc } from 'drizzle-orm';
import { 
  categorizeMerchant, 
  forecastCashFlow, 
  detectSpendingAnomalies, 
  parseNaturalLanguageQuery 
} from '@/lib/services/gemini-service';

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const { action, merchant, query } = body;

    if (action === 'categorize') {
      if (!merchant) {
        return NextResponse.json({ error: 'Missing merchant parameter' }, { status: 400 });
      }

      const userCategories = await db.query.categories.findMany({
        where: eq(categories.userId, user.id),
      });

      const result = await categorizeMerchant(merchant, userCategories);
      return NextResponse.json({ success: true, result });
    }

    if (action === 'forecast') {
      const userAccounts = await db.query.accounts.findMany({
        where: eq(accounts.userId, user.id),
      });
      const totalBalanceCents = userAccounts.reduce((sum, a) => sum + (a.isArchived ? 0 : a.balance), 0);

      const userTransactions = await db.query.transactions.findMany({
        where: eq(transactions.userId, user.id),
        orderBy: [desc(transactions.date)],
        limit: 200,
      });

      const forecast = forecastCashFlow(userTransactions, totalBalanceCents);
      return NextResponse.json({ success: true, forecast });
    }

    if (action === 'anomalies') {
      const userTransactions = await db.query.transactions.findMany({
        where: eq(transactions.userId, user.id),
        orderBy: [desc(transactions.date)],
        limit: 150,
      });

      const anomalies = detectSpendingAnomalies(userTransactions);
      return NextResponse.json({ success: true, anomalies });
    }

    if (action === 'query') {
      if (!query) {
        return NextResponse.json({ error: 'Missing query parameter' }, { status: 400 });
      }

      const queryResult = parseNaturalLanguageQuery(query);
      return NextResponse.json({ success: true, queryResult });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    console.error('Error in AI Copilot route:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}

