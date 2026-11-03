"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { GlobalSearch } from "@/components/layout/global-search";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { 
  Palette, LayoutDashboard, CreditCard, Tag, Bell, Shield, Link as LinkIcon, Download, SlidersHorizontal, User, ChevronRight, Sparkles
} from "lucide-react";

export interface SettingsTabItem {
  href: string;
  label: string;
  shortLabel: string;
  description: string;
  category: "workspace" | "financial" | "security";
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

export const SETTINGS_CATEGORIES = [
  { id: "workspace", label: "Workspace & Look" },
  { id: "financial", label: "Financial Engine" },
  { id: "security", label: "Security & Data" },
] as const;

export const settingsTabs: SettingsTabItem[] = [
  { 
    href: "/settings", 
    label: "Settings Overview", 
    shortLabel: "Overview", 
    description: "System hub & workspace configuration index", 
    category: "workspace", 
    icon: SlidersHorizontal 
  },
  { 
    href: "/settings/appearance", 
    label: "Appearance & Interface", 
    shortLabel: "Appearance", 
    description: "Themes, accent palettes, compact density, & nav mode", 
    category: "workspace", 
    icon: Palette 
  },
  { 
    href: "/settings/dashboard-preferences", 
    label: "Dashboard Customization", 
    shortLabel: "Dashboard", 
    description: "Default landing views, date ranges, & widget order", 
    category: "workspace", 
    icon: LayoutDashboard 
  },
  { 
    href: "/settings/financial-preferences", 
    label: "Financial Preferences", 
    shortLabel: "Currencies", 
    description: "Base currency, number grouping, precision, & fiscal year", 
    category: "financial", 
    icon: CreditCard 
  },
  { 
    href: "/settings/categories", 
    label: "Categories Management", 
    shortLabel: "Categories", 
    description: "Custom budget envelopes, color tags, & income streams", 
    category: "financial", 
    icon: Tag 
  },
  { 
    href: "/settings/connected-accounts", 
    label: "Connected Accounts", 
    shortLabel: "Bank Sync", 
    description: "Open Banking synchronization & linked login providers", 
    category: "financial", 
    icon: LinkIcon 
  },
  { 
    href: "/settings/notifications", 
    label: "Notifications & Alerts", 
    shortLabel: "Notifications", 
    description: "In-app alerts, threshold warnings, bills, & quiet hours", 
    category: "security", 
    icon: Bell 
  },
  { 
    href: "/settings/privacy-security", 
    label: "Privacy & Security", 
    shortLabel: "Security", 
    description: "Passwords, active sessions, & account deletion", 
    category: "security", 
    icon: Shield 
  },
  { 
    href: "/settings/data-export", 
    label: "Data Vault & Export", 
    shortLabel: "Data Export", 
    description: "RFC-4180 CSV exports & full-state JSON ledger archives", 
    category: "security", 
    icon: Download 
  },
];

export function SettingsHeader({ user }: { user?: any }) {
  const { navPlacement } = useNavPlacement();
  const pathname = usePathname();

  const currentTab = settingsTabs.find((t) => t.href === pathname) || settingsTabs[0];

  return (
    <>
      {/* Sidebar Layout: Display standard top header bar with breadcrumbs */}
      {navPlacement === "side" && (
        <header className="h-16 flex items-center justify-between px-4 md:px-8 border-b border-border/80 bg-background/85 backdrop-blur-md z-10 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Link 
              href="/settings"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5"
            >
              <Sparkles size={14} className="text-primary" />
              <span>Settings</span>
            </Link>
            <ChevronRight size={14} className="text-muted-foreground/40 shrink-0" />
            <div className="flex items-center gap-2 truncate">
              <span className="text-sm font-semibold text-foreground truncate">{currentTab.label}</span>
              <span className="hidden lg:inline text-xs text-muted-foreground truncate border-l border-border/60 pl-2">
                {currentTab.description}
              </span>
            </div>
          </div>
          
          <div className="flex items-center gap-2.5">
            <Link 
              href="/profile" 
              className="text-xs font-medium text-muted-foreground hover:text-foreground hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border/70 hover:border-primary/40 bg-card/50 hover:bg-card shadow-2xs transition-all mr-1"
            >
              <User size={13} className="text-primary" />
              <span>User Profile</span>
            </Link>
            <GlobalSearch />
            <NotificationDropdown />
            <ProfileDropdown user={user} />
          </div>
        </header>
      )}

      {/* Mobile Settings Navigation Bar (visible on < md) */}
      <div className="md:hidden border-b border-border/80 bg-card/60 backdrop-blur-md px-3 py-2.5 overflow-x-auto hide-scrollbar shrink-0">
        <div className="flex items-center gap-1.5 w-max">
          {settingsTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                  isActive
                    ? "bg-primary text-primary-foreground font-semibold shadow-xs shadow-primary/25"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                }`}
              >
                <Icon size={13} />
                <span>{tab.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </>
  );
}
