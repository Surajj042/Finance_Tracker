"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { ProfileHeader, profileTabs } from "./profile-header";
import { Settings, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function ProfileLayoutShell({ children, user }: { children: React.ReactNode; user?: any }) {
  const { navPlacement } = useNavPlacement();
  const pathname = usePathname();

  const renderSidebar = (extraClassName = "") => (
    <aside className={cn("w-full md:w-56 lg:w-60 border-r border-border shrink-0 hidden md:block py-6", extraClassName)}>
      <div className="sticky top-6 flex flex-col h-full justify-between">
        <div>
          <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider px-3 mb-2">
            Profile
          </div>
          <nav className="space-y-1">
            {profileTabs.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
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

        <div className="pt-6 border-t border-border/60 mt-6 px-1">
          <Link
            href="/settings"
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors group"
          >
            <Settings size={14} className="text-muted-foreground group-hover:text-primary transition-colors" />
            <span>App Settings</span>
            <ChevronRight size={13} className="ml-auto text-muted-foreground/50 group-hover:text-foreground" />
          </Link>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="flex-1 flex flex-col min-w-0 relative h-full overflow-hidden">
      <ProfileHeader user={user} />

      <div className="flex-1 overflow-y-auto w-full min-w-0">
        {navPlacement === "top" ? (
          <div className="max-w-7xl 2xl:max-w-[1600px] mx-auto w-full px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row min-h-full">
            {renderSidebar("pr-6 mr-2")}
            <main className="flex-1 min-w-0 py-6 px-0 md:px-8">
              <div className="w-full pb-24 md:pb-12">
                {children}
              </div>
            </main>
          </div>
        ) : (
          <div className="w-full flex flex-col md:flex-row min-h-full">
            {renderSidebar("px-4")}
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
