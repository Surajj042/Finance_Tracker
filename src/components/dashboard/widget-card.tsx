"use client";

import React, { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { useDraggable } from "@dnd-kit/core";
import {
  ArrowUpRight,
  GripVertical,
  MoveDiagonal2,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { clampSizeForWidget } from "@/lib/dashboard/grid-engine";
import {
  type BreakpointId,
  getQuickSizePresets,
  GRID_SPECS,
  hasWidgetFocusSettings,
  WIDGET_REGISTRY,
  type WidgetInstance,
} from "@/lib/dashboard/widget-registry";
import { WidgetErrorBoundary } from "./widget-primitives";
import { WidgetSizeProvider } from "./widget-size-context";
import { cn } from "cn";

export type ResizeDirection = "se" | "e" | "s";

interface WidgetCardProps {
  item: WidgetInstance;
  breakpoint: BreakpointId;
  gridWidthPx: number;
  isEditing: boolean;
  isActivePreview?: boolean;
  onMoveByKeyboard: (id: string, dx: number, dy: number) => void;
  onResizePreview: (id: string, w: number, h: number) => void;
  onResizeCommit: (id: string, w: number, h: number) => void;
  onResizeCancel: () => void;
  onRemove: (id: string) => void;
  onUpdateSettings?: (id: string, settings: Record<string, unknown>) => void;
  availableGoals?: Array<{ id: string; name: string }>;
  children: React.ReactNode;
}

const MemoizedBody = React.memo(function MemoizedBody({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
});

export function WidgetCard({
  item,
  breakpoint,
  gridWidthPx,
  isEditing,
  isActivePreview = false,
  onMoveByKeyboard,
  onResizePreview,
  onResizeCommit,
  onResizeCancel,
  onRemove,
  onUpdateSettings,
  availableGoals = [],
  children,
}: WidgetCardProps) {
  const def = WIDGET_REGISTRY[item.type];
  const spec = GRID_SPECS[breakpoint];
  const title = item.title || def.title;
  const quickPresets = getQuickSizePresets(item.type, breakpoint);
  const canConfigure = Boolean(onUpdateSettings) && hasWidgetFocusSettings(item.type);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: item.id,
    disabled: !isEditing,
    data: { item },
  });

  const [bodyEl, setBodyEl] = useState<HTMLDivElement | null>(null);
  const [isResizing, setIsResizing] = useState(false);

  const resizeSessionRef = useRef<{
    pointerId: number;
    dir: ResizeDirection;
    startX: number;
    startY: number;
    startW: number;
    startH: number;
    lastW: number;
    lastH: number;
    rafId: number;
  } | null>(null);

  const colStepPx = Math.max(
    48,
    (gridWidthPx - spec.gap * (spec.cols - 1)) / spec.cols + spec.gap
  );
  const rowStepPx = spec.rowHeight + spec.gap;

  const startResize = useCallback(
    (e: React.PointerEvent<HTMLElement>, dir: ResizeDirection) => {
      if (!isEditing || !def.resizable) return;
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);

      resizeSessionRef.current = {
        pointerId: e.pointerId,
        dir,
        startX: e.clientX,
        startY: e.clientY,
        startW: item.w,
        startH: item.h,
        lastW: item.w,
        lastH: item.h,
        rafId: 0,
      };
      setIsResizing(true);
    },
    [isEditing, def.resizable, item.w, item.h]
  );

  const moveResize = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const sess = resizeSessionRef.current;
      if (!sess || sess.pointerId !== e.pointerId) return;

      const clientX = e.clientX;
      const clientY = e.clientY;
      if (sess.rafId) cancelAnimationFrame(sess.rafId);

      sess.rafId = requestAnimationFrame(() => {
        const active = resizeSessionRef.current;
        if (!active) return;
        const deltaCols = active.dir.includes("e")
          ? Math.round((clientX - active.startX) / colStepPx)
          : 0;
        const deltaRows = active.dir.includes("s")
          ? Math.round((clientY - active.startY) / rowStepPx)
          : 0;

        const next = clampSizeForWidget(
          item.type,
          { w: active.startW + deltaCols, h: active.startH + deltaRows },
          breakpoint
        );

        if (next.w !== active.lastW || next.h !== active.lastH) {
          active.lastW = next.w;
          active.lastH = next.h;
          onResizePreview(item.id, next.w, next.h);
        }
      });
    },
    [colStepPx, rowStepPx, item.type, item.id, breakpoint, onResizePreview]
  );

  const endResize = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const sess = resizeSessionRef.current;
      if (!sess || sess.pointerId !== e.pointerId) return;
      if (sess.rafId) cancelAnimationFrame(sess.rafId);
      resizeSessionRef.current = null;
      setIsResizing(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      onResizeCommit(item.id, sess.lastW, sess.lastH);
    },
    [item.id, onResizeCommit]
  );

  const cancelResize = useCallback(() => {
    const sess = resizeSessionRef.current;
    if (sess?.rafId) cancelAnimationFrame(sess.rafId);
    resizeSessionRef.current = null;
    setIsResizing(false);
    onResizeCancel();
  }, [onResizeCancel]);

  const handleResizeKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!isEditing || !def.resizable) return;
    let dw = 0;
    let dh = 0;
    if (e.key === "ArrowRight") dw = 1;
    else if (e.key === "ArrowLeft") dw = -1;
    else if (e.key === "ArrowDown") dh = 1;
    else if (e.key === "ArrowUp") dh = -1;
    else if (e.key === "Escape") {
      e.preventDefault();
      cancelResize();
      return;
    } else {
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    const clamped = clampSizeForWidget(
      item.type,
      { w: item.w + dw, h: item.h + dh },
      breakpoint
    );
    onResizeCommit(item.id, clamped.w, clamped.h);
  };

  const handleGripKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!isEditing) return;
    let dx = 0;
    let dy = 0;
    if (e.key === "ArrowRight") dx = 1;
    else if (e.key === "ArrowLeft") dx = -1;
    else if (e.key === "ArrowDown") dy = 1;
    else if (e.key === "ArrowUp") dy = -1;
    else return;

    e.preventDefault();
    e.stopPropagation();
    onMoveByKeyboard(item.id, dx, dy);
  };

  const isSingleRowCompact = item.h === 1;

  return (
    <div
      ref={setNodeRef}
      data-widget-id={item.id}
      data-widget-type={item.type}
      data-grid-w={item.w}
      data-grid-h={item.h}
      style={{
        gridColumn: `${item.x + 1} / span ${item.w}`,
        gridRow: `${item.y + 1} / span ${item.h}`,
      }}
      className={cn(
        "relative z-10 flex min-w-0 min-h-0 transition-[transform,opacity] duration-150 motion-reduce:transition-none",
        isDragging && "opacity-35 z-30 will-change-transform",
        (isResizing || isActivePreview) && "z-30"
      )}
    >
      <Card
        className={cn(
          "relative flex flex-col w-full h-full min-w-0 min-h-0 py-0 gap-0 overflow-hidden border-border bg-card shadow-xs transition-[border-color,box-shadow] duration-200 motion-reduce:transition-none",
          !isEditing && "hover:border-primary/35 hover:shadow-sm",
          isEditing && "border-primary/35 border-dashed",
          (isResizing || isActivePreview) && "ring-2 ring-primary border-solid shadow-md"
        )}
      >
        {/* Card Header */}
        <div
          className={cn(
            "flex items-center justify-between gap-2 shrink-0 px-3.5",
            isSingleRowCompact ? "pt-2 pb-0.5" : "pt-3 pb-1.5",
            isEditing && "bg-accent/25 border-b border-border/50 py-1.5"
          )}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {isEditing ? (
              <button
                type="button"
                aria-label={`Move ${title} widget (${item.w} by ${item.h}). Drag or use arrow keys to move.`}
                onKeyDown={handleGripKeyDown}
                className="touch-none flex items-center gap-1.5 min-w-0 flex-1 p-1 -ml-1 rounded-md text-left text-muted-foreground hover:text-foreground hover:bg-accent cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-primary"
                {...attributes}
                {...listeners}
              >
                <GripVertical size={14} aria-hidden="true" className="shrink-0" />
                <span className="font-medium text-xs sm:text-[13px] text-foreground truncate">
                  {title}
                </span>
              </button>
            ) : (
              <Link
                href={def.href}
                className="group/wlink inline-flex items-center gap-1 min-w-0 font-medium text-xs sm:text-[13px] text-muted-foreground hover:text-foreground transition-colors"
                title={`Open ${def.linkLabel}`}
              >
                <span className="truncate">{title}</span>
                <ArrowUpRight
                  size={12}
                  aria-hidden="true"
                  className="shrink-0 opacity-50 group-hover/wlink:opacity-100 group-hover/wlink:text-primary transition-opacity"
                />
              </Link>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {!isEditing && !isSingleRowCompact && (
              <Link
                href={def.href}
                className="hidden sm:inline-flex items-center gap-0.5 text-[11px] font-medium text-muted-foreground hover:text-primary px-1.5 py-0.5 rounded-md hover:bg-primary/10 transition-colors"
              >
                <span>{def.linkLabel}</span>
              </Link>
            )}

            {isEditing && (
              <>
                {def.resizable && (
                  <div
                    role="group"
                    aria-label={`Quick size presets for ${title}`}
                    className="inline-flex items-center rounded-md bg-background/85 border border-border/70 p-0.5"
                  >
                    {quickPresets.map((preset) => {
                      const active = item.w === preset.w && item.h === preset.h;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          data-swatch="true"
                          onClick={() => onResizeCommit(item.id, preset.w, preset.h)}
                          aria-label={`Set ${title} to ${preset.label} size (${preset.w} by ${preset.h})`}
                          title={`${preset.label} (${preset.w}×${preset.h})`}
                          className={cn(
                            "px-1.5 py-0.5 rounded text-[10px] font-semibold leading-none transition-colors cursor-pointer",
                            active
                              ? "bg-primary text-primary-foreground"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                <span
                  aria-hidden="true"
                  className="hidden sm:inline-block text-[10px] font-numbers font-medium px-1.5 py-0.5 rounded bg-background/80 border border-border/70 text-muted-foreground"
                >
                  {item.w}×{item.h}
                </span>

                {canConfigure && (
                  <button
                    type="button"
                    data-swatch="true"
                    onClick={() => setIsSettingsOpen((v) => !v)}
                    aria-expanded={isSettingsOpen}
                    aria-label={`Configure ${title} widget`}
                    title={`Configure ${title}`}
                    className={cn(
                      "p-1 rounded-md transition-colors cursor-pointer",
                      isSettingsOpen
                        ? "bg-primary/15 text-primary"
                        : "text-muted-foreground hover:text-foreground hover:bg-accent"
                    )}
                  >
                    <SlidersHorizontal size={13} aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  data-swatch="true"
                  onClick={() => onRemove(item.id)}
                  aria-label={`Remove ${title} widget`}
                  title={`Remove ${title}`}
                  className="p-1 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Inline Per-Widget Focus Settings Strip (Edit Mode Only) */}
        {isEditing && canConfigure && isSettingsOpen && onUpdateSettings && (
          <div className="px-3.5 py-1.5 bg-accent/40 border-b border-border/60 flex items-center justify-between gap-2 flex-wrap shrink-0 text-[11px]">
            {item.type === "category-spending" && (
              <>
                <span className="text-muted-foreground font-medium">Chart style</span>
                <div className="inline-flex items-center gap-1">
                  {(["donut", "bar"] as const).map((mode) => {
                    const active = (item.settings?.chartType ?? "donut") === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        data-swatch="true"
                        onClick={() => onUpdateSettings(item.id, { chartType: mode })}
                        className={cn(
                          "px-2 py-0.5 rounded-md font-medium capitalize transition-colors cursor-pointer",
                          active
                            ? "bg-primary text-primary-foreground"
                            : "bg-background/80 text-muted-foreground hover:text-foreground border border-border/60"
                        )}
                      >
                        {mode}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {item.type === "recent-transactions" && (
              <>
                <span className="text-muted-foreground font-medium">Show</span>
                <div className="inline-flex items-center gap-1">
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "expense", label: "Expenses" },
                      { id: "income", label: "Income" },
                    ] as const
                  ).map((opt) => {
                    const active = (item.settings?.txFilter ?? "all") === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-swatch="true"
                        onClick={() => onUpdateSettings(item.id, { txFilter: opt.id })}
                        className={cn(
                          "px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer",
                          active
                            ? "bg-primary text-primary-foreground"
                            : "bg-background/80 text-muted-foreground hover:text-foreground border border-border/60"
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {item.type === "net-worth" && (
              <>
                <span className="text-muted-foreground font-medium">Metric</span>
                <div className="inline-flex items-center gap-1">
                  {(
                    [
                      { id: "net", label: "Net Worth" },
                      { id: "assets", label: "Assets Only" },
                    ] as const
                  ).map((opt) => {
                    const active = (item.settings?.balanceScope ?? "net") === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-swatch="true"
                        onClick={() => onUpdateSettings(item.id, { balanceScope: opt.id })}
                        className={cn(
                          "px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer",
                          active
                            ? "bg-primary text-primary-foreground"
                            : "bg-background/80 text-muted-foreground hover:text-foreground border border-border/60"
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {item.type === "savings-goals" && (
              <>
                <label htmlFor={`goal-pin-${item.id}`} className="text-muted-foreground font-medium">
                  Focus goal
                </label>
                <select
                  id={`goal-pin-${item.id}`}
                  value={typeof item.settings?.pinnedGoalId === "string" ? item.settings.pinnedGoalId : "all"}
                  onChange={(e) => onUpdateSettings(item.id, { pinnedGoalId: e.target.value })}
                  className="h-6 rounded-md border border-border/70 bg-background px-2 text-[11px] font-medium text-foreground max-w-[160px]"
                >
                  <option value="all">All Active Goals</option>
                  {availableGoals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        )}

        {/* Size-Container Body (`container-type: size`) */}
        <div
          ref={setBodyEl}
          className={cn(
            "widget-size-container relative flex-1 min-w-0 min-h-0 overflow-hidden flex flex-col",
            isSingleRowCompact ? "px-3.5 pb-2 pt-0" : "px-3.5 pb-3.5 pt-1"
          )}
        >
          <WidgetSizeProvider
            widgetType={item.type}
            w={item.w}
            h={item.h}
            breakpoint={breakpoint}
            gridWidthPx={gridWidthPx}
            containerEl={bodyEl}
          >
            <WidgetErrorBoundary widgetTitle={title}>
              <MemoizedBody>{children}</MemoizedBody>
            </WidgetErrorBoundary>
          </WidgetSizeProvider>
        </div>

        {/* Edge & Corner Resize Handles (Edit Mode Only) */}
        {isEditing && def.resizable && (
          <>
            {/* Right edge handle (desktop & tablet pointer convenience) */}
            <div
              aria-hidden="true"
              onPointerDown={(e) => startResize(e, "e")}
              onPointerMove={moveResize}
              onPointerUp={endResize}
              onPointerCancel={cancelResize}
              className="hidden md:block absolute top-9 bottom-5 right-0 w-2 cursor-ew-resize z-20 hover:bg-primary/20 transition-colors touch-none"
            />

            {/* Bottom edge handle */}
            <div
              aria-hidden="true"
              onPointerDown={(e) => startResize(e, "s")}
              onPointerMove={moveResize}
              onPointerUp={endResize}
              onPointerCancel={cancelResize}
              className="hidden md:block absolute left-4 right-7 bottom-0 h-2 cursor-ns-resize z-20 hover:bg-primary/20 transition-colors touch-none"
            />

            {/* Primary accessible SE corner handle (pointer, touch >=44px on coarse, and keyboard arrow keys) */}
            <button
              type="button"
              aria-label={`Resize ${title} widget, currently ${item.w} columns by ${item.h} rows. Use arrow keys or drag to resize.`}
              onKeyDown={handleResizeKeyDown}
              onPointerDown={(e) => startResize(e, "se")}
              onPointerMove={moveResize}
              onPointerUp={endResize}
              onPointerCancel={cancelResize}
              className={cn(
                "touch-none absolute bottom-0 right-0 z-30 flex items-end justify-end p-1.5 cursor-nwse-resize rounded-tl-xl transition-colors",
                "w-8 h-8 max-md:w-11 max-md:h-11",
                "text-muted-foreground hover:text-primary focus-visible:text-primary bg-accent/65 hover:bg-primary/15 focus-visible:bg-primary/15",
                isResizing && "bg-primary text-primary-foreground"
              )}
            >
              <MoveDiagonal2 size={13} aria-hidden="true" />
            </button>
          </>
        )}
      </Card>
    </div>
  );
}
