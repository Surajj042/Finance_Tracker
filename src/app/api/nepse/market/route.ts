import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { getNepseHomePageData, getAllStockPrices } from '@/lib/services/sharehub-service';

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const homeData = await getNepseHomePageData();
    return NextResponse.json(homeData, {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=25, stale-while-revalidate=60',
      },
    });
  } catch (error) {
    console.error('NEPSE proxy route error:', error);
    return NextResponse.json({ error: 'Failed to fetch NEPSE data' }, { status: 500 });
  }
}

