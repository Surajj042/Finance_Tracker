"use client";

import React from "react";
import Image from "next/image";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { GlobalSearch } from "@/components/layout/global-search";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";

interface InvestmentsShellProps {
  user: any;
  children: React.ReactNode;
}

export function InvestmentsShell({ user, children }: InvestmentsShellProps) {
  const { navPlacement } = useNavPlacement();

  return (
    <div className="flex-1 flex flex-col min-w-0">
      {navPlacement === "side" && (
        <header className="h-16 border-b border-border px-4 md:px-8 flex items-center justify-between bg-background/80 backdrop-blur-md z-10 shrink-0">
          <div className="flex items-center gap-4">
            <div className="md:hidden">
              <Image
                src="/brand/icon.svg"
                alt="FinSpace Logo"
                width={32}
                height={32}
                className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)]"
              />
            </div>
            <h1 className="text-lg font-medium hidden sm:block">Investments</h1>
          </div>

          <div className="flex items-center gap-2">
            <GlobalSearch />
            <NotificationDropdown />
            <ProfileDropdown user={user} />
          </div>
        </header>
      )}

      <div className="flex-1 overflow-y-auto w-full">
        <div className="px-4 sm:px-6 lg:px-8 py-6 md:py-8 pb-24 md:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full space-y-8">
          {children}
        </div>
      </div>
    </div>
  );
}

