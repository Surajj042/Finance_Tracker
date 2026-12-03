"use client";

import React, { useState, useEffect, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { signout } from "@/app/auth/actions";
import { 
  Wallet, LayoutDashboard, ArrowRightLeft, Target, 
  PieChart, FileText, LogOut, Plus, PanelLeftClose, PanelLeftOpen,
  TrendingUp, Settings, HelpCircle, Users, Sparkles
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "cn";
import { useQuickActions } from "@/components/layout/nav-shell";
import { usePreferences } from "@/components/providers/preferences-provider";
import { resolveLandingPath } from "@/lib/landing";

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

export function Sidebar({ user }: { user?: { user_metadata?: { full_name?: string; avatar_url?: string }; email?: string } | null }) {
  const pathname = usePathname();
  const { openAddTransaction } = useQuickActions();
  const { preferences } = usePreferences();
  const homeHref = resolveLandingPath(preferences?.defaultLandingPage);
  const isSettingsPage = pathname.startsWith('/settings');

  const [overrideCollapsed, setOverrideCollapsed] = useState<boolean | null>(null);
  const prevIsSettingsRef = useRef(isSettingsPage);

  useEffect(() => {
    if (prevIsSettingsRef.current !== isSettingsPage) {
      setOverrideCollapsed(null);
      prevIsSettingsRef.current = isSettingsPage;
    }
  }, [isSettingsPage]);

  const storedCollapsed = useSyncExternalStore(
    subscribeStorage,
    () => {
      try {
        return localStorage.getItem("finspace_sidebar_collapsed") === "true";
      } catch {
        return false;
      }
    },
    () => false
  );
  // On settings/profile, default to collapsed so the secondary nav has room,
  // but allow the user to explicitly expand or collapse it.
  const defaultCollapsed = isSettingsPage ? true : storedCollapsed;
  const isCollapsed = overrideCollapsed !== null ? overrideCollapsed : defaultCollapsed;

  const toggleCollapsed = () => {
    const next = !isCollapsed;
    setOverrideCollapsed(next);
    if (!isSettingsPage) {
      try {
        localStorage.setItem("finspace_sidebar_collapsed", String(next));
      } catch {}
    }
  };

  const isItemActive = (href: string, exact: boolean = false) => {
    if (exact) {
      return pathname === href;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const getInitials = (email?: string, name?: string) => {
    if (name) {
      return name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
    }
    if (email) {
      return email[0].toUpperCase();
    }
    return 'U';
  };

  const displayName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'User';
  const email = user?.email || '';

  return (
    <aside 
      className={cn(
        "hidden lg:flex h-full min-h-0 flex-col overflow-hidden border-r border-border bg-card/30 shrink-0 select-none transition-all duration-300 ease-in-out",
        isCollapsed ? "w-[68px]" : "w-64"
      )}
    >
      {/* Brand Header & Toggle */}
      <div 
        className={cn(
          "border-b border-border/60 transition-all duration-200",
          isCollapsed 
            ? "py-3 px-2 flex flex-col items-center gap-2.5" 
            : "p-4 flex items-center justify-between"
        )}
      >
        <Link 
          href={homeHref} 
          className="flex items-center gap-2.5 hover:opacity-85 transition-opacity group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg min-w-0"
          title="FinSpace"
        >
          <Image 
            src="/brand/icon.svg" 
            alt="FinSpace Logo" 
            width={32} 
            height={32} 
            className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)] transition-transform duration-300 group-hover:scale-105 shrink-0" 
            priority
          />
          {!isCollapsed && (
            <span className="font-semibold text-base tracking-tight leading-none text-foreground truncate">FinSpace</span>
          )}
        </Link>

        <button
          type="button"
          onClick={toggleCollapsed}
          className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors cursor-pointer shrink-0"
          title={isCollapsed ? "Show letters (Expand sidebar)" : "Hide letters (Collapse sidebar)"}
          aria-label={isCollapsed ? "Show letters" : "Hide letters"}
        >
          {isCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>
      </div>

      {/* Navigation Links */}
      <div 
        className={cn(
          "flex-1 min-h-0 py-3 flex flex-col gap-1 overflow-y-auto hide-scrollbar transition-all",
          isCollapsed ? "px-2" : "px-3"
        )}
      >
        {!isCollapsed && (
          <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider px-2 mb-1.5">
            Menu
          </div>
        )}

        <NavButton href="/dashboard" icon={<LayoutDashboard size={18} />} label="Overview" isActive={isItemActive("/dashboard", true)} isCollapsed={isCollapsed} />
        <NavButton href="/dashboard/investments" icon={<TrendingUp size={18} />} label="Investments" isActive={isItemActive("/dashboard/investments")} isCollapsed={isCollapsed} />
        <NavButton href="/dashboard/transactions" icon={<ArrowRightLeft size={18} />} label="Transactions" isActive={isItemActive("/dashboard/transactions")} isCollapsed={isCollapsed} />
        <NavButton href="/dashboard/budgets" icon={<PieChart size={18} />} label="Budgets" isActive={isItemActive("/dashboard/budgets")} isCollapsed={isCollapsed} />
        <NavButton href="/dashboard/goals" icon={<Target size={18} />} label="Goals" isActive={isItemActive("/dashboard/goals")} isCollapsed={isCollapsed} />
        <NavButton href="/dashboard/ious" icon={<Users size={18} />} label="People & IOUs" isActive={isItemActive("/dashboard/ious")} isCollapsed={isCollapsed} />
        <NavButton href="/dashboard/reports" icon={<FileText size={18} />} label="Reports" isActive={isItemActive("/dashboard/reports")} isCollapsed={isCollapsed} />
        <NavButton href="/dashboard/accounts" icon={<Wallet size={18} />} label="Accounts" isActive={isItemActive("/dashboard/accounts")} isCollapsed={isCollapsed} />
        <NavButton href="/settings" icon={<Settings size={18} />} label="Settings" isActive={isItemActive("/settings")} isCollapsed={isCollapsed} />
        <NavButton href="/help" icon={<HelpCircle size={18} />} label="Help & Support" isActive={isItemActive("/help")} isCollapsed={isCollapsed} />

        {/* Quick Actions: AI Assistant & Add Transaction */}
        <div className={cn("mt-auto pt-3 border-t border-border/50 space-y-2", isCollapsed && "flex flex-col items-center")}>
          {pathname !== "/dashboard/assistant" && (
            <Button
              type="button"
              variant="outline"
              onClick={() => window.dispatchEvent(new CustomEvent("finspace:open-ai-assistant"))}
              title="Ask FinSpace AI (⌘J)"
              aria-label={isCollapsed ? "Ask AI Assistant" : undefined}
              size={isCollapsed ? "icon-lg" : "default"}
              className={cn(
                "cursor-pointer border-border/80 hover:bg-accent/60",
                isCollapsed ? "mx-auto" : "w-full justify-between"
              )}
            >
              <span className="flex items-center">
                <Sparkles size={15} className={cn("shrink-0 text-primary", !isCollapsed && "mr-2")} />
                {!isCollapsed && <span>Ask AI</span>}
              </span>
              {!isCollapsed && (
                <kbd className="text-[10px] font-mono text-muted-foreground bg-muted px-1.5 py-0.5 rounded">⌘J</kbd>
              )}
            </Button>
          )}
          <Button
            type="button"
            onClick={openAddTransaction}
            title="Add Transaction"
            aria-label={isCollapsed ? "Add Transaction" : undefined}
            size={isCollapsed ? "icon-lg" : "default"}
            className={cn(
              "bg-primary text-primary-foreground shadow-[0_0_15px_rgba(37,99,255,0.25)] hover:shadow-[0_0_20px_rgba(37,99,255,0.4)] transition-all cursor-pointer",
              isCollapsed ? "mx-auto" : "w-full"
            )}
          >
            <Plus size={16} className={cn("shrink-0", !isCollapsed && "mr-2")} />
            {!isCollapsed && <span>Add Transaction</span>}
          </Button>
        </div>
      </div>
      
      {/* Bottom Profile & Utilities */}
      <div 
        className={cn(
          "border-t border-border/80 bg-card/20 transition-all",
          isCollapsed ? "py-3 px-2 flex flex-col items-center" : "p-3"
        )}
      >
        {isCollapsed ? (
          <div className="flex flex-col items-center gap-2.5 w-full">
            <Link 
              href="/profile" 
              title={`${displayName} (${email})`}
              className="flex items-center justify-center size-9 rounded-full hover:ring-2 hover:ring-primary/40 transition-all"
            >
              <Avatar className="size-8 border border-border shrink-0">
                <AvatarImage src={user?.user_metadata?.avatar_url} />
                <AvatarFallback className="bg-primary/10 text-primary font-medium text-xs">
                  {getInitials(email, displayName)}
                </AvatarFallback>
              </Avatar>
            </Link>
            <form action={signout} className="flex items-center justify-center w-full">
              <button 
                type="submit" 
                className="flex items-center justify-center size-8 text-muted-foreground hover:text-foreground rounded-lg hover:bg-accent cursor-pointer transition-colors" 
                title="Sign out" 
                aria-label="Sign out"
              >
                <LogOut size={16} />
              </button>
            </form>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 px-1.5 py-1 rounded-lg hover:bg-accent/50 transition-colors">
            <Link href="/profile" className="flex items-center gap-2.5 flex-1 min-w-0 group" title="View Profile">
              <Avatar className="h-8 w-8 border border-border group-hover:border-primary/50 transition-colors shrink-0">
                <AvatarImage src={user?.user_metadata?.avatar_url} />
                <AvatarFallback className="bg-primary/10 text-primary font-medium text-xs">
                  {getInitials(email, displayName)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold truncate text-foreground leading-tight">{displayName}</p>
                <p className="text-[10px] text-muted-foreground truncate leading-tight mt-0.5">{email}</p>
              </div>
            </Link>

            <form action={signout} className="shrink-0 flex items-center justify-center">
              <button 
                type="submit" 
                className="flex items-center justify-center size-8 text-muted-foreground hover:text-foreground rounded-md hover:bg-accent cursor-pointer transition-colors" 
                title="Sign out" 
                aria-label="Sign out"
              >
                <LogOut size={15} />
              </button>
            </form>
          </div>
        )}
      </div>
    </aside>
  );
}

function NavButton({ 
  icon, 
  label, 
  href, 
  isActive = false, 
  isCollapsed = false,
  onClick
}: { 
  icon: React.ReactNode, 
  label: string, 
  href: string, 
  isActive?: boolean, 
  isCollapsed?: boolean,
  onClick?: (e: React.MouseEvent) => void
}) {
  return (
    <Link 
      href={href}
      prefetch={true}
      onClick={onClick}
      title={isCollapsed ? label : undefined}
      className={cn(
        "flex items-center rounded-lg text-sm font-medium transition-all duration-200 group",
        isCollapsed 
          ? "justify-center size-10 mx-auto" 
          : "gap-3 px-3 py-2 w-full",
        isActive 
          ? "bg-primary/10 text-primary font-semibold ring-1 ring-primary/20" 
          : "text-muted-foreground hover:bg-accent/60 hover:text-foreground" + (!isCollapsed ? " hover:translate-x-0.5" : "")
      )}
    >
      <span className={cn(
        "shrink-0 flex items-center justify-center",
        isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground transition-colors"
      )}>
        {icon}
      </span>
      {!isCollapsed && <span className="truncate">{label}</span>}
    </Link>
  );
}
