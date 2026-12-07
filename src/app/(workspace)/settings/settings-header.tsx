"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { CompactHeader } from "@/components/layout/compact-header";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { GlobalSearch } from "@/components/layout/global-search";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { PrivacyToggle } from "@/components/layout/privacy-toggle";
import {
  Palette,
  LayoutDashboard,
  CreditCard,
  Tag,
  Bell,
  Shield,
  Link as LinkIcon,
  Download,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";

export interface SettingsTabItem {
  href: string;
  label: string;
  shortLabel: string;
  description: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

export const settingsTabs: SettingsTabItem[] = [
  {
    href: "/settings",
    label: "General",
    shortLabel: "General",
    description: "Manage your profile, workspace defaults, privacy controls, currency, and backups.",
    icon: SlidersHorizontal,
  },
  {
    href: "/settings/appearance",
    label: "Appearance",
    shortLabel: "Appearance",
    description: "Customize theme mode, accent palette, layout density, and navigation bar placement.",
    icon: Palette,
  },
  {
    href: "/settings/dashboard-preferences",
    label: "Dashboard",
    shortLabel: "Dashboard",
    description: "Configure default landing view, initial date range, account filter, and widget grid.",
    icon: LayoutDashboard,
  },
  {
    href: "/settings/financial-preferences",
    label: "Financial Preferences",
    shortLabel: "Currencies",
    description: "Set base currency, number grouping, decimal precision, budget cycle, and fiscal year.",
    icon: CreditCard,
  },
  {
    href: "/settings/categories",
    label: "Categories",
    shortLabel: "Categories",
    description: "Create and organize expense, income, and transfer categories across your ledger.",
    icon: Tag,
  },
  {
    href: "/settings/connected-accounts",
    label: "Connected Accounts",
    shortLabel: "Bank Sync",
    description: "Manage sign-in providers, Plaid bank synchronization, and linked financial accounts.",
    icon: LinkIcon,
  },
  {
    href: "/settings/ai",
    label: "AI & Models",
    shortLabel: "AI & Models",
    description: "Configure AI providers, encrypted API keys, per-task model routing, local models, and usage limits.",
    icon: Sparkles,
  },
  {
    href: "/settings/notifications",
    label: "Notifications",
    shortLabel: "Notifications",
    description: "Control in-app and email alerts for budgets, bills, large expenses, and quiet hours.",
    icon: Bell,
  },
  {
    href: "/settings/privacy-security",
    label: "Privacy & Security",
    shortLabel: "Security",
    description: "Manage balance masking, password, active browser sessions, and account deletion.",
    icon: Shield,
  },
  {
    href: "/settings/data-export",
    label: "Data & Export",
    shortLabel: "Data Export",
    description: "Download CSV transaction statements or a full JSON backup of your account.",
    icon: Download,
  },
];

export function SettingsHeader({ user }: { user?: any }) {
  const { navPlacement } = useNavPlacement();
  const pathname = usePathname();
  const currentTab = settingsTabs.find((t) => t.href === pathname) || settingsTabs[0];

  return (
    <CompactHeader
      placement={navPlacement}
      className={`h-16 flex items-center justify-between px-4 md:px-8 border-b border-border max-lg:bg-background max-lg:backdrop-blur-none bg-background/80 backdrop-blur-md z-10 shrink-0 ${
        navPlacement === "top" ? "lg:hidden" : ""
      }`}
    >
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
          <Link
            href="/settings"
            className="text-lg font-medium text-foreground hover:text-primary transition-colors max-lg:min-h-[44px] max-lg:inline-flex max-lg:items-center"
          >
            Settings
          </Link>
          {currentTab.href !== "/settings" && (
            <>
              <span className="text-muted-foreground/60 hidden sm:inline">•</span>
              <span className="text-xs text-muted-foreground hidden sm:inline">
                {currentTab.label}
              </span>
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
  );
}
