"use client";

import { CompactHeader } from "@/components/layout/compact-header";

import React from "react";
import Image from "next/image";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { GlobalSearch } from "@/components/layout/global-search";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { PrivacyToggle } from "@/components/layout/privacy-toggle";

interface InvestmentsShellProps {
  user: any;
  children: React.ReactNode;
}

export function InvestmentsShell({ user, children }: InvestmentsShellProps) {
  const { navPlacement } = useNavPlacement();

  return (
    <>
      <CompactHeader placement={navPlacement} className={`h-16 border-b border-border px-4 md:px-8 flex items-center justify-between max-lg:bg-background max-lg:backdrop-blur-none bg-background/80 backdrop-blur-md z-10 shrink-0 ${navPlacement === "top" ? "lg:hidden" : ""}`}>
          <div className="flex items-center gap-4">
            <div className="lg:hidden">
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
            <div className="hidden min-[360px]:flex">
              <PrivacyToggle />
            </div>
            <GlobalSearch />
            <NotificationDropdown />
            <ProfileDropdown user={user} />
          </div>
      </CompactHeader>

      <main className="flex-1 overflow-y-auto w-full">
        <div className="px-4 sm:px-6 lg:px-8 pt-6 md:pt-8 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full space-y-8">
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-300">
            Market data is sourced from third-party feeds and may be delayed, incomplete, or simulated; verify with NEPSE before trading. Not investment advice.
          </div>
          {children}
        </div>
      </main>
    </>
  );
}

