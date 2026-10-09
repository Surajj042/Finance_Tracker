import React from "react";
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { Sidebar } from "@/components/layout/sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { ProfileSidebar } from "@/components/profile/ProfileSidebar";

export const instant = false;

export default async function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) {
    redirect('/login');
  }
  
  return (
    <div className="flex h-screen bg-background text-foreground overflow-hidden selection:bg-primary/30 selection:text-primary-foreground">
      <Sidebar user={user} />
      <div className="flex-1 flex flex-col min-w-0 relative h-full">
        <header className="h-16 flex items-center justify-between px-6 border-b border-border bg-card/30 backdrop-blur-md z-10 shrink-0">
          <h1 className="text-xl font-semibold">Profile & Personalization</h1>
        </header>
        
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative">
          <ProfileSidebar />
          <div className="flex-1 overflow-y-auto p-4 md:p-8 bg-muted/20">
            <div className="max-w-4xl mx-auto pb-20 md:pb-0">
              {children}
            </div>
          </div>
        </div>
      </div>
      <MobileNav />
    </div>
  );
}
