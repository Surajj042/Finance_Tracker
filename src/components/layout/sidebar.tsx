"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signout } from "@/app/auth/actions";
import { 
  Wallet, LayoutDashboard, ArrowRightLeft, Target, 
  PieChart, FileText, Settings, LogOut 
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden md:flex flex-col w-64 border-r border-border bg-card/30 shrink-0">
      <div className="p-6 flex items-center gap-2">
        <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center shadow-[0_0_15px_rgba(37,99,255,0.4)]">
          <Wallet className="w-4 h-4 text-white" />
        </div>
        <span className="font-semibold text-lg tracking-tight">FinSpace</span>
      </div>
      
      <div className="flex-1 px-4 py-6 flex flex-col gap-1 overflow-y-auto">
        <div className="text-xs font-medium text-muted-foreground uppercase tracking-widest px-2 mb-2">Menu</div>
        <NavButton href="/dashboard" icon={<LayoutDashboard size={18} />} label="Overview" isActive={pathname === "/dashboard"} />
        <NavButton href="/dashboard/transactions" icon={<ArrowRightLeft size={18} />} label="Transactions" isActive={pathname === "/dashboard/transactions"} />
        <NavButton href="/dashboard/budgets" icon={<PieChart size={18} />} label="Budgets" isActive={pathname === "/dashboard/budgets"} />
        <NavButton href="/dashboard/goals" icon={<Target size={18} />} label="Goals" isActive={pathname === "/dashboard/goals"} />
        <NavButton href="/dashboard/reports" icon={<FileText size={18} />} label="Reports" isActive={pathname === "/dashboard/reports"} />
        <NavButton href="/dashboard/accounts" icon={<Wallet size={18} />} label="Accounts" isActive={pathname === "/dashboard/accounts"} />
        
        <div className="mt-8 text-xs font-medium text-muted-foreground uppercase tracking-widest px-2 mb-2">General</div>
        <NavButton href="/dashboard/settings" icon={<Settings size={18} />} label="Settings" isActive={pathname === "/dashboard/settings"} />
      </div>
      
      <div className="p-4 border-t border-border">
        <div className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-accent transition-colors cursor-pointer">
          <Avatar className="h-9 w-9 border border-border">
            <AvatarImage src="/placeholder-avatar.jpg" />
            <AvatarFallback className="bg-primary/10 text-primary font-medium">JD</AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate">John Doe</p>
            <p className="text-xs text-muted-foreground truncate">Free Plan</p>
          </div>
          <form action={signout}>
            <button type="submit" className="text-muted-foreground hover:text-foreground">
              <LogOut size={16} />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}

function NavButton({ icon, label, href, isActive = false }: { icon: React.ReactNode, label: string, href: string, isActive?: boolean }) {
  return (
    <Link 
      href={href}
      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-300 w-full group ${
        isActive 
          ? "bg-primary/10 text-primary" 
          : "text-muted-foreground hover:bg-accent hover:text-foreground hover:translate-x-1"
      }`}
    >
      {icon}
      {label}
    </Link>
  );
}
