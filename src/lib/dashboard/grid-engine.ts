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

export function overlapArea(a: GridRect, b: GridRect): number {
  const w = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const h = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return w * h;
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
  pinnedId?: string | ReadonlySet<string>
): WidgetInstance[] {
  if (rawItems.length === 0) return [];

  const items = rawItems.map((it) => clampWidgetInstance(it, breakpoint));
  const pinnedSet =
    typeof pinnedId === "string"
      ? new Set([pinnedId])
      : pinnedId ?? new Set<string>();

  // Step 1: Resolve collisions top-to-bottom, anchoring pinned items first so
  // swapped or resized cards hold their target slots cleanly.
  const pinnedItems = sortTopToBottom(items.filter((it) => pinnedSet.has(it.id)));
  const ordered = sortTopToBottom(items.filter((it) => !pinnedSet.has(it.id)));
  const placed: WidgetInstance[] = [];

  for (const candidate of [...pinnedItems, ...ordered]) {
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

const SWAP_OVERLAP_THRESHOLD = 0.5;

/**
 * Moves a widget to `(targetX, targetY)`:
 * - If the target slot is empty, moves directly there.
 * - Once dragged onto another card (>= 50% of the smaller card's area), swaps
 *   positions with that card (or covered card group) instead of pushing it down.
 * - If barely grazing an adjacent card (< 50% overlap), keeps current positions
 *   calm rather than shoving neighbors downward mid-drag.
 */
export function moveWidgetInGrid(
  rawItems: WidgetInstance[],
  id: string,
  targetX: number,
  targetY: number,
  breakpoint: BreakpointId
): WidgetInstance[] {
  if (rawItems.length === 0) return [];

  const spec = GRID_SPECS[breakpoint];
  const items = rawItems.map((it) => clampWidgetInstance(it, breakpoint));
  const active = items.find((it) => it.id === id);
  if (!active) return items;

  const nx = Math.max(0, Math.min(spec.cols - active.w, Math.round(targetX)));
  const ny = Math.max(0, Math.round(targetY));
  if (nx === active.x && ny === active.y) return items;

  const targetRect: GridRect = { x: nx, y: ny, w: active.w, h: active.h };
  const others = items.filter((it) => it.id !== id);

  const colliders = others
    .map((it) => {
      const area = overlapArea(targetRect, it);
      const minArea = Math.min(active.w * active.h, it.w * it.h);
      const tcx = targetRect.x + targetRect.w / 2;
      const tcy = targetRect.y + targetRect.h / 2;
      const icx = it.x + it.w / 2;
      const icy = it.y + it.h / 2;
      const distSq = (tcx - icx) ** 2 + (tcy - icy) ** 2;
      return { item: it, area, ratio: minArea > 0 ? area / minArea : 0, distSq };
    })
    .filter((c) => c.area > 0);

  if (colliders.length === 0) {
    const moved = items.map((it) =>
      it.id === id ? { ...it, x: nx, y: ny } : it
    );
    return packGridItems(moved, breakpoint, id);
  }

  const candidates = colliders
    .filter((c) => c.ratio >= SWAP_OVERLAP_THRESHOLD)
    .sort((a, b) =>
      b.area !== a.area
        ? b.area - a.area
        : b.ratio !== a.ratio
          ? b.ratio - a.ratio
          : a.distSq - b.distSq
    );

  if (candidates.length === 0) {
    return items;
  }

  // Group additional covered cards only if their combined bounding box fits inside `active`
  const group: WidgetInstance[] = [candidates[0].item];
  let gx = group[0].x;
  let gy = group[0].y;
  let gx2 = group[0].x + group[0].w;
  let gy2 = group[0].y + group[0].h;

  for (const cand of candidates.slice(1)) {
    const nextGx = Math.min(gx, cand.item.x);
    const nextGy = Math.min(gy, cand.item.y);
    const nextGx2 = Math.max(gx2, cand.item.x + cand.item.w);
    const nextGy2 = Math.max(gy2, cand.item.y + cand.item.h);
    if (nextGx2 - nextGx <= active.w && nextGy2 - nextGy <= active.h) {
      const box: GridRect = {
        x: nextGx,
        y: nextGy,
        w: nextGx2 - nextGx,
        h: nextGy2 - nextGy,
      };
      const groupIds = new Set([...group.map((g) => g.id), cand.item.id]);
      if (!others.some((o) => !groupIds.has(o.id) && rectsOverlap(box, o))) {
        group.push(cand.item);
        gx = nextGx;
        gy = nextGy;
        gx2 = nextGx2;
        gy2 = nextGy2;
      }
    }
  }

  const gw = gx2 - gx;
  const gh = gy2 - gy;
  const overlapsVertically = active.y < gy + gh && active.y + active.h > gy;
  const disjointHorizontally = active.x + active.w <= gx || gx + gw <= active.x;
  const overlapsHorizontally = active.x < gx + gw && active.x + active.w > gx;

  let nextAx: number;
  let nextAy: number;
  let newGx: number;
  let newGy: number;

  if (overlapsVertically && disjointHorizontally) {
    if (active.x + active.w <= gx) {
      // Swapping rightward on the same row band
      newGx = active.x;
      newGy = active.y;
      nextAx = Math.min(spec.cols - active.w, Math.max(active.x + gw, gx + gw - active.w));
      nextAy = gy;
    } else {
      // Swapping leftward on the same row band
      nextAx = gx;
      nextAy = gy;
      newGx = Math.min(spec.cols - gw, Math.max(gx + active.w, active.x + active.w - gw));
      newGy = active.y;
    }
  } else if (active.y + active.h <= gy) {
    // Swapping downward across rows
    newGx = Math.min(spec.cols - gw, active.x);
    newGy = active.y;
    nextAx =
      gw >= active.w
        ? Math.max(gx, Math.min(gx + gw - active.w, nx))
        : Math.min(spec.cols - active.w, gx);
    nextAy = overlapsHorizontally ? Math.max(gy, gy + gh - active.h) : gy;
  } else {
    // Swapping upward across rows
    nextAx =
      gw >= active.w
        ? Math.max(gx, Math.min(gx + gw - active.w, nx))
        : Math.min(spec.cols - active.w, gx);
    nextAy = gy;
    newGx = Math.min(spec.cols - gw, active.x);
    newGy = overlapsHorizontally ? Math.max(active.y, active.y + active.h - gh) : active.y;
  }

  const dxGroup = newGx - gx;
  const dyGroup = newGy - gy;
  const groupIds = new Set(group.map((g) => g.id));

  const swapped = items.map((it) => {
    if (it.id === id) {
      return { ...it, x: nextAx, y: nextAy };
    }
    if (groupIds.has(it.id)) {
      return { ...it, x: it.x + dxGroup, y: it.y + dyGroup };
    }
    return it;
  });

  const pinnedIds = new Set([id, ...groupIds]);
  return packGridItems(swapped, breakpoint, pinnedIds);
}

/**
 * Computes the target `(x, y)` for a single keyboard arrow press `(dx, dy)`.
 * Moves 1 cell into open space if clear, or targets the adjacent blocking card
 * directly so one arrow press swaps positions cleanly.
 */
export function findKeyboardMoveTarget(
  items: WidgetInstance[],
  id: string,
  dx: number,
  dy: number,
  breakpoint: BreakpointId
): { x: number; y: number } | null {
  const spec = GRID_SPECS[breakpoint];
  const active = items.find((it) => it.id === id);
  if (!active) return null;

  const stepX = Math.max(0, Math.min(spec.cols - active.w, active.x + dx));
  const stepY = Math.max(0, active.y + dy);
  if (stepX === active.x && stepY === active.y) return null;

  const stepRect: GridRect = { x: stepX, y: stepY, w: active.w, h: active.h };
  const blocker = items.find((it) => it.id !== id && rectsOverlap(stepRect, it));
  if (!blocker) {
    return { x: stepX, y: stepY };
  }

  if (dx > 0) {
    return {
      x: Math.min(spec.cols - active.w, Math.max(blocker.x, blocker.x + blocker.w - active.w)),
      y: blocker.y,
    };
  }
  if (dx < 0) {
    return { x: blocker.x, y: blocker.y };
  }
  if (dy > 0) {
    return {
      x: active.x,
      y: Math.max(blocker.y, blocker.y + blocker.h - active.h),
    };
  }
  return { x: active.x, y: blocker.y };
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
