import React from "react";
import Link from "next/link";
import { getCurrentUser } from "@/utils/supabase/server";
import { ThemeToggle } from "@/components/theme-toggle";
import { ArrowLeft, Shield, Lock, CheckCircle2 } from "lucide-react";

export default async function PrivacyPolicyPage() {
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
              FinSpace Editorial
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Hero Header */}
      <main className="max-w-4xl mx-auto px-6 py-16 md:py-24 space-y-12">
        <div className="space-y-4 text-center md:text-left border-b border-border/60 pb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-primary/10 text-primary border border-primary/20">
            <Shield size={12} />
            <span>Institutional Trust & Privacy Charter</span>
          </div>
          <h1 className="text-3xl md:text-5xl font-serif font-normal tracking-tight text-foreground">
            Privacy Policy & Data Sovereign Guarantee
          </h1>
          <p className="text-muted-foreground text-sm md:text-base font-light max-w-2xl leading-relaxed">
            FinSpace is engineered under an uncompromising standard of data privacy. We treat personal wealth data with the discretion and security of a Swiss private vault.
          </p>
          <p className="text-xs text-muted-foreground font-mono">
            Effective Date: November 2026 • Document Version: 2.1 (Phase 5.5 / 6 NEPSE Hardening)
          </p>
        </div>

        {/* Content Sections */}
        <div className="prose prose-neutral dark:prose-invert max-w-none space-y-10 text-sm leading-relaxed text-muted-foreground font-light">
          <section className="space-y-3">
            <h2 className="text-xl font-medium text-foreground tracking-tight flex items-center gap-2">
              <Lock size={18} className="text-primary" />
              1. Our Foundational Data Covenant
            </h2>
            <p>
              FinSpace operates under a strict principle: <strong>your financial history belongs exclusively to you</strong>. We do not sell, rent, monetize, or broker personal wealth telemetry, ledger histories, account balances, or trading habits to advertisers, data brokers, or credit reporting agencies.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-medium text-foreground tracking-tight">
              2. Data We Collect and Store
            </h2>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong className="text-foreground">Authentication & Identity</strong>: Email address, encrypted authentication tokens managed via Supabase Auth SSR, and profile metadata (name, bio, phone, country). Profile avatars are stored safely in PostgreSQL tables to prevent JWT header bloat.
              </li>
              <li>
                <strong className="text-foreground">Ledger & Financial State</strong>: Account details, transaction history, categories, envelope budgets, and savings goals. Monetary values are strictly calculated in integer minor units (paisa / cents) to eliminate floating-point drift.
              </li>
              <li>
                <strong className="text-foreground">NEPSE Investment Portfolios</strong>: Stock holdings, share quantities, weighted average costs (WAC), buy/sell transactions, and custom watchlists.
              </li>
              <li>
                <strong className="text-foreground">Client Preferences</strong>: Theme modes, accent colors, compact density, and navigation placement stored in consolidated `finspace_ui_prefs` cookies to prevent HTTP 431 header overflow.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-medium text-foreground tracking-tight">
              3. ShareHub Nepal & Market Feeds Architecture
            </h2>
            <p>
              When delivering live Nepal Stock Exchange (NEPSE) market telemetry, indices, sub-indices, and listed company profiles:
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li>Stock prices and market breadth statistics are cached server-side (25–30 seconds during active trading hours, 5–10 minutes post-close) through our resilient dual-tier API gateway.</li>
              <li>No user portfolio holdings, personal transactions, or net-worth metrics are ever transmitted to ShareHub Nepal, Arthakendra, or external market data providers. All valuation math executes privately within your FinSpace session.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-medium text-foreground tracking-tight">
              4. Multi-Tenant Row Level Security (RLS)
            </h2>
            <p>
              Every database table—including accounts, ledger entries, portfolios, transactions, and snapshots—is fortified with PostgreSQL Row Level Security (`auth.uid() = user_id`). Even in multi-tenant environments, cross-tenant data leakage is cryptographically impossible at the query execution level.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-medium text-foreground tracking-tight">
              5. Data Portability & The Atomic Erasure Right
            </h2>
            <p>
              Under our data sovereignty policy:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-4">
              <div className="p-4 rounded-xl border border-border bg-card/40 space-y-2">
                <div className="flex items-center gap-2 text-foreground font-medium">
                  <CheckCircle2 size={16} className="text-emerald-500" />
                  <span>Sanitized Data Export</span>
                </div>
                <p className="text-xs">
                  Export complete transaction histories in RFC-4180 CSV format (with formula injection neutralization) or full JSON data archives directly from `/settings/data-export`.
                </p>
              </div>
              <div className="p-4 rounded-xl border border-border bg-card/40 space-y-2">
                <div className="flex items-center gap-2 text-foreground font-medium">
                  <CheckCircle2 size={16} className="text-destructive" />
                  <span>Atomic Account Erasure</span>
                </div>
                <p className="text-xs">
                  Users can execute permanent account deletion in `/settings/privacy-security`. All records across 10+ tables are purged simultaneously in an atomic transaction.
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-medium text-foreground tracking-tight">
              6. Contact Data Privacy Concierge
            </h2>
            <p>
              For legal inquiries, GDPR/CCPA data requests, or architectural verification, reach out to our privacy council at <a href="mailto:privacy@finspace.com" className="text-primary underline underline-offset-4 hover:opacity-80">privacy@finspace.com</a>.
            </p>
          </section>
        </div>

        {/* Footer info */}
        <div className="pt-12 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
          <p>© 2026 FinSpace Technologies Ltd. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <Link href="/terms" className="hover:text-foreground transition-colors">Terms of Service</Link>
            <Link href="/help" className="hover:text-foreground transition-colors">Support Concierge</Link>
          </div>
        </div>
      </main>
    </div>
  );
}

