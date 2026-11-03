import React from "react";
import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { PrivacySecurityForm } from "@/app/profile/privacy-security/PrivacySecurityForm";

export default async function SettingsPrivacySecurityPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const authProvider = user.app_metadata?.provider || 'email';
  const isEmailAuth = authProvider === 'email';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Privacy & Security</h2>
        <p className="text-muted-foreground text-sm">Manage your password, active sessions, and security protection.</p>
      </div>

      <PrivacySecurityForm authProvider={authProvider} isEmailAuth={isEmailAuth} />
    </div>
  );
}

