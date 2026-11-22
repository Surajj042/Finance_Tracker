"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { SettingsHeader, settingsTabs, SETTINGS_CATEGORIES } from "./settings-header";
import { User, ChevronRight, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export function SettingsLayoutShell({ children, user }: { children: React.ReactNode; user?: any }) {
  const { navPlacement } = useNavPlacement();
  const pathname = usePathname();
  const [searchQuery, setSearchQuery] = useState("");

  const filteredTabs = useMemo(() => {
    if (!searchQuery.trim()) return settingsTabs;
    const q = searchQuery.toLowerCase();
    return settingsTabs.filter(
      (t) => t.label.toLowerCase().includes(q) || t.description.toLowerCase().includes(q) || t.shortLabel.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const renderSidebar = (extraClassName = "") => (
    <aside className={cn("w-full md:w-56 lg:w-60 border-r border-border shrink-0 hidden md:block py-6", extraClassName)}>
      <div className="sticky top-6 flex flex-col h-[calc(100vh-6.5rem)] justify-between">
        <div className="space-y-4">
          {/* Quick Settings Search Filter */}
          <div className="relative px-1">
            <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground/60 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search settings..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-accent/40 border border-border rounded-lg placeholder:text-muted-foreground/60 focus:outline-hidden focus:ring-1 focus:ring-primary focus:bg-background transition-all"
            />
          </div>

          {/* Grouped Navigation Links */}
          <div className="space-y-4 overflow-y-auto max-h-[calc(100vh-14rem)] pr-1 hide-scrollbar">
            {SETTINGS_CATEGORIES.map((cat) => {
              const catTabs = filteredTabs.filter((t) => t.category === cat.id);
              if (catTabs.length === 0) return null;

              return (
                <div key={cat.id} className="space-y-1">
                  <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider px-3 mb-1">
                    {cat.label}
                  </div>

                  <nav className="space-y-0.5">
                    {catTabs.map((item) => {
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
              );
            })}
          </div>
        </div>

        {/* Clean Link to User Profile */}
        <div className="pt-6 border-t border-border mt-6 px-1">
          <Link
            href="/profile"
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors group"
          >
            <User size={14} className="text-muted-foreground group-hover:text-primary transition-colors" />
            <span>User Profile</span>
            <ChevronRight size={13} className="ml-auto text-muted-foreground/50 group-hover:text-foreground" />
          </Link>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="flex-1 flex flex-col min-w-0 relative h-full overflow-hidden bg-background">
      <SettingsHeader user={user} />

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
