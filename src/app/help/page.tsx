import React from "react";
import Link from "next/link";
import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { ThemeToggle } from "@/components/theme-toggle";
import { ArrowLeft, LifeBuoy } from "lucide-react";

export default async function HelpPage() {
  const user = await getCurrentUser();
  
  if (!user) redirect('/login');

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground p-6">
      <div className="flex items-center justify-between w-full max-w-3xl mx-auto">
        <Link
          href="/dashboard"
          className="text-xs uppercase tracking-wider font-medium text-muted-foreground hover:text-foreground flex items-center gap-2 transition-colors"
        >
          <ArrowLeft size={14} /> Back to Dashboard
        </Link>
        <ThemeToggle />
      </div>

      <div className="flex-1 flex items-center justify-center">
        <div className="text-center space-y-5 max-w-md p-8 rounded-2xl border border-border/80 bg-card/40 backdrop-blur-sm">
          <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <LifeBuoy className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Help & Support</h1>
          <p className="text-sm text-muted-foreground font-light leading-relaxed">
            Need assistance with your accounts, budgets, or security? Our dedicated support team is here to help.
          </p>
          <div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/dashboard?tour=true"
                className="inline-flex items-center justify-center px-5 py-2.5 bg-primary text-primary-foreground rounded-xl text-xs font-semibold hover:bg-primary/90 transition-all hover-lift shadow-md shadow-primary/20 w-full sm:w-auto"
              >
                Launch App Tour & Tutorial →
              </Link>
              <a
                href="mailto:support@finspace.com"
                className="inline-flex items-center justify-center px-5 py-2.5 border border-border bg-background hover:bg-muted/50 rounded-xl text-xs font-medium transition-colors w-full sm:w-auto"
              >
                Contact Concierge Support
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
