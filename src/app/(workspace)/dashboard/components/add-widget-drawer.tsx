"use client";

import React, { useMemo, useState } from "react";
import { Check, Plus, Search, X } from "lucide-react";
import { Drawer } from "vaul";
import { WidgetErrorBoundary } from "@/components/dashboard/widget-primitives";
import { WidgetSizeProvider } from "@/components/dashboard/widget-size-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { estimateContainerPixels } from "@/lib/dashboard/grid-engine";
import {
  type BreakpointId,
  WIDGET_LIST,
  WIDGET_REGISTRY,
  type WidgetCategory,
  type WidgetType,
} from "@/lib/dashboard/widget-registry";
import {
  DashboardWidgetContent,
  type DashboardWidgetDataProps,
} from "./dashboard-widget-content";
import { cn } from "cn";

interface AddWidgetDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  breakpoint: BreakpointId;
  placedTypes: Set<WidgetType>;
  onAddWidget: (type: WidgetType) => void;
  widgetData: DashboardWidgetDataProps;
}

const CATEGORIES: Array<{ id: "all" | WidgetCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "core", label: "Core" },
  { id: "spending", label: "Spending" },
  { id: "planning", label: "Planning" },
  { id: "wealth", label: "Wealth" },
];

function WidgetPickerBody({
  breakpoint,
  placedTypes,
  onAddWidget,
  widgetData,
}: Omit<AddWidgetDrawerProps, "open" | "onOpenChange">) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"all" | WidgetCategory>("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return WIDGET_LIST.filter((entry) => {
      if (category !== "all" && entry.category !== category) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q) ||
        entry.id.toLowerCase().includes(q)
      );
    });
  }, [search, category]);

  const firstUnplaced = useMemo(
    () => filtered.find((w) => !placedTypes.has(w.id)) ?? filtered[0] ?? WIDGET_LIST[0],
    [filtered, placedTypes]
  );

  const [selectedId, setSelectedId] = useState<WidgetType>(firstUnplaced.id);
  const activeEntry =
    filtered.find((w) => w.id === selectedId) ?? firstUnplaced;

  const [previewEl, setPreviewEl] = useState<HTMLDivElement | null>(null);
  const defaultSpan = activeEntry.sizes[breakpoint].default;
  const previewPixels = estimateContainerPixels(defaultSpan.w, defaultSpan.h, breakpoint);
  const isPlaced = placedTypes.has(activeEntry.id);

  return (
    <div className="flex flex-col gap-3 min-h-0 flex-1">
      {/* Search + Category Pills */}
      <div className="space-y-2 shrink-0">
        <div className="relative">
          <Search
            size={15}
            aria-hidden="true"
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
          />
          <Input
            aria-label="Search dashboard widgets"
            placeholder="Search widgets (safe to spend, bills, goals)…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-0.5">
          {CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                data-swatch="true"
                onClick={() => setCategory(cat.id)}
                className={cn(
                  "px-2.5 py-1 rounded-full text-xs font-medium border shrink-0 transition-colors cursor-pointer",
                  active
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-accent/40 text-muted-foreground border-border/60 hover:text-foreground"
                )}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Split List + Live Default-Size Preview */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 min-h-0 flex-1 overflow-hidden">
        {/* Widget List */}
        <div className="md:col-span-6 overflow-y-auto pr-1 space-y-2 max-h-[34vh] md:max-h-[52vh]">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No widgets match &ldquo;{search}&rdquo;
            </div>
          ) : (
            filtered.map((entry) => {
              const placed = placedTypes.has(entry.id);
              const selected = entry.id === activeEntry.id;
              const defSize = entry.sizes[breakpoint].default;

              return (
                <div
                  key={entry.id}
                  onMouseEnter={() => setSelectedId(entry.id)}
                  onClick={() => setSelectedId(entry.id)}
                  className={cn(
                    "flex items-center justify-between gap-2 p-3 rounded-xl border transition-colors cursor-pointer",
                    selected
                      ? "border-primary/60 bg-primary/[0.06]"
                      : "border-border bg-card/60 hover:bg-accent/35"
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-foreground truncate">
                        {entry.title}
                      </span>
                      <span className="text-[10px] font-numbers px-1.5 py-0.5 rounded bg-accent text-muted-foreground shrink-0">
                        {defSize.w}×{defSize.h}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">
                      {entry.description}
                    </p>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant={placed ? "secondary" : "default"}
                    disabled={placed}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!placed) onAddWidget(entry.id);
                    }}
                    aria-label={placed ? `${entry.title} already added` : `Add ${entry.title}`}
                    className="shrink-0 gap-1 text-xs cursor-pointer"
                  >
                    {placed ? (
                      <>
                        <Check size={13} /> Added
                      </>
                    ) : (
                      <>
                        <Plus size={13} /> Add
                      </>
                    )}
                  </Button>
                </div>
              );
            })
          )}
        </div>

        {/* Live Preview Card at Default Size */}
        <div className="md:col-span-6 flex flex-col justify-between rounded-xl border border-border bg-accent/20 p-3.5 min-h-[230px]">
          <div className="flex items-center justify-between gap-2 mb-2 shrink-0">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Live Preview
              </span>
              <p className="text-xs text-muted-foreground">
                Default size: {defaultSpan.w} cols × {defaultSpan.h} rows
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              disabled={isPlaced}
              aria-label={isPlaced ? `${activeEntry.title} on dashboard` : `Insert ${activeEntry.title} from preview`}
              onClick={() => onAddWidget(activeEntry.id)}
              className="gap-1 text-xs cursor-pointer"
            >
              {isPlaced ? "On Dashboard" : `Add ${WIDGET_REGISTRY[activeEntry.id].title}`}
            </Button>
          </div>

          <div className="flex-1 flex items-center justify-center min-h-0 overflow-hidden">
            <Card
              className="w-full py-0 gap-0 flex flex-col overflow-hidden border-border bg-card shadow-xs pointer-events-none select-none"
              style={{
                height: `${Math.min(240, Math.max(150, previewPixels.height))}px`,
              }}
            >
              <div className="px-3.5 pt-2.5 pb-1 flex items-center justify-between shrink-0">
                <span className="text-xs font-medium text-muted-foreground truncate">
                  {activeEntry.title}
                </span>
                <span className="text-[10px] font-numbers text-muted-foreground">
                  {defaultSpan.w}×{defaultSpan.h}
                </span>
              </div>
              <div
                ref={setPreviewEl}
                className="widget-size-container flex-1 min-w-0 min-h-0 overflow-hidden px-3.5 pb-3 pt-0.5 flex flex-col"
              >
                <WidgetSizeProvider
                  widgetType={activeEntry.id}
                  w={defaultSpan.w}
                  h={defaultSpan.h}
                  breakpoint={breakpoint}
                  containerEl={previewEl}
                >
                  <WidgetErrorBoundary widgetTitle={activeEntry.title}>
                    <DashboardWidgetContent type={activeEntry.id} data={widgetData} />
                  </WidgetErrorBoundary>
                </WidgetSizeProvider>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AddWidgetDrawer(props: AddWidgetDrawerProps) {
  const { open, onOpenChange, breakpoint } = props;

  if (breakpoint === "mobile") {
    return (
      <Drawer.Root open={open} onOpenChange={onOpenChange}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-40 bg-black/50" />
          <Drawer.Content
            className="fixed bottom-0 left-0 right-0 z-50 flex flex-col rounded-t-2xl bg-background border-t border-border outline-none px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))]"
            style={{ maxHeight: "88dvh" }}
          >
            <div className="mx-auto my-2 h-1.5 w-10 rounded-full bg-muted-foreground/30 shrink-0" />
            <div className="flex items-center justify-between pb-2 shrink-0">
              <Drawer.Title className="text-base font-semibold">Add Widget</Drawer.Title>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close add widget sheet"
                className="min-h-11 min-w-11 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <WidgetPickerBody {...props} />
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[85vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Add Widget</DialogTitle>
        </DialogHeader>
        <WidgetPickerBody {...props} />
      </DialogContent>
    </Dialog>
  );
}
