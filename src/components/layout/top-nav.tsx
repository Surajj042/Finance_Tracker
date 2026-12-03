"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ProfileDropdown } from "./ProfileDropdown";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { GlobalSearch } from "./global-search";
import { PrivacyToggle } from "./privacy-toggle";
import {
  LayoutDashboard, ArrowRightLeft, PieChart, Target, FileText, Wallet,
  ChevronDown, TrendingUp, Users, Sparkles
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePreferences } from "@/components/providers/preferences-provider";
import { resolveLandingPath } from "@/lib/landing";

interface TopNavProps {
  user?: any;
}

export const primaryNavItems = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/dashboard/investments", label: "Investments", icon: TrendingUp, exact: false },
  { href: "/dashboard/transactions", label: "Transactions", icon: ArrowRightLeft, exact: false },
  { href: "/dashboard/budgets", label: "Budgets", icon: PieChart, exact: false },
  { href: "/dashboard/goals", label: "Goals", icon: Target, exact: false },
  { href: "/dashboard/ious", label: "People & IOUs", icon: Users, exact: false },
  { href: "/dashboard/reports", label: "Reports", icon: FileText, exact: false },
  { href: "/dashboard/accounts", label: "Accounts", icon: Wallet, exact: false },
];

export function TopNav({ user }: TopNavProps) {
  const { preferences } = usePreferences();
  const homeHref = resolveLandingPath(preferences?.defaultLandingPage);
  const pathname = usePathname();

  const isItemActive = (href: string, exact: boolean) => {
    if (exact) {
      return pathname === href;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  // Secondary items for medium/tablet responsive collapse
  const secondaryItems = primaryNavItems.slice(4); // Reports, Accounts
  const isSecondaryActive = secondaryItems.some((item) => isItemActive(item.href, item.exact));

  return (
    <header className="hidden lg:block sticky top-0 z-40 w-full border-b border-border/80 bg-background/85 backdrop-blur-xl supports-backdrop-filter:bg-background/70 shrink-0">
      <div className="max-w-7xl 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-4">
        
        {/* Left Section: Brand Logo & Application Name */}
        <div className="flex items-center gap-6 shrink-0">
          <Link 
            href={homeHref} 
            className="flex items-center gap-2.5 hover:opacity-90 transition-opacity group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
          >
            <div className="relative">
              <Image 
                src="/brand/icon.svg" 
                alt="FinSpace Logo" 
                width={32} 
                height={32} 
                className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.35)] transition-transform duration-300 group-hover:scale-105" 
                priority
              />
            </div>
            <span className="font-semibold text-base sm:text-lg tracking-tight text-foreground leading-none">
              FinSpace
            </span>
          </Link>
        </div>

        {/* Center Section: Primary Navigation Links */}
        {/* Desktop (xl+ screens): All 6 items */}
        <nav className="hidden xl:flex items-center gap-1 text-sm font-medium">
          {primaryNavItems.map((item) => {
            const Icon = item.icon;
            const active = isItemActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                className={`relative flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs lg:text-sm font-medium transition-all duration-200 select-none ${
                  active
                    ? "bg-primary/10 text-primary font-semibold ring-1 ring-primary/20"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent/60"
                }`}
              >
                <Icon size={16} className={active ? "text-primary" : "text-muted-foreground transition-colors"} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Medium screens (lg to xl): 4 primary items + More dropdown */}
        <nav className="hidden lg:flex xl:hidden items-center gap-1 text-sm font-medium">
          {primaryNavItems.slice(0, 4).map((item) => {
            const Icon = item.icon;
            const active = isItemActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 select-none ${
                  active
                    ? "bg-primary/10 text-primary font-semibold ring-1 ring-primary/20"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent/60"
                }`}
              >
                <Icon size={15} className={active ? "text-primary" : "text-muted-foreground"} />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button 
                type="button"
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 cursor-pointer select-none ${
                  isSecondaryActive
                    ? "bg-primary/10 text-primary font-semibold ring-1 ring-primary/20"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent/60"
                }`}
              >
                <span>More</span>
                <ChevronDown size={14} className="opacity-70" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44 p-1">
              {secondaryItems.map((item) => {
                const Icon = item.icon;
                const active = isItemActive(item.href, item.exact);
                return (
                  <DropdownMenuItem
                    key={item.href}
                    render={<Link href={item.href} prefetch={true} />}
                    className={`flex items-center gap-2 px-2.5 py-2 text-xs rounded-md ${
                      active ? "bg-primary/10 text-primary font-semibold" : ""
                    }`}
                  >
                    <Icon size={15} className={active ? "text-primary" : "text-muted-foreground"} />
                    <span>{item.label}</span>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>

        {/* Right Section: Privacy, Search, Notifications, Theme, Profile & Mobile Hamburger */}
        <div className="flex items-center gap-1 sm:gap-2">
          {pathname !== "/dashboard/assistant" && (
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("finspace:open-ai-assistant"))}
              title="Ask FinSpace AI (⌘J)"
              aria-label="Open AI Assistant"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border/70 bg-card/60 text-primary hover:bg-accent transition-colors cursor-pointer"
            >
              <Sparkles size={16} />
            </button>
          )}

          {/* Privacy Mode Toggle */}
          <PrivacyToggle />

          {/* Global Search */}
          <GlobalSearch />

          {/* Notifications */}
          <NotificationDropdown />

          {/* Profile Dropdown with Theme Toggle */}
          <ProfileDropdown user={user} />
        </div>

      </div>
    </header>
  );
}
