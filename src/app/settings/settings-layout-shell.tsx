"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { SettingsHeader, settingsTabs, SETTINGS_CATEGORIES } from "./settings-header";
import { User, ChevronRight, Search, Sparkles } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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

  const userName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || "FinSpace User";
  const userInitials = userName.slice(0, 2).toUpperCase();
  const avatarUrl = user?.user_metadata?.avatar_url;

  const renderSidebar = (extraClassName = "") => (
    <aside className={cn("w-full md:w-64 lg:w-72 border-r border-border/70 shrink-0 hidden md:block py-6 pr-4", extraClassName)}>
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
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-accent/40 border border-border/70 rounded-lg placeholder:text-muted-foreground/60 focus:outline-hidden focus:ring-1 focus:ring-primary focus:bg-background transition-all"
            />
          </div>

          {/* Grouped Navigation Links */}
          <div className="space-y-4 overflow-y-auto max-h-[calc(100vh-14rem)] pr-1 hide-scrollbar">
            {SETTINGS_CATEGORIES.map((cat) => {
              const catTabs = filteredTabs.filter((t) => t.category === cat.id);
              if (catTabs.length === 0) return null;

              return (
                <div key={cat.id} className="space-y-1">
                  <div className="px-3 py-1 text-[10px] font-bold text-muted-foreground/70 uppercase tracking-widest flex items-center justify-between">
                    <span>{cat.label}</span>
                    <span className="text-[9px] font-mono opacity-50">{catTabs.length}</span>
                  </div>

                  <nav className="space-y-0.5">
                    {catTabs.map((item) => {
                      const Icon = item.icon;
                      const isActive = pathname === item.href;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={cn(
                            "flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all w-full group relative select-none",
                            isActive 
                              ? "bg-primary/10 text-primary font-semibold border border-primary/25 shadow-2xs" 
                              : "text-muted-foreground hover:bg-accent/60 hover:text-foreground hover:translate-x-0.5"
                          )}
                        >
                          {isActive && (
                            <span className="absolute left-0 top-2 bottom-2 w-1 bg-primary rounded-r-full" />
                          )}
                          <div className={cn(
                            "p-1.5 rounded-lg transition-colors shrink-0",
                            isActive 
                              ? "bg-primary text-primary-foreground shadow-2xs shadow-primary/30" 
                              : "bg-muted/60 text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary"
                          )}>
                            <Icon size={14} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate leading-tight">{item.shortLabel}</p>
                            <p className={cn(
                              "text-[10px] truncate leading-tight mt-0.5",
                              isActive ? "text-primary/70" : "text-muted-foreground/60"
                            )}>
                              {item.label}
                            </p>
                          </div>
                          {isActive && (
                            <ChevronRight size={13} className="text-primary/60 shrink-0 ml-auto" />
                          )}
                        </Link>
                      );
                    })}
                  </nav>
                </div>
              );
            })}
          </div>
        </div>

        {/* Profile Card Footer in Settings Sidebar */}
        <div className="pt-3 border-t border-border/70 px-1 mt-auto">
          <Link
            href="/profile"
            className="flex items-center gap-3 p-2.5 rounded-xl border border-border/60 bg-card/40 hover:bg-card hover:border-primary/40 transition-all group shadow-2xs"
          >
            <Avatar className="w-8 h-8 rounded-lg border border-border shrink-0">
              {avatarUrl && <AvatarImage src={avatarUrl} alt={userName} />}
              <AvatarFallback className="text-[11px] font-semibold bg-primary/15 text-primary rounded-lg">
                {userInitials}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-foreground truncate group-hover:text-primary transition-colors">
                {userName}
              </p>
              <p className="text-[10px] text-muted-foreground truncate">
                View & Edit Profile
              </p>
            </div>
            <div className="p-1 rounded-md bg-muted/60 text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary transition-colors">
              <User size={13} />
            </div>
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
              <div className="w-full pb-24 md:pb-12 max-w-4xl 2xl:max-w-5xl mx-auto">
                {children}
              </div>
            </main>
          </div>
        ) : (
          <div className="w-full flex flex-col md:flex-row min-h-full">
            {renderSidebar("pl-6 pr-4")}
            <main className="flex-1 min-w-0 py-6 px-4 md:px-8">
              <div className="w-full pb-24 md:pb-12 max-w-4xl 2xl:max-w-5xl">
                {children}
              </div>
            </main>
          </div>
        )}
      </div>
    </div>
  );
}
