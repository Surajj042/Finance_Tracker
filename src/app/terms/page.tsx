import React from "react";
import Link from "next/link";
import { getCurrentUser } from "@/utils/supabase/server";
import { ThemeToggle } from "@/components/theme-toggle";
import { ArrowLeft, Scale, ShieldCheck, AlertCircle, FileCheck } from "lucide-react";

export default async function TermsOfServicePage() {
  const user = await getCurrentUser();
  const backHref = user ? "/dashboard" : "/";
  const backLabel = user ? "Back to Dashboard" : "Back to Home";

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-primary/20">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-50 border-b border-border/80 bg-background/80 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link
            href={backHref}
            className="text-xs uppercase tracking-wider font-medium text-muted-foreground hover:text-foreground flex items-center gap-2 transition-colors group"
          >
            <ArrowLeft size={14} className="group-hover:-translate-x-0.5 transition-transform" />
            {backLabel}
          </Link>
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold tracking-widest text-primary uppercase">
              FinSpace Legal
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Hero Header */}
      <main className="max-w-4xl mx-auto px-6 py-16 md:py-24 space-y-12">
        <div className="space-y-4 text-center md:text-left border-b border-border/60 pb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-primary/10 text-primary border border-primary/20">
            <Scale size={12} />
            <span>Terms of Service & Usage Governance</span>
          </div>
          <h1 className="text-3xl md:text-5xl font-serif font-normal tracking-tight text-foreground">
            Master Terms of Service
          </h1>
          <p className="text-muted-foreground text-sm md:text-base font-light max-w-2xl leading-relaxed">
            Please read these terms and conditions carefully before accessing or utilizing the FinSpace wealth management platform and NEPSE market intelligence tools.
          </p>
          <p className="text-xs text-muted-foreground font-mono">
            Last Revised: November 2026 • Legal Revision 3.0 (Securities & Ledger Rules)
          </p>
        </div>

        {/* Content Sections */}
        <div className="prose prose-neutral dark:prose-invert max-w-none space-y-10 text-sm leading-relaxed text-muted-foreground font-light">
          <section className="space-y-3">
            <h2 className="text-xl font-medium text-foreground tracking-tight flex items-center gap-2">
              <ShieldCheck size={18} className="text-primary" />
              1. Acceptance of Terms
            </h2>
            <p>
              By accessing, creating an account on, or interacting with FinSpace, you agree to be bound by these Terms of Service and all applicable laws and regulations. If you disagree with any portion of these terms, you are prohibited from using the platform.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-medium text-foreground tracking-tight">
              2. Platform Character & Non-Advisory Disclaimer
            </h2>
            <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 text-amber-900 dark:text-amber-200 text-xs flex gap-3 items-start">
              <AlertCircle size={18} className="text-amber-500 shrink-0 mt-0.5" />
              <div>
                <strong>Important Securities & Tax Notice</strong>: FinSpace provides portfolio bookkeeping, double-entry tracking, and informational Nepal Stock Exchange (NEPSE) market data feeds via ShareHub Nepal. FinSpace is <em>not</em> a registered broker-dealer, investment advisor, SEBON-registered merchant banker, or certified public accountant. All calculations—including Weighted Average Cost (WAC), capital gains estimations, and SEBON fees—are for informational and personal ledger tracking purposes only.
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-medium text-foreground tracking-tight">
              3. User Account Security & Integrity
            </h2>
            <p>
              When establishing an account on FinSpace:
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li>You are responsible for maintaining the confidentiality of your credentials and multi-factor authentications.</li>
              <li>You agree not to bypass, probe, reverse-engineer, or compromise PostgreSQL Row Level Security policies or rate limiters.</li>
              <li>You may sign out of all other active browser sessions at any time via `/profile/privacy-security`.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-medium text-foreground tracking-tight">
              4. Ledger Accuracy & Minor Units Protocol
            </h2>
            <p>
              FinSpace processes financial transactions strictly using integer minor units (paisa and cents) to prevent computational rounding errors. Users acknowledge that:
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li>Transaction imports via CSV must adhere to RFC-4180 parsing specifications.</li>
              <li>Formula injection strings (e.g. starting with `=`, `+`, `-`, `@`) will be sanitized to protect desktop spreadsheet software.</li>
              <li>Double-entry transfers automatically adjust balances between linked accounts.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-medium text-foreground tracking-tight">
              5. Intellectual Property & Brand Rights
            </h2>
            <p>
              All user interface designs, custom widgets, styling tokens, and the FinSpace mark are the intellectual property of FinSpace Technologies Ltd. All company logos served through Arthakendra CDN belong to their respective corporate entities.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-medium text-foreground tracking-tight">
              6. Termination & Account Deletion
            </h2>
            <p>
              You retain the absolute right to terminate your account at any time. Triggering "Delete Account" executes an instantaneous, atomic purge of your profile, ledger, portfolios, and widget configurations.
            </p>
          </section>
        </div>

        {/* Footer info */}
        <div className="pt-12 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <p>© 2026 FinSpace Technologies Ltd. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <Link href="/privacy" className="hover:text-foreground transition-colors">Privacy Policy</Link>
            <Link href="/help" className="hover:text-foreground transition-colors">Contact Support</Link>
          </div>
        </div>
      </main>
    </div>
  );
}

