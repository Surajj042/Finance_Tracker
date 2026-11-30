import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import LandingPageClient from './landing-client';
import { apiGet } from '@/lib/api/server';
import { resolveLandingPath } from '@/lib/landing';
import type { Profile } from '@/types/finance';

export default async function LandingPage() {
  const user = await getCurrentUser();

  if (user) {
    const profile = await apiGet<Profile | null>('/profile').catch(() => null);
    const prefs = profile?.preferences as Record<string, any> | undefined;
    redirect(resolveLandingPath(prefs?.defaultLandingPage));
  }

  return <LandingPageClient />;
}
