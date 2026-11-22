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
  Palette, CreditCard, Tag, LayoutDashboard, Bell, Shield, Link as LinkIcon, Download, ArrowRight, User, Sparkles, ShieldCheck
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

const settingsGroups = [
  {
    category: "Workspace & Interface",
    description: "Personalize visual aesthetics, layout density, and dashboard telemetry.",
    items: [
      {
        href: "/settings/appearance",
        title: "Appearance & Interface",
        description: "Configure dark/light themes, custom accent colors, compact density, and navigation mode.",
        icon: Palette,
        badge: "Themes & Layout",
      },
      {
        href: "/settings/dashboard-preferences",
        title: "Dashboard Customization",
        description: "Choose your default landing tab, initial date filters, and reset customized widget arrangements.",
        icon: LayoutDashboard,
        badge: "Widgets & Grid",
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
        description: "Set your primary ledger currency (USD, NPR, EUR, INR), number formatting style, decimal precision, and fiscal year.",
        icon: CreditCard,
        badge: "Currencies & Formats",
      },
      {
        href: "/settings/categories",
        title: "Categories Management",
        description: "Organize custom income streams, expense envelopes, color tags, and transaction grouping.",
        icon: Tag,
        badge: "Envelopes & Tags",
      },
      {
        href: "/settings/connected-accounts",
        title: "Connected Accounts",
        description: "Link Open Banking financial institutions and manage OAuth social login credentials.",
        icon: LinkIcon,
        badge: "Bank & OAuth Sync",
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
      },
      {
        href: "/settings/privacy-security",
        title: "Privacy & Security",
        description: "Update authentication password, terminate active remote sessions, and manage account lifecycle.",
        icon: Shield,
        badge: "Auth & Access",
      },
      {
        href: "/settings/data-export",
        title: "Data Vault & Export",
        description: "Download immutable ledger records in RFC-4180 CSV or download encrypted full-state JSON archives.",
        icon: Download,
        badge: "Ledger Backups",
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
  const activeTheme = dbProfile?.themePreference || "system";

  return (
    <div className="space-y-8">
      {/* Standard FinSpace Page Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 shrink-0 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-1">
            Settings
          </h1>
          <p className="text-muted-foreground text-sm">
            Configure workspace appearance, financial preferences, security, and data backups.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link 
            href="/profile" 
            className={buttonVariants({ variant: "outline", size: "sm", className: "gap-2 cursor-pointer" })}
          >
            <User size={14} className="text-muted-foreground" />
            <span>User Profile</span>
          </Link>
        </div>
      </div>

      {/* System Status KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl bg-card border border-border flex flex-col justify-between hover-lift">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Sparkles size={15} className="text-primary" />
            <span className="text-xs uppercase tracking-wider font-medium">Interface Theme</span>
          </div>
          <p className="text-xl font-medium tracking-tight text-foreground mt-2 capitalize">{activeTheme}</p>
        </div>

        <div className="p-5 rounded-xl bg-card border border-border flex flex-col justify-between hover-lift">
          <div className="flex items-center gap-2 text-muted-foreground">
            <CreditCard size={15} className="text-primary" />
            <span className="text-xs uppercase tracking-wider font-medium">Base Currency</span>
          </div>
          <p className="text-xl font-medium tracking-tight text-foreground mt-2">{activeCurrency}</p>
        </div>

        <div className="p-5 rounded-xl bg-card border border-border flex flex-col justify-between hover-lift">
          <div className="flex items-center gap-2 text-muted-foreground">
            <ShieldCheck size={15} className="text-emerald-500" />
            <span className="text-xs uppercase tracking-wider font-medium">Security Vault</span>
          </div>
          <p className="text-xl font-medium tracking-tight text-foreground mt-2">Active & Protected</p>
        </div>
      </div>

      {/* Categorized Settings Cards Grid */}
      <div className="space-y-8">
        {settingsGroups.map((group) => (
          <div key={group.category} className="space-y-4">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {group.category}
              </h2>
              <p className="text-xs text-muted-foreground/80 mt-0.5">
                {group.description}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <Link 
                    key={item.href} 
                    href={item.href}
                    className="group block focus-visible:outline-none"
                  >
                    <Card className="h-full bg-card hover:bg-card/90 border-border hover:border-primary/50 transition-all hover-lift rounded-xl flex flex-col justify-between shadow-xs">
                      <CardHeader className="pb-3">
                        <div className="flex items-center justify-between mb-2">
                          <div className="p-2.5 rounded-lg bg-primary/10 text-primary border border-primary/20 group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                            <Icon size={18} />
                          </div>
                          <Badge variant="secondary" className="text-[10px] uppercase font-semibold text-muted-foreground">
                            {item.badge}
                          </Badge>
                        </div>
                        <CardTitle className="text-base font-medium group-hover:text-primary transition-colors flex items-center justify-between">
                          <span>{item.title}</span>
                          <ArrowRight size={15} className="opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all text-primary shrink-0" />
                        </CardTitle>
                        <CardDescription className="text-xs text-muted-foreground leading-relaxed line-clamp-2 mt-1">
                          {item.description}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="pt-0 text-xs font-medium text-primary flex items-center gap-1 group-hover:underline">
                        <span>Configure</span>
                        <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" />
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
