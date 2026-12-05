"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { estimateContainerPixels } from "@/lib/dashboard/grid-engine";
import {
  type BreakpointId,
  computeSizeTier,
  type SizeTier,
  WIDGET_REGISTRY,
  type WidgetType,
} from "@/lib/dashboard/widget-registry";

export interface WidgetSizeContextValue {
  width: number;
  height: number;
  tier: SizeTier;
  cols: number;
  rows: number;
  breakpoint: BreakpointId;
  isCompactTier: boolean;
  isExpandedTier: boolean;
}

const DEFAULT_SIZE_CTX: WidgetSizeContextValue = {
  width: 380,
  height: 280,
  tier: "M",
  cols: 4,
  rows: 3,
  breakpoint: "desktop",
  isCompactTier: false,
  isExpandedTier: false,
};

const WidgetSizeContext = createContext<WidgetSizeContextValue>(DEFAULT_SIZE_CTX);

export function useWidgetSize(): WidgetSizeContextValue {
  return useContext(WidgetSizeContext);
}

/**
 * Computes how many list rows cleanly fit in the available vertical pixel budget
 * without ever clipping a half-row.
 */
export function useFittingRowCount({
  reservedPx = 92,
  rowHeightPx = 46,
  minRows = 1,
  maxRows = 12,
}: {
  reservedPx?: number;
  rowHeightPx?: number;
  minRows?: number;
  maxRows?: number;
} = {}): number {
  const { height, tier } = useWidgetSize();
  if (tier === "XS") return Math.max(1, minRows);
  const available = Math.max(0, height - reservedPx);
  const raw = Math.floor(available / Math.max(24, rowHeightPx));
  return Math.max(minRows, Math.min(maxRows, raw));
}

export function WidgetSizeProvider({
  widgetType,
  w,
  h,
  breakpoint,
  gridWidthPx,
  containerEl,
  overrideTier,
  children,
}: {
  widgetType: WidgetType;
  w: number;
  h: number;
  breakpoint: BreakpointId;
  gridWidthPx?: number;
  containerEl: HTMLElement | null;
  overrideTier?: SizeTier;
  children: React.ReactNode;
}) {
  const estimated = useMemo(
    () => estimateContainerPixels(w, h, breakpoint, gridWidthPx),
    [w, h, breakpoint, gridWidthPx]
  );

  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    if (!containerEl || typeof ResizeObserver === "undefined") return;
    let rafId = 0;

    const update = (width: number, height: number) => {
      if (width <= 10 || height <= 10) return;
      const rw = Math.round(width);
      const rh = Math.round(height);
      setMeasured((prev) => {
        // Ignore sub-2px jitter to avoid needless chart/tier recalculations
        if (prev && Math.abs(prev.width - rw) < 2 && Math.abs(prev.height - rh) < 2) {
          return prev;
        }
        return { width: rw, height: rh };
      });
    };

    const rect = containerEl.getBoundingClientRect();
    if (rect.width > 10 && rect.height > 10) {
      update(rect.width, rect.height);
    }

    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const box = entry.contentRect;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        update(box.width, box.height);
      });
    });

    ro.observe(containerEl);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [containerEl]);

  const width = measured?.width ?? estimated.width;
  const height = measured?.height ?? estimated.height;

  const value = useMemo<WidgetSizeContextValue>(() => {
    const entry = WIDGET_REGISTRY[widgetType];
    const tier = overrideTier ?? computeSizeTier(width, height, entry);
    return {
      width,
      height,
      tier,
      cols: w,
      rows: h,
      breakpoint,
      isCompactTier: tier === "XS" || tier === "S",
      isExpandedTier: tier === "L" || tier === "XL",
    };
  }, [widgetType, width, height, w, h, breakpoint, overrideTier]);

  return (
    <WidgetSizeContext.Provider value={value}>
      {children}
    </WidgetSizeContext.Provider>
  );
}
