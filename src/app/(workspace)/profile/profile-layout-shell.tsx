"use client";

import React from "react";
import { ProfileHeader } from "./profile-header";

export function ProfileLayoutShell({ children, user }: { children: React.ReactNode; user?: any }) {
  return (
    <div className="flex-1 flex flex-col min-w-0 relative h-full overflow-hidden">
      <ProfileHeader user={user} />

      <div className="flex-1 overflow-y-auto w-full min-w-0">
        <main className="max-w-7xl 2xl:max-w-[1600px] mx-auto w-full px-4 sm:px-6 lg:px-8 pt-6 md:pt-8 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-12">
          {children}
        </main>
      </div>
    </div>
  );
}
