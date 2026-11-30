"use client";

import React from "react";
import { useIsDesktopViewport } from "@/hooks/use-viewport";

interface CompactHeaderProps {
  placement?: "side" | "top";
  className?: string;
  children: React.ReactNode;
}

/**
 * The page-level header for phones/tablets. In desktop "top nav" mode the
 * global TopNav replaces it, so this unmounts rather than being CSS-hidden —
 * otherwise its search/notification dialogs would exist twice in the DOM.
 */
export function CompactHeader({ placement, className, children }: CompactHeaderProps) {
  const isDesktop = useIsDesktopViewport();
  if (placement === "top" && isDesktop) return null;
  return <header className={className}>{children}</header>;
}
