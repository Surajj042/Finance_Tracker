import React from "react";
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { eq } from "drizzle-orm";
import { PersonalInfoForm } from "./PersonalInfoForm";

export const instant = false;

export default async function PersonalInformationPage() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) redirect('/login');

  const dbProfile = await db.query.profiles.findFirst({
    where: eq(profiles.id, user.id)
  });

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
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Personal Information</h2>
        <p className="text-muted-foreground">Update your personal details and public profile.</p>
      </div>

      <PersonalInfoForm initialData={initialData} />
    </div>
  );
}
