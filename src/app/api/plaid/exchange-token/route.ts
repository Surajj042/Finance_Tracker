import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/utils/supabase/server';
import { exchangePublicToken, getAccounts, mapPlaidAccountType } from '@/lib/services/plaid-service';
import { encryptToken } from '@/lib/services/plaid-crypto';
import { db } from '@/db';
import { accounts, plaidItems } from '@/db/schema';

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const { publicToken, institutionName, institutionId } = body;

    if (!publicToken) {
      return NextResponse.json({ error: 'Missing publicToken parameter' }, { status: 400 });
    }

    const { accessToken, itemId } = await exchangePublicToken(publicToken);

    // Accounts and balances are read from Plaid, never trusted from the client.
    const plaidAccounts = await getAccounts(accessToken);
    const encryptedToken = encryptToken(accessToken);

    let savedCount = 0;
    await db.transaction(async (tx) => {
      const [item] = await tx
        .insert(plaidItems)
        .values({
          userId: user.id,
          itemId,
          institutionId: institutionId || null,
          institutionName: institutionName || null,
          accessTokenEncrypted: encryptedToken,
        })
        .onConflictDoUpdate({
          target: [plaidItems.userId, plaidItems.itemId],
          set: {
            institutionId: institutionId || null,
            institutionName: institutionName || null,
            accessTokenEncrypted: encryptedToken,
            updatedAt: new Date(),
          },
        })
        .returning();

      for (const acc of plaidAccounts) {
        const name = acc.official_name || acc.name || `${institutionName || 'Connected'} Account`;
        const rawBalance = acc.balances?.current ?? acc.balances?.available ?? 0;
        const balanceMinor = Number.isFinite(rawBalance) ? Math.round(rawBalance * 100) : 0;

        await tx
          .insert(accounts)
          .values({
            userId: user.id,
            name,
            type: mapPlaidAccountType(acc.type, acc.subtype),
            balance: balanceMinor,
            institution: institutionName || 'Open Banking',
            plaidItemId: item.id,
            plaidAccountId: acc.account_id,
          })
          .onConflictDoUpdate({
            target: [accounts.userId, accounts.plaidAccountId],
            set: {
              name,
              type: mapPlaidAccountType(acc.type, acc.subtype),
              balance: balanceMinor,
              institution: institutionName || 'Open Banking',
              plaidItemId: item.id,
              isArchived: false,
              updatedAt: new Date(),
            },
          });
        savedCount++;
      }
    });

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
