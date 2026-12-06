"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { User } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { SettingsHeader, settingsTabs } from "./settings-header";

export function SettingsLayoutShell({
  children,
  user,
}: {
  children: React.ReactNode;
  user?: any;
}) {
  const pathname = usePathname();
  const currentTab = settingsTabs.find((t) => t.href === pathname) || settingsTabs[0];
  const activeTabRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    activeTabRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);

  return (
    <>
      <SettingsHeader user={user} />

      <main className="flex-1 overflow-y-auto w-full min-w-0">
        <div className="px-4 sm:px-6 lg:px-8 pt-6 md:pt-8 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 shrink-0">
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-1">
                Settings
              </h1>
              <p className="text-sm text-muted-foreground">
                {currentTab.description}
              </p>
            </div>
            <Link
              href="/profile"
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: "gap-1.5 self-start sm:self-auto shrink-0",
              })}
            >
              <User size={14} />
              <span>Profile</span>
            </Link>
          </div>

          <nav
            aria-label="Settings sections"
            className="mb-6 md:mb-8 border-b border-border w-full max-w-full overflow-x-auto hide-scrollbar shrink-0 scroll-smooth"
          >
            <div className="flex items-center gap-1 sm:gap-2 w-max">
              {settingsTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = pathname === tab.href;
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    prefetch={true}
                    ref={isActive ? activeTabRef : undefined}
                    aria-current={isActive ? "page" : undefined}
                    className={`inline-flex items-center gap-2 pb-3 pt-1.5 px-2 sm:px-2.5 max-lg:min-h-[44px] text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 select-none ${
                      isActive
                        ? "border-primary text-primary"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Icon size={15} className={isActive ? "text-primary" : "text-muted-foreground"} />
                    <span>{tab.shortLabel}</span>
                  </Link>
                );
              })}
            </div>
          </nav>

          <div className="w-full">{children}</div>
        </div>
      </main>
    </>
  );
}
