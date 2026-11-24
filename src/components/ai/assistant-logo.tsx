import React from "react";
import { cn } from "cn";

export interface AssistantLogoProps {
  size?: number | string;
  className?: string;
  variant?: "default" | "minimal" | "badge";
}

/**
 * Bespoke fintech intelligence mark (Ledger Prism).
 * Replaces generic AI sparkles with a precision geometric mark
 * evoking financial coordinate accuracy + structured intelligence.
 */
export function AssistantLogo({
  size,
  className,
  variant = "default",
}: AssistantLogoProps) {
  if (variant === "minimal") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn("shrink-0 select-none", !size && "size-5", className)}
        aria-hidden="true"
      >
        <path
          d="M12 2.5L21 12L12 21.5L3 12L12 2.5Z"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12 7.5L16.5 12L12 16.5L7.5 12L12 7.5Z"
          fill="currentColor"
          fillOpacity="0.25"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="12" r="1.25" fill="currentColor" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0 select-none", !size && "size-5", className)}
      aria-hidden="true"
    >
      {/* Precision outer diamond prism with crisp 1.75px stroke */}
      <path
        d="M12 2.5L21 12L12 21.5L3 12L12 2.5Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Precision financial coordinate grid: ledger datum & axis */}
      <path
        d="M12 2.5V21.5M3 12H21"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeOpacity="0.35"
        strokeDasharray="2 2"
      />
      {/* Inner intelligence nexus facet */}
      <path
        d="M12 7.2L16.8 12L12 16.8L7.2 12L12 7.2Z"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      {/* Focal precision nexus point */}
      <circle cx="12" cy="12" r="1.35" fill="currentColor" />
    </svg>
  );
}
