"use client";

import React from "react";
import { ProfileHeader } from "./profile-header";

export function ProfileLayoutShell({ children, user }: { children: React.ReactNode; user?: any }) {
  return (
    <div className="flex-1 flex flex-col min-w-0 relative h-full overflow-hidden">
      <ProfileHeader user={user} />

      <div className="flex-1 overflow-y-auto w-full min-w-0">
        <main className="w-full py-6 px-4 sm:px-6 lg:px-8">
          <div className="w-full pb-28 md:pb-12">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
