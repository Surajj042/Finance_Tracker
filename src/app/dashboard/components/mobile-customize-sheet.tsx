"use client";

/**
 * Mobile dashboard customization: a touch-friendly bottom sheet that mirrors
 * the desktop drag-and-resize edit mode. Rows are drag-to-reorder via the
 * grip handle (dnd-kit) with up/down buttons as the no-drag fallback; size
 * chips resize widgets — on phones "small" compact cards render half-width.
 *
 * Mutations flow through the same layout state as desktop edit mode, so the
 * existing Save/Cancel pipeline (saveDashboardLayout) persists them.
 */

import React, { useState } from "react";
import {
  ChevronDown, ChevronUp, Copy, GripVertical, Plus, Settings, Smartphone, Trash, X,
} from "lucide-react";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { WidgetConfig, CardSize } from "@/components/dashboard/types";

interface MobileCustomizeSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  widgets: WidgetConfig[];
  onReorder: (from: number, to: number) => void;
  onResize: (id: string, size: CardSize) => void;
  onRemove: (id: string) => void;
  onDuplicate: (widget: WidgetConfig) => void;
  onConfigure: (widget: WidgetConfig) => void;
  onAddWidget: () => void;
  onReset: () => void;
  onDone: () => void;
  onCancel: () => void;
  isSaving?: boolean;
}

const SIZES: { value: CardSize; label: string }[] = [
  { value: "small", label: "S" },
  { value: "medium", label: "M" },
  { value: "large", label: "L" },
  { value: "full", label: "Full" },
];

export function MobileCustomizeSheet({
  open,
  onOpenChange,
  widgets,
  onReorder,
  onResize,
  onRemove,
  onDuplicate,
  onConfigure,
  onAddWidget,
  onReset,
  onDone,
  onCancel,
  isSaving = false,
}: MobileCustomizeSheetProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = widgets.findIndex(w => w.id === active.id);
    const to = widgets.findIndex(w => w.id === over.id);
    if (from >= 0 && to >= 0) onReorder(from, to);
  };

  return (
    <Sheet open={open} onOpenChange={(val) => !val && onCancel()}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="rounded-t-2xl max-h-[88dvh] px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center justify-between mb-1">
          <SheetTitle className="text-base font-semibold">Customize Dashboard</SheetTitle>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close customization"
            className="p-2 -m-2 rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
        <p className="text-xs text-muted-foreground mb-1">
          Drag <GripVertical size={11} className="inline -mt-0.5" /> to reorder, or use the arrows.
        </p>
        <p className="text-xs text-muted-foreground mb-4">
          On phones, <strong className="font-medium text-foreground">S</strong> shows compact cards
          half-width; M / L / Full take the full row. Sizes apply fully on tablets &amp; laptops.
        </p>
        <div className="flex items-center gap-1.5 mb-4 -mt-2">
          <Smartphone size={12} className="text-primary shrink-0" />
          <p className="text-[11px] text-muted-foreground">
            This is the <span className="text-foreground font-medium">phone layout</span> — saved
            separately, so your desktop dashboard is never affected.
          </p>
        </div>

        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={widgets.map(w => w.id)} strategy={verticalListSortingStrategy}>
            <div className="space-y-2.5 overflow-y-auto flex-1 min-h-0 pr-0.5">
              {widgets.map((widget, index) => (
                <SortableWidgetRow
                  key={widget.id}
                  widget={widget}
                  index={index}
                  total={widgets.length}
                  onReorder={onReorder}
                  onResize={onResize}
                  onRemove={onRemove}
                  onDuplicate={onDuplicate}
                  onConfigure={(w) => {
                    onOpenChange(false);
                    onConfigure(w);
                  }}
                />
              ))}

              {widgets.length === 0 && (
                <div className="p-6 text-center text-sm text-muted-foreground">
                  No widgets yet — add your first one below.
                </div>
              )}

              <button
                type="button"
                onClick={onAddWidget}
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-border py-3.5 text-sm font-medium text-primary hover:bg-primary/5 transition-colors cursor-pointer"
              >
                <Plus size={16} /> Add Widget
              </button>
            </div>
          </SortableContext>
        </DndContext>

        <div className="shrink-0 flex items-center gap-2.5 pt-4 mt-3 border-t border-border">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            className="flex-1 cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={onReset}
            className="flex-1 text-muted-foreground hover:text-foreground cursor-pointer"
          >
            Default
          </Button>
          <Button
            type="button"
            onClick={onDone}
            disabled={isSaving}
            className="flex-1 bg-primary text-primary-foreground shadow-lg shadow-primary/25 cursor-pointer"
          >
            {isSaving ? "Saving…" : "Save Layout"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function SortableWidgetRow({
  widget,
  index,
  total,
  onReorder,
  onResize,
  onRemove,
  onDuplicate,
  onConfigure,
}: {
  widget: WidgetConfig;
  index: number;
  total: number;
  onReorder: (from: number, to: number) => void;
  onResize: (id: string, size: CardSize) => void;
  onRemove: (id: string) => void;
  onDuplicate: (widget: WidgetConfig) => void;
  onConfigure: (widget: WidgetConfig) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: widget.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`rounded-xl border border-border bg-background/60 p-3 ${
        isDragging ? "opacity-70 z-20 ring-2 ring-primary/40 shadow-lg" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {/* Drag handle — only this grip starts a drag, so the rest of the
              row keeps normal touch scrolling/tapping */}
          <button
            type="button"
            aria-label={`Drag to reorder ${widget.title}`}
            className="touch-none p-1 -m-1 rounded-md text-muted-foreground/60 hover:text-foreground cursor-grab active:cursor-grabbing shrink-0"
            {...attributes}
            {...listeners}
          >
            <GripVertical size={15} />
          </button>
          <span className="text-sm font-medium truncate">
            {widget.title || widget.type}
          </span>
        </div>
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => onReorder(index, index - 1)}
            disabled={index === 0}
            aria-label={`Move ${widget.title} up`}
            className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-30 cursor-pointer"
          >
            <ChevronUp size={16} />
          </button>
          <button
            type="button"
            onClick={() => onReorder(index, index + 1)}
            disabled={index === total - 1}
            aria-label={`Move ${widget.title} down`}
            className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent disabled:opacity-30 cursor-pointer"
          >
            <ChevronDown size={16} />
          </button>
          <button
            type="button"
            onClick={() => onConfigure(widget)}
            aria-label={`Configure ${widget.title}`}
            className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
          >
            <Settings size={15} />
          </button>
          <button
            type="button"
            onClick={() => onDuplicate(widget)}
            aria-label={`Duplicate ${widget.title}`}
            className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
          >
            <Copy size={15} />
          </button>
          <button
            type="button"
            onClick={() => onRemove(widget.id)}
            aria-label={`Remove ${widget.title}`}
            className="p-2 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
          >
            <Trash size={15} />
          </button>
        </div>
      </div>

      {/* Size chips */}
      <div className="mt-2.5 grid grid-cols-4 gap-1.5">
        {SIZES.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            onClick={() => onResize(widget.id, value)}
            className={`py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
              widget.size === value
                ? "bg-primary/10 border-primary/40 text-primary font-semibold"
                : "border-border bg-accent/30 text-muted-foreground hover:bg-accent"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
