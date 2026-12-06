import React from "react";
import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { getDashboardData } from '@/lib/api/server';
import { PersonalInfoForm } from "./PersonalInfoForm";

export default async function PersonalInformationPage() {
  const user = await getCurrentUser();
  
  if (!user) redirect('/login');

  const data = await getDashboardData().catch(() => null);
  const dbProfile = data?.profile ?? null;

  const email = user.email || '';

  const initialData = {
    fullName: dbProfile?.fullName || user.user_metadata?.full_name || '',
    email: email,
    phone: dbProfile?.phone || '',
    country: dbProfile?.country || 'us',
    bio: dbProfile?.bio || '',
    avatarUrl: dbProfile?.avatarUrl || user.user_metadata?.avatar_url || ''
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Personal Information</h2>
        <p className="text-muted-foreground">Update your personal details and public profile.</p>
      </div>

      <PersonalInfoForm initialData={initialData} />
    </div>
  );
}
