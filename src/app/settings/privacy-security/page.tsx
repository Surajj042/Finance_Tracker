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
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 shrink-0 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-1">
            Privacy & Security
          </h1>
          <p className="text-muted-foreground text-sm">
            Manage your password, active sessions, and security protection.
          </p>
        </div>
      </div>

      <PrivacySecurityForm authProvider={authProvider} isEmailAuth={isEmailAuth} />
    </div>
  );
}
