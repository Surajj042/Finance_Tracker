"use client";

import React from "react";
import Link from "next/link";
import { AlertCircle, ArrowUpRight, ChevronDown, ChevronRight, ChevronUp, Plus } from "lucide-react";
import { Money, type MoneyProps } from "@/components/ui/money";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
import { useWidgetSize } from "./widget-size-context";
import { cn } from "cn";

/**
 * Container-aware hero money figure. Automatically steps down its clamp ceiling
 * when rendering 8+ digit amounts (e.g. Rs. 9,99,99,999.99) in narrow cards,
 * uses tabular numerals, never overflows horizontally, and exposes a tooltip
 * when truncated outside privacy mode.
 */
export function HeroMoney({
  cents,
  className,
  ...rest
}: MoneyProps & { cents: number }) {
  const { width } = useWidgetSize();
  const { formatCurrency } = usePreferences();
  const { isPrivacyMode } = usePrivacy();

  const isHuge = Math.abs(cents) >= 10_000_000_00 || (Math.abs(cents) >= 100_000_00 && width < 260);
  const fullText = !isPrivacyMode ? formatCurrency(cents, { showSign: rest.showSign, absolute: rest.absolute }) : "";

  const node = (
    <span
      className={cn(
        "block min-w-0 max-w-full truncate font-semibold font-numbers",
        isHuge ? "text-widget-hero-compact" : "text-widget-hero",
        className
      )}
      title={!isPrivacyMode ? fullText : undefined}
    >
      <Money cents={cents} variant="display" {...rest} />
    </span>
  );

  return node;
}

/**
 * Single-line truncated label with accessible tooltip on hover/focus.
 */
export function TruncatedLabel({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  if (!text) return null;
  if (text.length <= 22) {
    return <span className={cn("truncate block min-w-0", className)}>{text}</span>;
  }
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={cn("truncate block min-w-0", className)}
            title={text}
          />
        }
      >
        {text}
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs break-words text-xs">
        {text}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * Helpful empty state that adapts gracefully from XS (1-line + CTA link) up to XL.
 */
export function WidgetEmptyState({
  icon: Icon,
  title,
  description,
  ctaLabel,
  ctaHref,
  onCtaClick,
}: {
  icon: React.ElementType;
  title: string;
  description?: string;
  ctaLabel?: string;
  ctaHref?: string;
  onCtaClick?: () => void;
}) {
  const { tier } = useWidgetSize();

  if (tier === "XS") {
    return (
      <div className="h-full w-full flex items-center justify-between gap-2 min-w-0">
        <span className="text-widget-body text-muted-foreground truncate">{title}</span>
        {ctaHref ? (
          <Link
            href={ctaHref}
            className="text-widget-meta font-medium text-primary hover:underline inline-flex items-center gap-0.5 shrink-0"
          >
            {ctaLabel || "Add"} <ArrowUpRight size={11} />
          </Link>
        ) : onCtaClick ? (
          <button
            type="button"
            onClick={onCtaClick}
            className="text-widget-meta font-medium text-primary hover:underline inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
          >
            {ctaLabel || "Add"} <Plus size={11} />
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="h-full w-full flex flex-col items-center justify-center text-center gap-1.5 py-2 px-2 min-h-0">
      <div className="size-widget-icon rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
        <Icon className="size-widget-glyph" aria-hidden="true" />
      </div>
      <p className="text-widget-body font-medium text-foreground truncate max-w-full">
        {title}
      </p>
      {tier !== "S" && description && (
        <p className="text-widget-meta text-muted-foreground max-w-[24ch] line-clamp-2">
          {description}
        </p>
      )}
      {ctaLabel && ctaHref && (
        <Link
          href={ctaHref}
          className="mt-1 inline-flex items-center gap-1 rounded-lg bg-primary/10 hover:bg-primary/15 text-primary px-2.5 py-1 text-widget-meta font-semibold transition-colors"
        >
          <Plus size={12} /> {ctaLabel}
        </Link>
      )}
      {ctaLabel && !ctaHref && onCtaClick && (
        <button
          type="button"
          onClick={onCtaClick}
          className="mt-1 inline-flex items-center gap-1 rounded-lg bg-primary/10 hover:bg-primary/15 text-primary px-2.5 py-1 text-widget-meta font-semibold transition-colors cursor-pointer"
        >
          <Plus size={12} /> {ctaLabel}
        </button>
      )}
    </div>
  );
}

/**
 * Container-tier-aware loading skeleton.
 */
export function WidgetSkeleton() {
  const { tier } = useWidgetSize();
  if (tier === "XS") {
    return (
      <div className="h-full flex flex-col justify-center gap-1.5" data-testid="widget-skeleton">
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-3 w-16" />
      </div>
    );
  }
  return (
    <div className="h-full flex flex-col justify-between gap-2.5" data-testid="widget-skeleton">
      <div className="space-y-1.5">
        <Skeleton className="h-7 w-36" />
        <Skeleton className="h-3.5 w-24" />
      </div>
      <Skeleton className="flex-1 min-h-[48px] w-full rounded-lg" />
    </div>
  );
}

/**
 * Explicit error state + React ErrorBoundary so an unexpected render error
 * stays isolated inside its widget card with a retry button.
 */
export function WidgetErrorState({
  message = "Unable to load widget data.",
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="h-full w-full flex flex-col items-center justify-center text-center gap-1.5 p-2"
    >
      <AlertCircle className="w-5 h-5 text-destructive shrink-0" aria-hidden="true" />
      <p className="text-widget-meta text-muted-foreground line-clamp-2">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="text-widget-meta font-medium text-primary hover:underline cursor-pointer"
        >
          Try again
        </button>
      )}
    </div>
  );
}

export class WidgetErrorBoundary extends React.Component<
  { children: React.ReactNode; widgetTitle: string },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <WidgetErrorState
          message={`Couldn't display ${this.props.widgetTitle}.`}
          onRetry={() => this.setState({ hasError: false })}
        />
      );
    }
    return this.props.children;
  }
}

/**
 * Clean "+N more" footer link or inline expand/collapse toggle when additional
 * list rows exist beyond what fits.
 */
export function MoreItemsFooter({
  remainingCount,
  href,
  label = "more",
  expanded = false,
  onToggle,
}: {
  remainingCount: number;
  href: string;
  label?: string;
  expanded?: boolean;
  onToggle?: () => void;
}) {
  if (remainingCount <= 0 && !expanded) return null;

  if (onToggle) {
    return (
      <div className="pt-1.5 mt-auto border-t border-border/50 flex items-center justify-between shrink-0">
        <button
          type="button"
          data-swatch="true"
          aria-expanded={expanded}
          onClick={onToggle}
          className="w-full inline-flex items-center justify-between text-widget-meta font-medium text-muted-foreground hover:text-primary transition-colors py-0.5 cursor-pointer"
        >
          <span>{expanded ? "Show fewer" : `+${remainingCount} ${label}`}</span>
          {expanded ? (
            <ChevronUp size={12} aria-hidden="true" />
          ) : (
            <ChevronDown size={12} aria-hidden="true" />
          )}
        </button>
      </div>
    );
  }

  return (
    <div className="pt-1.5 mt-auto border-t border-border/50 flex items-center justify-between shrink-0">
      <Link
        href={href}
        className="w-full inline-flex items-center justify-between text-widget-meta font-medium text-muted-foreground hover:text-primary transition-colors py-0.5"
      >
        <span>+{remainingCount} {label}</span>
        <ChevronRight size={12} aria-hidden="true" />
      </Link>
    </div>
  );
}

/**
 * Lightweight inline SVG sparkline that scales cleanly to any container box
 * without axis clutter. Respects privacy chart blur.
 */
export function MiniSparkline({
  values,
  color = "var(--primary)",
  className,
  activeIndex = null,
  onHoverIndex,
  ariaLabel,
}: {
  values: number[];
  color?: string;
  className?: string;
  activeIndex?: number | null;
  onHoverIndex?: (index: number | null) => void;
  ariaLabel?: string;
}) {
  const { isPrivacyMode, settings } = usePrivacy();
  if (!values || values.length < 2) return null;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const w = 120;
  const h = 32;
  const pad = 3;

  const coords = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (w - pad * 2);
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return { x, y };
  });

  const pts = coords.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  const areaPath = `M ${pad},${h - pad} L ${pts.join(" L ")} L ${w - pad},${h - pad} Z`;
  const linePath = `M ${pts.join(" L ")}`;

  const svgNode = (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn(
        "w-full h-7 overflow-visible shrink-0",
        !onHoverIndex && isPrivacyMode && settings.blurCharts && "blur-sm opacity-60",
        !onHoverIndex && className
      )}
    >
      <path d={areaPath} fill={color} fillOpacity={0.12} />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );

  if (!onHoverIndex) return svgNode;

  const clampedIdx =
    activeIndex != null && activeIndex >= 0 && activeIndex < coords.length
      ? activeIndex
      : null;
  const activeCoord = clampedIdx !== null ? coords[clampedIdx] : null;

  const handlePointer = (clientX: number, target: HTMLElement) => {
    const rect = target.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / width));
    const idx = Math.max(0, Math.min(values.length - 1, Math.round(ratio * (values.length - 1))));
    onHoverIndex(idx);
  };

  return (
    <div
      role="img"
      aria-label={ariaLabel || "Interactive trend sparkline"}
      onPointerMove={(e) => handlePointer(e.clientX, e.currentTarget)}
      onPointerDown={(e) => handlePointer(e.clientX, e.currentTarget)}
      onPointerLeave={() => onHoverIndex(null)}
      onPointerCancel={() => onHoverIndex(null)}
      className={cn(
        "relative w-full h-7 touch-none cursor-crosshair shrink-0 select-none",
        isPrivacyMode && settings.blurCharts && "blur-sm opacity-60 pointer-events-none",
        className
      )}
    >
      {svgNode}
      {activeCoord && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 w-px -translate-x-1/2 opacity-45"
            style={{
              left: `${(activeCoord.x / w) * 100}%`,
              backgroundColor: color,
            }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-background shadow-2xs"
            style={{
              left: `${(activeCoord.x / w) * 100}%`,
              top: `${(activeCoord.y / h) * 100}%`,
              backgroundColor: color,
            }}
          />
        </>
      )}
    </div>
  );
}
