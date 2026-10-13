"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { 
  LayoutDashboard, ArrowRightLeft, PieChart, MoreHorizontal, Plus
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuickActions } from "@/components/layout/nav-shell";

export function MobileNav() {
  const { openAddTransaction } = useQuickActions();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-50">
      <nav className="h-20 bg-background/95 backdrop-blur-md border-t border-border flex items-center justify-between px-6 pb-safe">
        <MobileNavButton href="/dashboard" icon={<LayoutDashboard size={24} />} label="Overview" isActive={pathname === "/dashboard"} />
        <MobileNavButton href="/dashboard/transactions" icon={<ArrowRightLeft size={24} />} label="Activity" isActive={pathname === "/dashboard/transactions"} />
        
        <div className="relative -top-6">
          <Button 
            size="icon" 
            className="w-16 h-16 rounded-full shadow-[0_8px_30px_rgba(37,99,255,0.4)] bg-primary text-primary-foreground border-[6px] border-background cursor-pointer"
            onClick={openAddTransaction}
          >
            <Plus size={28} />
          </Button>
        </div>
        
        <MobileNavButton href="/dashboard/budgets" icon={<PieChart size={24} />} label="Budgets" isActive={pathname === "/dashboard/budgets"} />
        <MobileNavButton href="/profile" icon={<MoreHorizontal size={24} />} label="More" isActive={pathname.startsWith("/profile")} />
      </nav>
    </div>
  );
}

function MobileNavButton({ icon, label, href, isActive = false }: { icon: React.ReactNode, label: string, href: string, isActive?: boolean }) {
  return (
    <Link 
      href={href}
      className={`flex flex-col items-center justify-center gap-1 w-16 h-full transition-all duration-300 ${
        isActive 
          ? "text-primary -translate-y-1" 
          : "text-muted-foreground hover:text-foreground active:scale-95"
      }`}
    >
      {icon}
      <span className="text-[10px] font-medium">{label}</span>
    </Link>
  );
}
