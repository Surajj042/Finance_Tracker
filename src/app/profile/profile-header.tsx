"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { GlobalSearch } from "@/components/layout/global-search";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { User, UserCheck, Settings } from "lucide-react";

export const profileTabs = [
  { href: "/profile", label: "Overview", icon: User },
  { href: "/profile/personal-information", label: "Personal Info", icon: UserCheck },
];

export function ProfileHeader({ user }: { user?: any }) {
  const { navPlacement } = useNavPlacement();
  const pathname = usePathname();

  const currentTab = profileTabs.find((t) => t.href === pathname) || profileTabs[0];

  return (
    <>
      {/* Sidebar Layout: Display standard top header bar */}
      {navPlacement === "side" && (
        <header className="h-16 flex items-center justify-between px-4 md:px-8 border-b border-border max-md:bg-background max-md:backdrop-blur-none bg-background/80 backdrop-blur-md z-10 shrink-0">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-medium text-foreground">Profile</h1>
            <span className="text-muted-foreground/60 hidden sm:inline">•</span>
            <span className="text-xs text-muted-foreground hidden sm:inline">{currentTab.label}</span>
          </div>
          <div className="flex items-center gap-2">
            <Link 
              href="/settings" 
              className="text-xs font-medium text-muted-foreground hover:text-foreground hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border/60 hover:bg-accent transition-colors mr-1"
            >
              <Settings size={14} />
              <span>Settings</span>
            </Link>
            <GlobalSearch />
            <NotificationDropdown />
            <ProfileDropdown user={user} />
          </div>
        </header>
      )}

      {/* Mobile Profile Navigation Bar (visible on < md) */}
      <div className="lg:hidden border-b border-border bg-card px-4 py-2.5 overflow-x-auto hide-scrollbar shrink-0">
        <div className="flex items-center gap-1.5 w-max">
          {profileTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                prefetch={true}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                }`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
              </Link>
            );
          })}
          <Link
            href="/settings"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:bg-accent/60 hover:text-foreground whitespace-nowrap"
          >
            <Settings size={14} />
            <span>Settings →</span>
          </Link>
        </div>
      </div>
    </>
  );
}
