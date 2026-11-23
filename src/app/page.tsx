import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import LandingPageClient from './landing-client';
import { apiGet } from '@/lib/api/server';
import type { Profile } from '@/types/finance';

export default async function LandingPage() {
  const user = await getCurrentUser();

  if (user) {
    const profile = await apiGet<Profile | null>('/profile');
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
