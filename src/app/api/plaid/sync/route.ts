import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/utils/supabase/server';
import { db } from '@/db';
import { transactions, accounts } from '@/db/schema';
import { eq, desc } from 'drizzle-orm';
import { 
  StagedTransaction, 
  evaluateStagedTransactions, 
  reconcileStagedTransactions 
} from '@/lib/services/plaid-service';

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const { action, stagedTransactions } = body;

    // Fetch existing user transactions for duplicate checking
    const existingTx = await db.query.transactions.findMany({
      where: eq(transactions.userId, user.id),
      orderBy: [desc(transactions.date)],
      limit: 100,
    });

    if (action === 'reconcile') {
      if (!Array.isArray(stagedTransactions)) {
        return NextResponse.json({ error: 'Invalid stagedTransactions array' }, { status: 400 });
      }

      const result = await reconcileStagedTransactions(user.id, stagedTransactions);
      return NextResponse.json({
        success: true,
        reconciledCount: result.reconciledCount,
        balanceDeltas: result.balanceDeltas,
      });
    }

    // Default: evaluate staged transactions for duplicates
    const evaluated = evaluateStagedTransactions(
      (stagedTransactions as StagedTransaction[]) || [],
      existingTx
    );

    return NextResponse.json({
      success: true,
      stagedTransactions: evaluated,
    });
  } catch (error: any) {
    console.error('Error in Plaid sync:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}

