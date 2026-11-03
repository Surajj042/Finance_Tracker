"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { User, UserCheck, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

const profileNavItems = [
  { href: "/profile", label: "Profile Overview", icon: User },
  { href: "/profile/personal-information", label: "Personal Information", icon: UserCheck },
];

export function ProfileSidebar() {
  const pathname = usePathname();

  return (
    <div className="w-full md:w-64 border-r border-border bg-card/10 overflow-y-auto hidden md:block shrink-0">
      <nav className="p-4 space-y-1">
        <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider px-3 mb-2">
          Profile
        </div>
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

        <div className="pt-4 mt-4 border-t border-border/50">
          <Link
            href="/settings"
            className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground transition-colors group"
          >
            <Settings size={18} className="text-muted-foreground group-hover:text-primary transition-colors" />
            <span>Workspace Settings</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
