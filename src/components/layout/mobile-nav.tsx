"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard, ArrowRightLeft, PieChart, MoreHorizontal, Plus,
  TrendingUp, FileText, Target, Wallet, Settings, ScanLine, HelpCircle, Users, Sparkles,
  Eye, EyeOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useQuickActions } from "@/components/layout/nav-shell";
import { usePrivacy } from "@/hooks/use-privacy";

// Destinations that don't fit the primary tab bar live in the "More" sheet
// so every page stays reachable on phones (bottom nav keeps ≤5 slots).
const MORE_LINKS = [
  { href: "/dashboard/ious", label: "People & IOUs", icon: Users },
  { href: "/dashboard/investments", label: "Investments", icon: TrendingUp },
  { href: "/dashboard/goals", label: "Goals", icon: Target },
  { href: "/dashboard/reports", label: "Reports", icon: FileText },
  { href: "/dashboard/accounts", label: "Accounts", icon: Wallet },
  { href: "/profile", label: "Profile", icon: Users },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/help", label: "Help & Support", icon: HelpCircle },
];

export function MobileNav() {
  const { openAddTransaction, openAddGoal } = useQuickActions();
  const { isPrivacyMode, togglePrivacyMode } = usePrivacy();
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);

  const isMoreActive = MORE_LINKS.some(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );

  const openScan = () => {
    setMoreOpen(false);
    router.push("/dashboard/transactions?scan=true");
  };

  return (
    <>
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-50">
        <nav
          aria-label="Primary navigation"
          className="bg-background border-t border-border shadow-[0_-6px_24px_-16px_rgba(0,0,0,0.35)]"
        >
          <div className="mx-auto flex w-full max-w-lg items-center justify-around gap-1.5 min-[360px]:gap-2 px-2 min-[360px]:px-3 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))]">
            <MobileNavButton href="/dashboard" icon={<LayoutDashboard size={24} />} label="Overview" isActive={pathname === "/dashboard"} />
            <MobileNavButton href="/dashboard/transactions" icon={<ArrowRightLeft size={24} />} label="Activity" isActive={pathname.startsWith("/dashboard/transactions")} />

            <div className="relative -top-5">
              <Button
                size="icon"
                aria-label="Add transaction"
                className="w-16 h-16 rounded-full shadow-[0_8px_30px_rgba(37,99,255,0.4)] bg-primary text-primary-foreground border-[6px] border-background cursor-pointer active:scale-95 transition-transform"
                onClick={openAddTransaction}
              >
                <Plus size={28} />
              </Button>
            </div>

            <MobileNavButton href="/dashboard/budgets" icon={<PieChart size={24} />} label="Budgets" isActive={pathname.startsWith("/dashboard/budgets")} />
            <MobileNavButton
              asButton
              icon={<MoreHorizontal size={24} />}
              label="More"
              isActive={isMoreActive}
              onClick={() => setMoreOpen(true)}
            />
          </div>
        </nav>
      </div>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="rounded-t-2xl max-h-[85dvh] overflow-y-auto hide-scrollbar px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]"
        >
          <SheetTitle className="text-sm uppercase tracking-wider text-muted-foreground px-1 mb-3">More</SheetTitle>

          {/* High-frequency quick actions, one thumb tap away */}
          <div className="grid grid-cols-2 gap-2 mb-4">
            <button
              type="button"
              onClick={openScan}
              className="flex items-center justify-center gap-2 rounded-xl border border-border bg-accent/40 py-3 text-sm font-medium text-foreground hover:bg-accent transition-colors cursor-pointer"
            >
              <ScanLine size={16} className="text-primary" /> Scan Receipt
            </button>
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                openAddGoal();
              }}
              className="flex items-center justify-center gap-2 rounded-xl border border-border bg-accent/40 py-3 text-sm font-medium text-foreground hover:bg-accent transition-colors cursor-pointer"
            >
              <Target size={16} className="text-primary" /> Add Goal
            </button>
              <button
                type="button"
                onClick={togglePrivacyMode}
                aria-pressed={isPrivacyMode}
                className="col-span-2 flex items-center justify-between gap-2 rounded-xl border border-border bg-accent/40 px-3 py-2.5 text-sm font-medium text-foreground hover:bg-accent transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  {isPrivacyMode ? <EyeOff size={16} className="text-primary" /> : <Eye size={16} className="text-primary" />}
                  Privacy mode
                </span>
                <span className="text-xs text-muted-foreground">{isPrivacyMode ? "On" : "Off"}</span>
              </button>
              {pathname !== "/dashboard/assistant" && (
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  window.dispatchEvent(new CustomEvent("finspace:open-ai-assistant"));
                }}
                className="col-span-2 flex items-center justify-center gap-2 rounded-xl border border-primary/25 bg-primary/10 py-3 text-sm font-medium text-primary hover:bg-primary/15 transition-colors cursor-pointer"
              >
                <Sparkles size={16} /> Ask FinSpace AI
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {MORE_LINKS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-3 text-sm font-medium transition-colors ${
                    active
                      ? "border-primary/30 bg-primary/10 text-primary"
                      : "border-border bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground"
                  }`}
                >
                  <Icon size={16} className={active ? "text-primary" : "text-muted-foreground"} />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function MobileNavButton({
  icon,
  label,
  href,
  isActive = false,
  asButton = false,
  onClick,
}: {
  icon: React.ReactNode,
  label: string,
  href?: string,
  isActive?: boolean,
  asButton?: boolean,
  onClick?: () => void,
}) {
  const className = `flex flex-col items-center justify-center gap-1 w-12 min-[360px]:w-14 sm:w-16 h-14 transition-all duration-300 cursor-pointer ${
    isActive
      ? "text-primary -translate-y-0.5"
      : "text-muted-foreground hover:text-foreground active:scale-95"
  }`;

  if (asButton) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className={className}
      >
        {icon}
        <span className="text-[11px] font-medium">{label}</span>
      </button>
    );
  }

  return (
    <Link
      href={href!}
      prefetch={true}
      aria-current={isActive ? "page" : undefined}
      className={className}
    >
      {icon}
      <span className="text-[11px] font-medium">{label}</span>
    </Link>
  );
}
