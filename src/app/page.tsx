import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import LandingPageClient from './landing-client';

export default async function LandingPage() {
  const user = await getCurrentUser();

  if (user) {
    redirect('/dashboard');
  }

  return <LandingPageClient />;
}
