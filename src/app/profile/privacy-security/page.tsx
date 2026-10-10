import React from "react";
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { PrivacySecurityForm } from "./PrivacySecurityForm";

export const instant = false;

export default async function PrivacySecurityPage() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) redirect('/login');

  const authProvider = user.app_metadata?.provider || 'email';
  const isEmailAuth = authProvider === 'email';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Privacy & Security</h2>
        <p className="text-muted-foreground">Manage your password, sessions, and security settings.</p>
      </div>

      <PrivacySecurityForm authProvider={authProvider} isEmailAuth={isEmailAuth} />
    </div>
  );
}
