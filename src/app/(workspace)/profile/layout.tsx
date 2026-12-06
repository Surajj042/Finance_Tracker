import React from "react";
import { ProfileLayoutShell } from "./profile-layout-shell";

export default function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ProfileLayoutShell>{children}</ProfileLayoutShell>;
}
