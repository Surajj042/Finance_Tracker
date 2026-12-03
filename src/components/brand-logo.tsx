import Link from "next/link";
import React from "react";

interface BrandLogoProps {
  className?: string;
  href?: string;
  variant?: "default" | "light" | "white";
  showText?: boolean;
}

export function BrandLogo({
  className = "h-9 w-auto",
  href = "/",
  variant = "default",
  showText = true,
}: BrandLogoProps) {
  const content = (
    <div className={`inline-flex items-center gap-3 select-none ${variant === 'white' ? 'text-white' : 'text-foreground'}`}>
      <svg
        className={`max-w-[155px] sm:max-w-none shrink-0 ${className}`}
        viewBox={showText ? "0 0 600 120" : "0 0 120 120"}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M60 30L90 60H68V90H52V60H30L60 30Z"
          fill="var(--color-primary, #5B8CFF)"
        />
        <rect
          x="30"
          y="30"
          width="15"
          height="15"
          fill="currentColor"
        />
        {showText && (
          <text
            x="120"
            y="80"
            fontFamily="-apple-system, BlinkMacSystemFont, 'Inter', sans-serif"
            fontWeight="700"
            fontSize="48"
            fill="currentColor"
            letterSpacing="-1.5"
          >
            FinSpace
          </text>
        )}
      </svg>
    </div>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="inline-flex items-center transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
        aria-label="FinSpace Home"
      >
        {content}
      </Link>
    );
  }

  return content;
}
