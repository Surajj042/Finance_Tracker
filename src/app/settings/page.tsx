import React from "react";
import Link from "next/link";
import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { eq } from "drizzle-orm";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  Palette, CreditCard, Tag, LayoutDashboard, Bell, Shield, Link as LinkIcon, Download, ArrowRight, User, Sparkles, CheckCircle2, ShieldCheck, Zap
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

const settingsGroups = [
  {
    category: "Workspace & Interface",
    description: "Personalize visual aesthetics, layout ergonomics, and dashboard telemetry.",
    items: [
      {
        href: "/settings/appearance",
        title: "Appearance & Interface",
        description: "Configure dark/light themes, custom accent colors, compact density, and sidebar or top navbar navigation.",
        icon: Palette,
        badge: "Styling & Themes",
        color: "text-blue-500",
        bg: "bg-blue-500/10",
        border: "border-blue-500/20",
      },
      {
        href: "/settings/dashboard-preferences",
        title: "Dashboard Customization",
        description: "Choose your default landing tab, initial date filters, and reset customized widget grid layouts.",
        icon: LayoutDashboard,
        badge: "Widgets & Grid",
        color: "text-indigo-500",
        bg: "bg-indigo-500/10",
        border: "border-indigo-500/20",
      },
    ]
  },
  {
    category: "Financial Engine",
    description: "Configure ledger rules, currencies, budget categories, and banking links.",
    items: [
      {
        href: "/settings/financial-preferences",
        title: "Financial Preferences",
        description: "Set your primary ledger currency (USD, NPR, EUR, INR), number formatting style, decimal precision, and fiscal year start.",
        icon: CreditCard,
        badge: "Currencies & Formats",
        color: "text-emerald-500",
        bg: "bg-emerald-500/10",
        border: "border-emerald-500/20",
      },
      {
        href: "/settings/categories",
        title: "Categories Management",
        description: "Organize custom income streams, expense envelopes, color tags, and transaction grouping.",
        icon: Tag,
        badge: "Budgets & Tags",
        color: "text-amber-500",
        bg: "bg-amber-500/10",
        border: "border-amber-500/20",
      },
      {
        href: "/settings/connected-accounts",
        title: "Connected Accounts",
        description: "Link Open Banking financial institutions via Plaid and manage OAuth social login credentials.",
        icon: LinkIcon,
        badge: "Bank & OAuth Sync",
        color: "text-cyan-500",
        bg: "bg-cyan-500/10",
        border: "border-cyan-500/20",
      },
    ]
  },
  {
    category: "Security & Data Integrity",
    description: "Manage system notifications, session integrity, authentication, and backups.",
    items: [
      {
        href: "/settings/notifications",
        title: "Notifications & Alerts",
        description: "Configure threshold warning triggers, bill due reminders, goal achievements, and quiet hours.",
        icon: Bell,
        badge: "Alerts & Digests",
        color: "text-purple-500",
        bg: "bg-purple-500/10",
        border: "border-purple-500/20",
      },
      {
        href: "/settings/privacy-security",
        title: "Privacy & Security",
        description: "Update authentication password, terminate active remote sessions, and manage account lifecycle.",
        icon: Shield,
        badge: "Auth & Access",
        color: "text-rose-500",
        bg: "bg-rose-500/10",
        border: "border-rose-500/20",
      },
      {
        href: "/settings/data-export",
        title: "Data Vault & Export",
        description: "Download immutable ledger records in RFC-4180 CSV or download encrypted full-state JSON archives.",
        icon: Download,
        badge: "Archives & Backups",
        color: "text-teal-500",
        bg: "bg-teal-500/10",
        border: "border-teal-500/20",
      },
    ]
  }
];

export default async function SettingsHubPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const dbProfile = await db.query.profiles.findFirst({
    where: eq(profiles.id, user.id)
  });
  const preferences = (dbProfile?.preferences as Record<string, any>) || {};
  const activeCurrency = preferences.currency || "USD";
  const activeTheme = dbProfile?.themePreference || "System";

  return (
    <div className="space-y-8">
      {/* Luxury Hero Banner */}
      <div className="relative rounded-2xl border border-primary/25 bg-gradient-to-br from-card/90 via-card/50 to-primary/5 p-6 sm:p-8 backdrop-blur-xl shadow-xs overflow-hidden">
        <div className="absolute -right-12 -top-12 w-64 h-64 bg-primary/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -left-12 -bottom-12 w-48 h-48 bg-blue-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold">
              <Sparkles size={12} />
              <span>FinSpace Control Center</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Settings & Preferences
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Fine-tune your workspace ergonomics, multi-currency ledger engines, active notification channels, and security credentials.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <Link 
              href="/profile" 
              className={buttonVariants({ variant: "outline", size: "sm", className: "gap-2 bg-background/80 hover:bg-background border-border shadow-2xs" })}
            >
              <User size={14} className="text-primary" />
              <span>Go to User Profile</span>
            </Link>
          </div>
        </div>

        {/* Live System Status Badges */}
        <div className="relative z-10 mt-6 pt-5 border-t border-border/60 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5 font-medium">
            <ShieldCheck size={14} className="text-emerald-500" />
            <span>Vault: <span className="text-foreground">Encrypted & Healthy</span></span>
          </div>
          <span className="text-border hidden sm:inline">•</span>
          <div className="flex items-center gap-1.5 font-medium">
            <CreditCard size={14} className="text-primary" />
            <span>Base Currency: <span className="text-foreground font-semibold">{activeCurrency}</span></span>
          </div>
          <span className="text-border hidden sm:inline">•</span>
          <div className="flex items-center gap-1.5 font-medium">
            <Zap size={14} className="text-amber-500" />
            <span>Theme: <span className="text-foreground capitalize">{activeTheme}</span></span>
          </div>
        </div>
      </div>

      {/* Categorized Settings Cards Grid */}
      <div className="space-y-8">
        {settingsGroups.map((group) => (
          <div key={group.category} className="space-y-3">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                {group.category}
              </h2>
              <p className="text-xs text-muted-foreground/80 mt-0.5">
                {group.description}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <Link 
                    key={item.href} 
                    href={item.href}
                    className="group block focus-visible:outline-none"
                  >
                    <Card className="h-full bg-card/50 hover:bg-card border-border/80 hover:border-primary/50 transition-all duration-200 shadow-2xs hover:shadow-md hover:shadow-primary/5 flex flex-col justify-between">
                      <CardHeader className="pb-3">
                        <div className="flex items-center justify-between mb-2">
                          <div className={`p-2 rounded-xl ${item.bg} ${item.color} border ${item.border} group-hover:scale-105 transition-transform shadow-2xs`}>
                            <Icon size={18} />
                          </div>
                          <Badge variant="outline" className="text-[10px] uppercase tracking-wider border-border/80 bg-accent/40 font-semibold text-muted-foreground">
                            {item.badge}
                          </Badge>
                        </div>
                        <CardTitle className="text-base group-hover:text-primary transition-colors flex items-center justify-between">
                          <span>{item.title}</span>
                          <ArrowRight size={15} className="opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-primary shrink-0" />
                        </CardTitle>
                        <CardDescription className="text-xs leading-relaxed line-clamp-2">
                          {item.description}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="pt-0 text-xs font-medium text-primary flex items-center gap-1 group-hover:underline">
                        <span>Configure setting</span>
                        <ArrowRight size={11} className="transition-transform group-hover:translate-x-0.5" />
                      </CardContent>
                    </Card>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
