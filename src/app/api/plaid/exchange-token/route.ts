import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/utils/supabase/server';
import { exchangePublicToken } from '@/lib/services/plaid-service';
import { db } from '@/db';
import { accounts } from '@/db/schema';
import { eq, and } from 'drizzle-orm';

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const { publicToken, institutionName, accounts: incomingAccounts } = body;

    if (!publicToken) {
      return NextResponse.json({ error: 'Missing publicToken parameter' }, { status: 400 });
    }

    const { accessToken, itemId } = await exchangePublicToken(publicToken);

    let savedCount = 0;
    if (Array.isArray(incomingAccounts) && incomingAccounts.length > 0) {
      for (const acc of incomingAccounts) {
        const name = acc.name || `${institutionName || 'Connected'} Account`;
        const balanceMinor = typeof acc.balance === 'number' ? Math.round(acc.balance * 100) : 0;
        
        await db.insert(accounts).values({
          userId: user.id,
          name,
          type: acc.type || 'checking',
          balance: balanceMinor,
          institution: institutionName || 'Open Banking',
        });
        savedCount++;
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Bank account connection established successfully',
      itemId,
      accountsCreated: savedCount,
    });
  } catch (error: any) {
    console.error('Error exchanging Plaid token:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}

