export const instant = false;
import React from "react";
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';

export default async function HelpPage() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) redirect('/login');

  return (
    <div className="flex h-screen items-center justify-center bg-background text-foreground">
      <div className="text-center space-y-4 max-w-md p-6">
        <h1 className="text-3xl font-bold">Help & Support</h1>
        <p className="text-muted-foreground">
          Need assistance? Please contact our support team.
        </p>
        <a href="mailto:support@finspace.com" className="inline-block px-4 py-2 bg-primary text-primary-foreground rounded-md font-medium">
          Contact Support
        </a>
      </div>
    </div>
  );
}
