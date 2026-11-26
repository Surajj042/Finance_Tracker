import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/utils/supabase/server";
import { ThemeToggle } from "@/components/theme-toggle";
import { PrivacyMobilePillBar, PrivacyToggle } from "@/components/layout/privacy-toggle";
import { ArrowLeft } from "lucide-react";
import { HelpClientView } from "@/components/help/help-client-view";

export const metadata: Metadata = {
  title: "Help & Support | FinSpace",
  description:
    "Find clear answers, explore step-by-step guides, or contact FinSpace concierge support.",
};

export default async function HelpPage() {
  const user = await getCurrentUser();
  const backHref = user ? "/dashboard" : "/";
  const backLabel = user ? "Back to Dashboard" : "Back to Home";

  const userPayload = user
    ? {
        id: user.id,
        email: user.email,
        name: user.user_metadata?.full_name,
      }
    : null;

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-primary/20">
      {/* Top Editorial Header */}
      <header className="sticky top-0 z-50 border-b border-border/80 bg-background/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link
            href={backHref}
            className="text-xs uppercase tracking-wider font-medium text-muted-foreground hover:text-foreground flex items-center gap-2 transition-colors group"
          >
            <ArrowLeft
              size={14}
              className="group-hover:-translate-x-0.5 transition-transform"
            />
            {backLabel}
          </Link>
          <div className="flex items-center gap-2 sm:gap-4">
            <Link
              href={user ? "/dashboard" : "/"}
              className="text-xs font-semibold tracking-widest text-primary uppercase hover:opacity-85 transition-opacity"
            >
              FinSpace
            </Link>
            <PrivacyToggle />
            <ThemeToggle />
          </div>
        </div>
      </header>
      <PrivacyMobilePillBar />

      {/* Main Content Area */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-16">
        <HelpClientView user={userPayload} />
      </main>
    </div>
  );
}
