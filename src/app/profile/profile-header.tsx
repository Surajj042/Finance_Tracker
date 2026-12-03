"use client";

import { CompactHeader } from "@/components/layout/compact-header";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { GlobalSearch } from "@/components/layout/global-search";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { PrivacyToggle } from "@/components/layout/privacy-toggle";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { Settings } from "lucide-react";

export function ProfileHeader({ user }: { user?: any }) {
  const { navPlacement } = useNavPlacement();
  const pathname = usePathname();
  const isPersonalInfo = pathname === "/profile/personal-information";

  return (
    <CompactHeader placement={navPlacement} className={`h-16 flex items-center justify-between px-4 md:px-8 border-b border-border max-lg:bg-background max-lg:backdrop-blur-none bg-background/80 backdrop-blur-md z-10 shrink-0 ${navPlacement === "top" ? "lg:hidden" : ""}`}>
      <div className="flex items-center gap-2">
        <Link href="/profile" className="text-lg font-medium text-foreground hover:text-primary transition-colors max-lg:min-h-[44px] max-lg:inline-flex max-lg:items-center">
          Profile
        </Link>
        {isPersonalInfo && (
          <>
            <span className="text-muted-foreground/60 hidden sm:inline">•</span>
            <span className="text-xs text-muted-foreground hidden sm:inline">Personal Information</span>
          </>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Link 
          href="/settings" 
          className="text-xs font-medium text-muted-foreground hover:text-foreground hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border/60 hover:bg-accent transition-colors mr-1"
        >
          <Settings size={14} />
          <span>Settings</span>
        </Link>
        <div className="hidden min-[360px]:flex">
          <PrivacyToggle />
        </div>
        <GlobalSearch />
        <NotificationDropdown />
        <ProfileDropdown user={user} />
      </div>
    </CompactHeader>
  );
}
