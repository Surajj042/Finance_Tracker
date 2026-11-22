import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/utils/supabase/server';
import { createLinkToken } from '@/lib/services/plaid-service';

export async function POST() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { linkToken, expiration } = await createLinkToken(user.id);
    return NextResponse.json({ linkToken, expiration });
  } catch (error: any) {
    console.error('Error creating Plaid link token:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
