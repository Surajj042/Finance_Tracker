/**
 * Pure 2D grid layout engine: clamping, collision pushing, vertical compaction,
 * next-open-slot placement, and deterministic container size estimation.
 * Guarantees zero overlapping widgets across mobile (2-col), tablet (6-col),
 * and desktop (12-col) grids.
 */

import {
  type BreakpointId,
  GRID_SPECS,
  type GridSize,
  WIDGET_REGISTRY,
  type WidgetInstance,
  type WidgetType,
} from "./widget-registry";

export interface GridRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function rectsOverlap(a: GridRect, b: GridRect): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function clampSizeForWidget(
  type: WidgetType,
  size: GridSize,
  breakpoint: BreakpointId
): GridSize {
  const spec = GRID_SPECS[breakpoint];
  const entry = WIDGET_REGISTRY[type];
  const bounds = entry.sizes[breakpoint];
  const minW = Math.min(bounds.min.w, spec.cols);
  const maxW = Math.min(bounds.max.w, spec.cols);
  const w = Math.max(minW, Math.min(maxW, Math.round(size.w)));
  const h = Math.max(bounds.min.h, Math.min(bounds.max.h, Math.round(size.h)));
  return { w, h };
}

export function clampWidgetInstance(
  item: WidgetInstance,
  breakpoint: BreakpointId
): WidgetInstance {
  const spec = GRID_SPECS[breakpoint];
  const { w, h } = clampSizeForWidget(item.type, { w: item.w, h: item.h }, breakpoint);
  const x = Math.max(0, Math.min(spec.cols - w, Math.round(item.x)));
  const y = Math.max(0, Math.round(item.y));
  return { ...item, x, y, w, h };
}

function sortTopToBottom<T extends GridRect>(items: T[]): T[] {
  return [...items].sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));
}

/**
 * Resolves all 2D overlaps (giving priority to `pinnedId` if specified) by
 * pushing colliding items downward, then compacts items upward so no empty
 * vertical holes remain.
 */
export function packGridItems(
  rawItems: WidgetInstance[],
  breakpoint: BreakpointId,
  pinnedId?: string
): WidgetInstance[] {
  if (rawItems.length === 0) return [];

  const items = rawItems.map((it) => clampWidgetInstance(it, breakpoint));
  const pinned = pinnedId ? items.find((it) => it.id === pinnedId) : undefined;

  // Step 1: Resolve collisions top-to-bottom, anchoring `pinned` first so other
  // cards move out of its way cleanly during drag or resize.
  const ordered = sortTopToBottom(items.filter((it) => it.id !== pinnedId));
  const placed: WidgetInstance[] = pinned ? [{ ...pinned }] : [];

  for (const candidate of ordered) {
    const next = { ...candidate };
    // Push down past any colliding already-placed rectangle
    let guard = 0;
    while (guard < 500) {
      guard++;
      const blocker = placed.find((p) => rectsOverlap(next, p));
      if (!blocker) break;
      next.y = blocker.y + blocker.h;
    }
    placed.push(next);
  }

  // Step 2: Vertical upward compaction (gravity) in topological order.
  // Even `pinned` settles upward if dropped into empty space below all rows,
  // unless an item directly above supports it.
  const compacted: WidgetInstance[] = [];
  for (const item of sortTopToBottom(placed)) {
    const next = { ...item };
    while (next.y > 0) {
      const testRect: GridRect = { x: next.x, y: next.y - 1, w: next.w, h: next.h };
      if (compacted.some((c) => rectsOverlap(testRect, c))) {
        break;
      }
      next.y -= 1;
    }
    compacted.push(next);
  }

  // Preserve stable visual reading order (top-to-bottom, left-to-right) for tabbing
  return sortTopToBottom(compacted);
}

/**
 * Finds the first open `(x, y)` coordinate that fits `size` without shifting
 * any existing cards.
 */
export function findNextOpenSlot(
  items: WidgetInstance[],
  size: GridSize,
  breakpoint: BreakpointId
): { x: number; y: number } {
  const spec = GRID_SPECS[breakpoint];
  const w = Math.min(size.w, spec.cols);
  const maxY = items.reduce((acc, it) => Math.max(acc, it.y + it.h), 0);

  for (let y = 0; y <= maxY + 1; y++) {
    for (let x = 0; x <= spec.cols - w; x++) {
      const candidate: GridRect = { x, y, w, h: size.h };
      if (!items.some((it) => rectsOverlap(candidate, it))) {
        return { x, y };
      }
    }
  }

  return { x: 0, y: maxY };
}

/**
 * Estimates container pixel width and height for SSR / initial render before
 * ResizeObserver measures the live DOM node, preventing any tier jump on mount.
 */
export function estimateContainerPixels(
  w: number,
  h: number,
  breakpoint: BreakpointId,
  gridWidthPx?: number
): { width: number; height: number } {
  const spec = GRID_SPECS[breakpoint];
  const totalWidth = gridWidthPx && gridWidthPx > 0 ? gridWidthPx : spec.nominalWidthPx;
  const colWidth = (totalWidth - spec.gap * (spec.cols - 1)) / spec.cols;
  const width = Math.max(120, Math.round(colWidth * w + spec.gap * Math.max(0, w - 1)));
  const height = Math.max(72, Math.round(spec.rowHeight * h + spec.gap * Math.max(0, h - 1)));
  return { width, height };
}

export function getGridRowCount(items: WidgetInstance[]): number {
  return Math.max(2, items.reduce((max, it) => Math.max(max, it.y + it.h), 0));
}
