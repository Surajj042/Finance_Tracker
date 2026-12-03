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
            size="icon"
            onClick={togglePrivacyMode}
            aria-pressed={isPrivacyMode}
            aria-label={isPrivacyMode ? "Disable privacy mode" : "Enable privacy mode"}
            data-testid="privacy-toggle"
            className={cn(
              "w-9 h-9 rounded-full transition-colors cursor-pointer select-none shrink-0 min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0",
              isPrivacyMode
                ? "border border-primary/35 bg-primary/12 text-primary hover:bg-primary/20 hover:text-primary"
                : "text-muted-foreground hover:text-foreground hover:bg-accent/60",
              className
            )}
          >
            {isPrivacyMode ? (
              <EyeOff className="h-[1.15rem] w-[1.15rem] shrink-0" aria-hidden="true" />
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
