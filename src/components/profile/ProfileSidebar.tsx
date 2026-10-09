"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { 
  User, 
  Settings, 
  Palette, 
  LayoutDashboard, 
  CreditCard, 
  Bell, 
  Shield, 
  Link as LinkIcon, 
  Download,
  Tag 
} from "lucide-react";
import { cn } from "@/lib/utils";

const profileNavItems = [
  { href: "/profile", label: "Profile Overview", icon: User },
  { href: "/profile/personal-information", label: "Personal Information", icon: Settings },
  { href: "/profile/appearance", label: "Appearance", icon: Palette },
  { href: "/profile/dashboard-preferences", label: "Dashboard Preferences", icon: LayoutDashboard },
  { href: "/profile/financial-preferences", label: "Financial Preferences", icon: CreditCard },
  { href: "/profile/categories", label: "Categories", icon: Tag },
  { href: "/profile/notifications", label: "Notifications", icon: Bell },
  { href: "/profile/privacy-security", label: "Privacy & Security", icon: Shield },
  { href: "/profile/connected-accounts", label: "Connected Accounts", icon: LinkIcon },
  { href: "/profile/data-export", label: "Data & Export", icon: Download },
];

export function ProfileSidebar() {
  const pathname = usePathname();

  return (
    <div className="w-full md:w-64 border-r border-border bg-card/10 overflow-y-auto hidden md:block shrink-0">
      <nav className="p-4 space-y-1">
        {profileNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-300 w-full group",
                isActive 
                  ? "bg-primary text-primary-foreground shadow-md" 
                  : "text-muted-foreground hover:bg-accent hover:text-foreground hover:translate-x-1"
              )}
            >
              <Icon size={18} className={cn(isActive ? "text-primary-foreground" : "text-muted-foreground group-hover:text-foreground")} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
