"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { signout } from "@/app/auth/actions";
import { 
  Wallet, LayoutDashboard, ArrowRightLeft, Target, 
  PieChart, FileText, Settings, LogOut 
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export function Sidebar({ user }: { user?: { user_metadata?: { full_name?: string; avatar_url?: string }; email?: string } | null }) {
  const pathname = usePathname();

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
    <aside className="hidden md:flex flex-col w-64 border-r border-border bg-card/30 shrink-0">
      <Link href="/dashboard" className="p-6 flex items-center gap-2 hover:opacity-80 transition-opacity">
        <Image src="/brand/icon.svg" alt="FinSpace Logo" width={32} height={32} className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)]" />
        <span className="font-semibold text-lg tracking-tight">FinSpace</span>
      </Link>
      
      <div className="flex-1 px-4 py-6 flex flex-col gap-1 overflow-y-auto">
        <div className="text-xs font-medium text-muted-foreground uppercase tracking-widest px-2 mb-2">Menu</div>
        <NavButton href="/dashboard" icon={<LayoutDashboard size={18} />} label="Overview" isActive={pathname === "/dashboard"} />
        <NavButton href="/dashboard/transactions" icon={<ArrowRightLeft size={18} />} label="Transactions" isActive={pathname === "/dashboard/transactions"} />
        <NavButton href="/dashboard/budgets" icon={<PieChart size={18} />} label="Budgets" isActive={pathname === "/dashboard/budgets"} />
        <NavButton href="/dashboard/goals" icon={<Target size={18} />} label="Goals" isActive={pathname === "/dashboard/goals"} />
        <NavButton href="/dashboard/reports" icon={<FileText size={18} />} label="Reports" isActive={pathname === "/dashboard/reports"} />
        <NavButton href="/dashboard/accounts" icon={<Wallet size={18} />} label="Accounts" isActive={pathname === "/dashboard/accounts"} />
        

      </div>
      
      <div className="p-4 border-t border-border">
        <div className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-accent transition-colors group">
          <Link href="/profile" className="flex items-center gap-3 flex-1 min-w-0">
            <Avatar className="h-9 w-9 border border-border group-hover:border-primary/50 transition-colors">
              <AvatarImage src={user?.user_metadata?.avatar_url} />
              <AvatarFallback className="bg-primary/10 text-primary font-medium">{getInitials(email, displayName)}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{displayName}</p>
              <p className="text-xs text-muted-foreground truncate">{email}</p>
            </div>
          </Link>
          <form action={signout}>
            <button type="submit" className="text-muted-foreground hover:text-foreground p-1">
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
