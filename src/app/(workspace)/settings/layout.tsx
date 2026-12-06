import React from "react";
import { SettingsLayoutShell } from "./settings-layout-shell";

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <SettingsLayoutShell>{children}</SettingsLayoutShell>;
}
