import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import LandingPageClient from './landing-client';
import { db } from '@/db';
import { profiles } from '@/db/schema';
import { eq } from 'drizzle-orm';

export default async function LandingPage() {
  const user = await getCurrentUser();

  if (user) {
    const profile = await db.query.profiles.findFirst({
      where: eq(profiles.id, user.id),
    });
    const prefs = profile?.preferences as any;
    const landing = prefs?.defaultLandingPage;
    if (landing === 'transactions') {
      redirect('/dashboard/transactions');
    } else if (landing === 'budgets') {
      redirect('/dashboard/budgets');
    }
    redirect('/dashboard');
  }

  return <LandingPageClient />;
}
