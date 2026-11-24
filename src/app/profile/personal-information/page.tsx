import React from "react";
import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { apiGet } from '@/lib/api/server';
import type { Profile } from '@/types/finance';
import { PersonalInfoForm } from "./PersonalInfoForm";

export default async function PersonalInformationPage() {
  const user = await getCurrentUser();
  
  if (!user) redirect('/login');

  const dbProfile = await apiGet<Profile | null>('/profile');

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
