"use client";

/**
 * Mobile dashboard customization: a touch-friendly bottom drawer (vaul) that
 * can be dragged up/down so the user sees the live dashboard beneath it.
 * Rows are drag-to-reorder via the grip handle (dnd-kit); size chips resize
 * widgets — on phones "small" compact cards render half-width.
 *
 * Mutations flow through the same layout state as desktop edit mode, so the
 * existing Save/Cancel pipeline (saveDashboardLayout) persists them.
 */

import React, { useState, useEffect } from "react";
import { Copy, GripVertical, Plus, Settings, Smartphone, Trash, X } from "lucide-react";
import { Drawer } from "vaul";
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

  const [snapPoint, setSnapPoint] = useState<number | string | null>(0.5);

  // Keep the background dashboard scrollable while the sheet is open.
  // Vaul applies `overflow: hidden` / `position: fixed` to <body> on some
  // browsers (notably Safari) when a drawer opens; we reset those so the user
  // can scroll the live dashboard behind the sheet while customizing widgets.
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = 'visible';
    document.body.style.overflowY = 'auto';
    document.body.style.position = 'static';
    document.body.style.top = '';
    document.body.style.left = '';
    document.body.style.height = '';
    document.body.style.touchAction = 'pan-y';
    return () => {
      // Let vaul handle its own cleanup on close
    };
  }, [open]);

  return (
    <Drawer.Root
      open={open}
      onOpenChange={(val) => { if (!val) onCancel(); else onOpenChange(true); }}
      snapPoints={[0.5, 1]}
      activeSnapPoint={snapPoint}
      setActiveSnapPoint={setSnapPoint}
      disablePreventScroll={false}
    >
      <Drawer.Portal>
        {/* Overlay is pointer-events-none so the background dashboard stays scrollable/interactable while the sheet is open. Sheet content (z-50) captures its own events. */}
        <Drawer.Overlay className="fixed inset-0 z-40 bg-black/20 pointer-events-none" />
        <Drawer.Content
          className="fixed bottom-0 left-0 right-0 z-50 flex flex-col rounded-t-2xl bg-background border-t border-border outline-none [touch-action:pan-y]"
          style={{ maxHeight: "85dvh" }}
        >
          {/* Drag handle pill */}
          <div className="mx-auto mt-3 mb-1 h-1.5 w-10 rounded-full bg-muted-foreground/25 shrink-0" />

          {/* Header */}
          <div className="flex items-center justify-between px-4 pt-1 pb-2 shrink-0">
            <Drawer.Title className="text-base font-semibold">Customize Dashboard</Drawer.Title>
            <button
              type="button"
              onClick={onCancel}
              aria-label="Close customization"
              className="min-h-11 min-w-11 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          {/* Hint row */}
          <div className="flex items-center gap-1.5 px-4 pb-3 shrink-0">
            <Smartphone size={12} className="text-primary shrink-0" />
            <p className="text-[11px] text-muted-foreground">
              <span className="text-foreground font-medium">Mobile & tablet layout</span> — drag{" "}
              <GripVertical size={11} className="inline -mt-0.5" /> to reorder. Drag this sheet up/down, or scroll the dashboard behind it, to preview your changes.
            </p>
          </div>

          {/* Scrollable widget list */}
          <div className="flex-1 overflow-y-auto px-4 min-h-0">
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={widgets.map(w => w.id)} strategy={verticalListSortingStrategy}>
                <div className="space-y-2.5 pb-2">
                  {widgets.map((widget, index) => (
                    <SortableWidgetRow
                      key={widget.id}
                      widget={widget}
                      index={index}
                      total={widgets.length}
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
          </div>

          {/* Footer actions */}
          <div className="shrink-0 flex items-center gap-2.5 px-4 py-3 border-t border-border pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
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
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

function SortableWidgetRow({
  widget,
  onResize,
  onRemove,
  onDuplicate,
  onConfigure,
}: {
  widget: WidgetConfig;
  index: number;
  total: number;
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
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {/* Drag handle — only this grip starts a drag */}
          <button
            type="button"
            aria-label={`Drag to reorder ${widget.title}`}
            className="touch-none min-h-11 min-w-11 flex items-center justify-center rounded-md text-muted-foreground/60 hover:text-foreground cursor-grab active:cursor-grabbing shrink-0"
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
            onClick={() => onConfigure(widget)}
            aria-label={`Configure ${widget.title}`}
            className="min-h-11 min-w-11 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
          >
            <Settings size={15} />
          </button>
          <button
            type="button"
            onClick={() => onDuplicate(widget)}
            aria-label={`Duplicate ${widget.title}`}
            className="min-h-11 min-w-11 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
          >
            <Copy size={15} />
          </button>
          <button
            type="button"
            onClick={() => onRemove(widget.id)}
            aria-label={`Remove ${widget.title}`}
            className="min-h-11 min-w-11 flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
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
            className={`min-h-11 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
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
