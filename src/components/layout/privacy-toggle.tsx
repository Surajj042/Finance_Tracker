"use client";

import React from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { usePrivacy } from "@/hooks/use-privacy";
import { cn } from "cn";

interface PrivacyToggleProps {
  className?: string;
}

export function PrivacyToggle({ className }: PrivacyToggleProps = {}) {
  const { isPrivacyMode, togglePrivacyMode } = usePrivacy();

  const label = isPrivacyMode
    ? "Privacy mode on — click to show amounts (Shift+P)"
    : "Hide monetary amounts (Shift+P)";

  return (
    <TooltipProvider delay={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size={isPrivacyMode ? "sm" : "icon"}
            onClick={togglePrivacyMode}
            aria-pressed={isPrivacyMode}
            aria-label={isPrivacyMode ? "Disable privacy mode" : "Enable privacy mode"}
            data-testid="privacy-toggle"
            className={cn(
              "rounded-full transition-colors cursor-pointer select-none shrink-0 min-h-11 min-w-11 sm:min-h-0 sm:min-w-0",
              isPrivacyMode
                ? "h-9 px-2 sm:px-3 gap-1.5 border border-primary/35 bg-primary/12 text-primary hover:bg-primary/20 hover:text-primary"
                : "w-9 h-9 text-muted-foreground hover:text-foreground hover:bg-accent/60",
              className
            )}
          >
            {isPrivacyMode ? (
              <>
                <EyeOff className="h-[1.1rem] w-[1.1rem] shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline text-xs font-semibold whitespace-nowrap">
                  Privacy on
                </span>
              </>
            ) : (
              <Eye className="h-[1.15rem] w-[1.15rem] shrink-0" aria-hidden="true" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          <span>{label}</span>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

/**
 * Compact mobile-only indicator pill shown at the top of the viewport when Privacy Mode is active,
 * ensuring the "Privacy on" pill never causes horizontal overflow in crowded 360px headers.
 */
export function PrivacyMobilePillBar() {
  const { isPrivacyMode, togglePrivacyMode } = usePrivacy();
  if (!isPrivacyMode) return null;

  return (
    <div className="sm:hidden shrink-0 border-b border-primary/20 bg-primary/8 px-4 py-1 flex items-center justify-center z-30">
      <button
        type="button"
        onClick={togglePrivacyMode}
        aria-pressed={true}
        aria-label="Privacy on — tap to show amounts"
        data-testid="privacy-mobile-pill"
        className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/12 px-2.5 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/20 transition-colors cursor-pointer"
      >
        <EyeOff className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>Privacy on</span>
      </button>
    </div>
  );
}
