import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/utils/supabase/server';

export default async function WelcomePage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect('/login?next=%2Fdashboard%3Ftour%3Dtrue');
  }

  redirect('/dashboard?tour=true');
}

