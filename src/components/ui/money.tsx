"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { cn } from "cn";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
import { formatMoney, MASKED_MONEY_DISPLAY, MASKED_MONEY_INLINE, resolveDisplayDecimals } from "@/lib/currency";
import { toMinorUnits } from "@/lib/financial";

const HOVER_INTENT_MS = 200;
const TOUCH_HOLD_MS = 350;
const PEEK_DURATION_MS = 3000;

export interface MoneyProps {
  /** Integer minor units (cents / paisa). */
  cents?: number;
  /** Major units fallback (converted to integer minor units via toMinorUnits). */
  major?: number;
  currency?: string;
  numberFormatting?: string;
  decimalPrecision?: number | string;
  showSign?: boolean;
  absolute?: boolean;
  /** Optional sign prefix rendered outside formatMoney (e.g. "+" or "-" for transactions). */
  sign?: "+" | "-" | "";
  /** "inline" replaces text with "••••"; "display" adds CSS blur over masked placeholder for large figures. */
  variant?: "inline" | "display";
  disablePeek?: boolean;
  className?: string;
  as?: "span" | "p" | "div" | "strong" | "h1";
}

export function Money({
  cents,
  major,
  currency,
  numberFormatting,
  decimalPrecision,
  showSign = false,
  absolute = false,
  sign = "",
  variant = "inline",
  disablePeek = false,
  className,
  as = "span",
}: MoneyProps) {
  const prefsCtx = usePreferences() as ReturnType<typeof usePreferences> | undefined;
  const { isPrivacyMode, settings } = usePrivacy();
  const [isPeeking, setIsPeeking] = useState(false);
  const [prevPrivacyMode, setPrevPrivacyMode] = useState(isPrivacyMode);

  if (prevPrivacyMode !== isPrivacyMode) {
    setPrevPrivacyMode(isPrivacyMode);
    if (!isPrivacyMode && isPeeking) {
      setIsPeeking(false);
    }
  }

  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peekTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peekTriggeredRef = useRef(false);
  const isTouchRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (peekTimerRef.current) {
      clearTimeout(peekTimerRef.current);
      peekTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isPrivacyMode) {
      clearTimers();
      peekTriggeredRef.current = false;
    }
  }, [isPrivacyMode, clearTimers]);

  useEffect(() => clearTimers, [clearTimers]);

  const canPeek = isPrivacyMode && settings.peekOnHold && !disablePeek;

  const activatePeek = useCallback(() => {
    if (!canPeek) return;
    setIsPeeking(true);
    if (peekTimerRef.current) clearTimeout(peekTimerRef.current);
    peekTimerRef.current = setTimeout(() => {
      setIsPeeking(false);
      peekTimerRef.current = null;
    }, PEEK_DURATION_MS);
  }, [canPeek]);

  const handleMouseEnter = () => {
    if (!canPeek || isTouchRef.current) return;
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(() => {
      activatePeek();
      hoverTimerRef.current = null;
    }, HOVER_INTENT_MS);
  };

  const handleMouseLeave = () => {
    isTouchRef.current = false;
    clearTimers();
    if (isPeeking) setIsPeeking(false);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!canPeek) return;
    if (e.pointerType === "mouse") {
      isTouchRef.current = false;
      return;
    }
    isTouchRef.current = true;
    peekTriggeredRef.current = false;
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = setTimeout(() => {
      peekTriggeredRef.current = true;
      activatePeek();
      holdTimerRef.current = null;
    }, TOUCH_HOLD_MS);
  };

  const handlePointerEnd = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const handleClick = (e: React.MouseEvent) => {
    if (peekTriggeredRef.current) {
      e.preventDefault();
      e.stopPropagation();
      peekTriggeredRef.current = false;
    }
  };

  const Tag = as;

  if (isPrivacyMode && !isPeeking) {
    return (
      <Tag
        className={cn(
          "font-numbers inline-flex items-center",
          canPeek && "cursor-pointer select-none",
          className
        )}
        data-privacy-masked="true"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onClick={handleClick}
      >
        <span className="sr-only">amount hidden</span>
        <span
          aria-hidden="true"
          className={cn(
            variant === "display" &&
              "inline-block blur-[6px] opacity-80 select-none transition-[filter,opacity] duration-200 motion-reduce:transition-none"
          )}
        >
          {variant === "display" ? MASKED_MONEY_DISPLAY : MASKED_MONEY_INLINE}
        </span>
      </Tag>
    );
  }

  const effectiveCurrency = currency ?? prefsCtx?.preferences?.currency ?? "USD";
  const resolvedCents = cents !== undefined ? Math.round(cents) : toMinorUnits(major ?? 0, effectiveCurrency);
  const hasExplicitOverrides =
    currency !== undefined || numberFormatting !== undefined || decimalPrecision !== undefined;

  const formattedCore =
    !hasExplicitOverrides && typeof prefsCtx?.formatCurrency === "function"
      ? prefsCtx.formatCurrency(resolvedCents, {
          showSign,
          absolute,
          bypassPrivacy: true,
        })
      : formatMoney(resolvedCents, {
          currency: effectiveCurrency,
          numberFormatting: numberFormatting ?? prefsCtx?.preferences?.numberFormatting ?? "comma",
          decimalPrecision: resolveDisplayDecimals(
            effectiveCurrency,
            decimalPrecision,
            prefsCtx?.preferences?.decimalPrecision,
            prefsCtx?.preferences?.currency
          ),
          showSign,
          absolute,
          privacy: false,
        });

  return (
    <Tag
      className={cn("font-numbers", canPeek && isPeeking && "underline decoration-dotted decoration-primary/50 underline-offset-4", className)}
      data-privacy-peeking={isPeeking ? "true" : undefined}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onClick={handleClick}
    >
      {sign}
      {formattedCore}
    </Tag>
  );
}
