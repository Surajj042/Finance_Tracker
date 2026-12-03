"use client";

import { CompactHeader } from "@/components/layout/compact-header";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { GlobalSearch } from "@/components/layout/global-search";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { PrivacyToggle } from "@/components/layout/privacy-toggle";
import { 
  Palette, LayoutDashboard, CreditCard, Tag, Bell, Shield, Link as LinkIcon, Download, SlidersHorizontal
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
    label: "General", 
    shortLabel: "General", 
    description: "Profile, theme, navigation, privacy, and currency defaults", 
    category: "workspace", 
    icon: SlidersHorizontal 
  },
  { 
    href: "/settings/appearance", 
    label: "Appearance", 
    shortLabel: "Appearance", 
    description: "Themes, accent palettes, compact density, & nav mode", 
    category: "workspace", 
    icon: Palette 
  },
  { 
    href: "/settings/dashboard-preferences", 
    label: "Dashboard", 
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
    label: "Categories", 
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
    label: "Notifications", 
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
  const activeTabRef = useRef<HTMLAnchorElement | null>(null);

  // Keep the active mobile tab visible in the horizontally scrolling strip.
  useEffect(() => {
    activeTabRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);

  return (
    <>
      {/* Compact header for phones/tablets and desktop sidebar mode. In desktop
          top-nav mode the global TopNav replaces it. */}
      <CompactHeader placement={navPlacement} className={`h-16 flex items-center justify-between px-4 md:px-8 border-b border-border max-lg:bg-background max-lg:backdrop-blur-none bg-background/80 backdrop-blur-md z-10 shrink-0 ${navPlacement === "top" ? "lg:hidden" : ""}`}>
          <div className="flex items-center gap-4">
            <div className="lg:hidden">
              <Image 
                src="/brand/icon.svg" 
                alt="FinSpace Logo" 
                width={32} 
                height={32} 
                className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)]" 
              />
            </div>
            <div className="flex items-center gap-2">
              <Link href="/settings" className="text-lg font-medium text-foreground hover:text-primary transition-colors max-lg:min-h-[44px] max-lg:inline-flex max-lg:items-center">
                Settings
              </Link>
              {currentTab.href !== "/settings" && (
                <>
                  <span className="text-muted-foreground/60 hidden sm:inline">•</span>
                  <span className="text-xs text-muted-foreground hidden sm:inline">{currentTab.label}</span>
                </>
              )}
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <div className="hidden min-[360px]:flex">
              <PrivacyToggle />
            </div>
            <GlobalSearch />
            <NotificationDropdown />
            <ProfileDropdown user={user} />
          </div>
      </CompactHeader>

      {/* Section navigation for phones/tablets/laptops (wider desktop shows the settings sidebar) */}
      <nav
        aria-label="Settings sections"
        className="xl:hidden border-b border-border bg-card px-3 sm:px-4 py-2 overflow-x-auto hide-scrollbar shrink-0 scroll-smooth"
      >
        <div className="flex items-center gap-1.5 w-max snap-x snap-mandatory">
          {settingsTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                prefetch={true}
                ref={isActive ? activeTabRef : undefined}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-2 px-3 py-2 max-xl:min-h-[44px] rounded-lg text-xs font-medium whitespace-nowrap snap-start transition-colors ${
                  isActive
                    ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                }`}
              >
                <Icon size={14} />
                <span>{tab.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
