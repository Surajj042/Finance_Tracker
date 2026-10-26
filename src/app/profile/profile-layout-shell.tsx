"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { ProfileHeader } from "./profile-header";
import { 
  User, UserCheck, Palette, LayoutDashboard, CreditCard, Tag, Bell, Shield, Link as LinkIcon, Download 
} from "lucide-react";
import { cn } from "@/lib/utils";

const profileNavItems = [
  { href: "/profile", label: "Profile Overview", icon: User },
  { href: "/profile/personal-information", label: "Personal Information", icon: UserCheck },
  { href: "/profile/appearance", label: "Appearance", icon: Palette },
  { href: "/profile/dashboard-preferences", label: "Dashboard Preferences", icon: LayoutDashboard },
  { href: "/profile/financial-preferences", label: "Financial Preferences", icon: CreditCard },
  { href: "/profile/categories", label: "Categories", icon: Tag },
  { href: "/profile/notifications", label: "Notifications", icon: Bell },
  { href: "/profile/privacy-security", label: "Privacy & Security", icon: Shield },
  { href: "/profile/connected-accounts", label: "Connected Accounts", icon: LinkIcon },
  { href: "/profile/data-export", label: "Data & Export", icon: Download },
];

export function ProfileLayoutShell({ children, user }: { children: React.ReactNode; user?: any }) {
  const { navPlacement } = useNavPlacement();
  const pathname = usePathname();

  // Reusable Simple Sidebar Navigation Component
  const renderSimpleSidebar = (extraClassName = "") => (
    <aside className={cn("w-full md:w-60 lg:w-64 border-r border-border shrink-0 hidden md:block py-6", extraClassName)}>
      <div className="sticky top-6">
        <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider px-3 mb-2">
          Settings
        </div>
        <nav className="space-y-1">
          {profileNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all w-full group select-none",
                  isActive 
                    ? "bg-primary/10 text-primary font-semibold ring-1 ring-primary/20" 
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground hover:translate-x-0.5"
                )}
              >
                <Icon size={16} className={cn(isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground transition-colors")} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );

  return (
    <div className="flex-1 flex flex-col min-w-0 relative h-full overflow-hidden">
      <ProfileHeader user={user} />

      {/* Full-width scroll container: scrollbar is ALWAYS at the right edge of the monitor */}
      <div className="flex-1 overflow-y-auto w-full min-w-0">
        {navPlacement === "top" ? (
          /* Top Nav Mode: Contained inside "the zone" (max-w-7xl 2xl:max-w-[1600px]) */
          <div className="max-w-7xl 2xl:max-w-[1600px] mx-auto w-full px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row min-h-full">
            {renderSimpleSidebar("pr-6 mr-2")}
            <main className="flex-1 min-w-0 py-6 px-0 md:px-8">
              <div className="w-full pb-24 md:pb-12">
                {children}
              </div>
            </main>
          </div>
        ) : (
          /* Sidebar Mode: Constant layout, filling the main viewport */
          <div className="w-full flex flex-col md:flex-row min-h-full">
            {renderSimpleSidebar("px-4")}
            <main className="flex-1 min-w-0 py-6 px-4 md:px-8">
              <div className="w-full pb-24 md:pb-12">
                {children}
              </div>
            </main>
          </div>
        )}
      </div>
    </div>
  );
}
