"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { GlobalSearch } from "@/components/layout/global-search";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { 
  User, UserCheck, Palette, LayoutDashboard, CreditCard, Tag, Bell, Shield, Link as LinkIcon, Download
} from "lucide-react";

const profileTabs = [
  { href: "/profile", label: "Overview", icon: User },
  { href: "/profile/personal-information", label: "Personal Info", icon: UserCheck },
  { href: "/profile/appearance", label: "Appearance", icon: Palette },
  { href: "/profile/dashboard-preferences", label: "Dashboard", icon: LayoutDashboard },
  { href: "/profile/financial-preferences", label: "Financial", icon: CreditCard },
  { href: "/profile/categories", label: "Categories", icon: Tag },
  { href: "/profile/notifications", label: "Notifications", icon: Bell },
  { href: "/profile/privacy-security", label: "Security", icon: Shield },
  { href: "/profile/connected-accounts", label: "Accounts", icon: LinkIcon },
  { href: "/profile/data-export", label: "Export", icon: Download },
];

export function ProfileHeader({ user }: { user?: any }) {
  const { navPlacement } = useNavPlacement();
  const pathname = usePathname();

  const currentTab = profileTabs.find((t) => t.href === pathname) || profileTabs[0];

  return (
    <>
      {/* Sidebar Layout: Display standard top header bar matching other dashboard pages */}
      {navPlacement === "side" && (
        <header className="h-16 flex items-center justify-between px-4 md:px-8 border-b border-border bg-background/80 backdrop-blur-md z-10 shrink-0">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-medium text-foreground">Settings</h1>
            <span className="text-muted-foreground/60 hidden sm:inline">•</span>
            <span className="text-xs text-muted-foreground hidden sm:inline">{currentTab.label}</span>
          </div>
          <div className="flex items-center gap-2">
            <GlobalSearch />
            <NotificationDropdown />
            <ProfileDropdown user={user} />
          </div>
        </header>
      )}

      {/* Mobile Profile Navigation Bar (visible on < md regardless of layout) */}
      <div className="md:hidden border-b border-border bg-card/40 backdrop-blur-md px-4 py-2.5 overflow-x-auto hide-scrollbar shrink-0">
        <div className="flex items-center gap-1.5 w-max">
          {profileTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors shrink-0 whitespace-nowrap ${
                  isActive
                    ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                }`}
              >
                <Icon size={13} className={isActive ? "text-primary-foreground" : "text-muted-foreground"} />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </>
  );
}
