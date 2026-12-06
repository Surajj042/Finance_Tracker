"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Edit2,
  GripVertical,
  Pin,
  PinOff,
  Plus,
  Trash2,
  Zap,
} from "lucide-react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Money } from "@/components/ui/money";
import { ConfirmDialog } from "@/components/modals/confirm-dialog";
import { useNavPlacement, useNavUser } from "@/components/layout/nav-shell";
import { TopNav } from "@/components/layout/top-nav";
import { GlobalSearch } from "@/components/layout/global-search";
import { PrivacyToggle } from "@/components/layout/privacy-toggle";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { usePreferences } from "@/components/providers/preferences-provider";
import { useNavPresets } from "@/components/presets/presets-context";
import { PresetEditorDialog, type PresetDraft } from "@/components/presets/preset-editor-dialog";
import {
  MAX_PINNED_PRESETS,
  getPresetColor,
  isEmojiIcon,
  reorderPresetList,
  type PresetItem,
} from "@/lib/presets";
import { transactionIconMap } from "@/lib/transaction-utils";
import {
  deletePresetAction,
  reorderPresetsAction,
  savePresetAction,
} from "@/app/(workspace)/dashboard/actions";

interface ManagePresetsClientProps {
  initialPresets: PresetItem[];
  accounts: Array<{ id: string; name: string; type?: string; isArchived?: boolean }>;
  categories: Array<{ id: string; name: string; type: string; icon?: string | null; color?: string | null }>;
  embedded?: boolean;
}

export function ManagePresetsClient({
  initialPresets,
  accounts,
  categories,
  embedded = false,
}: ManagePresetsClientProps) {
  const router = useRouter();
  const { navPlacement } = useNavPlacement();
  const navUser = useNavUser();
  const prefsCtx = usePreferences() as Partial<ReturnType<typeof usePreferences>> | undefined;
  const defaultCurrency = prefsCtx?.preferences?.currency || "NPR";

  const { presets: contextPresets, setPresets: setContextPresets, triggerLogPreset } = useNavPresets();
  const [localPresets, setLocalPresets] = useState<PresetItem[]>(
    contextPresets.length > 0 ? contextPresets : initialPresets
  );

  const [prevInitial, setPrevInitial] = useState(initialPresets);
  if (initialPresets !== prevInitial) {
    setPrevInitial(initialPresets);
    setLocalPresets(initialPresets);
  }

  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editorDraft, setEditorDraft] = useState<Partial<PresetDraft> | null>(null);
  const [deletingPreset, setDeletingPreset] = useState<PresetItem | null>(null);
  const [isReordering, setIsReordering] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const syncState = (next: PresetItem[]) => {
    setLocalPresets(next);
    setContextPresets(next);
  };

  const pinnedCount = useMemo(
    () => localPresets.filter((p) => p.pinned).length,
    [localPresets]
  );

  const commitOrder = async (next: PresetItem[], previous: PresetItem[]) => {
    syncState(next);
    try {
      setIsReordering(true);
      const updated = await reorderPresetsAction(next.map((p) => p.id));
      syncState(updated);
    } catch {
      syncState(previous);
      toast.error("Failed to save preset order");
    } finally {
      setIsReordering(false);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = localPresets.findIndex((p) => p.id === active.id);
    const to = localPresets.findIndex((p) => p.id === over.id);
    if (from >= 0 && to >= 0) {
      const next = reorderPresetList(localPresets, from, to);
      void commitOrder(next, localPresets);
    }
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= localPresets.length) return;
    const next = reorderPresetList(localPresets, index, target);
    void commitOrder(next, localPresets);
  };

  const handleTogglePin = async (preset: PresetItem) => {
    const nextPinned = !preset.pinned;
    if (nextPinned && pinnedCount >= MAX_PINNED_PRESETS) {
      toast.error(
        `You can pin up to ${MAX_PINNED_PRESETS} presets on your dashboard. Unpin one first.`
      );
      return;
    }
    try {
      const updated = await savePresetAction({
        id: preset.id,
        label: preset.label,
        amountMinor: preset.amountMinor,
        currency: preset.currency,
        type: preset.type,
        categoryId: preset.categoryId ?? null,
        accountId: preset.accountId,
        merchant: preset.merchant || preset.label,
        notes: preset.notes || null,
        tags: preset.tags || [],
        icon: preset.icon || null,
        color: preset.color || null,
        sortOrder: preset.sortOrder,
        pinned: nextPinned,
      });
      syncState(localPresets.map((p) => (p.id === preset.id ? updated : p)));
      toast.success(nextPinned ? `Pinned "${preset.label}"` : `Unpinned "${preset.label}"`);
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not update preset");
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingPreset) return;
    try {
      await deletePresetAction(deletingPreset.id);
      syncState(localPresets.filter((p) => p.id !== deletingPreset.id));
      toast.success(`Deleted "${deletingPreset.label}"`);
      setDeletingPreset(null);
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not delete preset");
    }
  };

  const content = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {!embedded && (
            <div className="flex items-center gap-2 mb-1">
              <Link href="/dashboard" className="text-xs text-muted-foreground hover:text-foreground">
                Dashboard
              </Link>
              <span className="text-xs text-muted-foreground">/</span>
              <span className="text-xs font-medium text-foreground">Manage Presets</span>
            </div>
          )}
          <h2 className={cn("font-medium tracking-tight", embedded ? "text-xl" : "text-2xl")}>
            One-Tap Presets
          </h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Drag or use arrows to reorder. Up to {MAX_PINNED_PRESETS} pinned presets appear in Add Transaction and the Dashboard widget ({pinnedCount}/{MAX_PINNED_PRESETS} pinned).
          </p>
        </div>
        <Button
          type="button"
          disabled={accounts.length === 0}
          onClick={() => {
            setEditorDraft({
              currency: defaultCurrency,
              pinned: pinnedCount < MAX_PINNED_PRESETS,
            });
            setIsEditorOpen(true);
          }}
          className="min-h-[44px] sm:min-h-[38px] bg-primary text-primary-foreground gap-1.5 cursor-pointer"
        >
          <Plus size={16} />
          New Preset
        </Button>
      </div>

      {localPresets.length === 0 ? (
        <div
          data-testid="manage-presets-empty"
          className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center space-y-4"
        >
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary mx-auto flex items-center justify-center">
            <Zap size={22} />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-base font-medium">Pin your first preset</h3>
            <p className="text-sm text-muted-foreground">
              Save recurring everyday purchases like{" "}
              <span className="inline-flex items-center gap-1 rounded-md border border-border bg-accent/60 px-2 py-0.5 text-foreground text-xs font-medium">
                ☕ Coffee • <Money cents={12000} currency={defaultCurrency} disablePeek />
              </span>{" "}
              so logging takes one tap.
            </p>
          </div>
          <div className="flex justify-center gap-2">
            <Button
              type="button"
              disabled={accounts.length === 0}
              onClick={() => {
                setEditorDraft({
                  label: "Coffee",
                  amountMinor: 12000,
                  currency: defaultCurrency,
                  type: "expense",
                  categoryId:
                    categories.find((c) => /dining|coffee|food/i.test(c.name) && c.type === "expense")?.id ||
                    categories.find((c) => c.type === "expense")?.id ||
                    null,
                  accountId: accounts[0]?.id || "",
                  merchant: "Coffee",
                  icon: "☕",
                  color: "#F59E0B",
                  pinned: true,
                });
                setIsEditorOpen(true);
              }}
              className="min-h-[44px] sm:min-h-[38px] bg-primary text-primary-foreground cursor-pointer"
            >
              Create Example Preset
            </Button>
          </div>
        </div>
      ) : (
        <DndContext id="manage-presets-dnd" sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={localPresets.map((p) => p.id)} strategy={verticalListSortingStrategy}>
            <div className="space-y-2.5" aria-busy={isReordering}>
              {localPresets.map((preset, index) => (
                <SortablePresetRow
                  key={preset.id}
                  preset={preset}
                  index={index}
                  total={localPresets.length}
                  onMove={handleMove}
                  onLog={() => void triggerLogPreset(preset)}
                  onTogglePin={() => void handleTogglePin(preset)}
                  onEdit={() => {
                    setEditorDraft({
                      id: preset.id,
                      label: preset.label,
                      amountMinor: preset.amountMinor,
                      currency: preset.currency,
                      type: preset.type,
                      categoryId: preset.categoryId ?? null,
                      accountId: preset.accountId,
                      merchant: preset.merchant || "",
                      notes: preset.notes || "",
                      tags: preset.tags || [],
                      icon: preset.icon ?? null,
                      color: preset.color ?? null,
                      pinned: preset.pinned,
                      sortOrder: preset.sortOrder,
                    });
                    setIsEditorOpen(true);
                  }}
                  onDelete={() => setDeletingPreset(preset)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <PresetEditorDialog
        open={isEditorOpen}
        onOpenChange={setIsEditorOpen}
        accounts={accounts}
        categories={categories}
        initialDraft={editorDraft}
        pinnedCount={pinnedCount}
        onSaved={(saved) => {
          const exists = localPresets.some((p) => p.id === saved.id);
          const next = exists
            ? localPresets.map((p) => (p.id === saved.id ? saved : p))
            : [...localPresets, saved];
          syncState(next);
          router.refresh();
        }}
      />

      <ConfirmDialog
        open={deletingPreset !== null}
        onOpenChange={(open) => !open && setDeletingPreset(null)}
        title="Delete Preset"
        description={`Delete "${deletingPreset?.label}"? Past transactions logged from this preset stay in your ledger.`}
        confirmLabel="Delete Preset"
        variant="destructive"
        onConfirm={handleDeleteConfirm}
      />
    </>
  );

  if (embedded) {
    return <div className="space-y-6">{content}</div>;
  }

  return (
    <div className="flex-1 min-h-0 bg-background text-foreground flex flex-col overflow-hidden">
      {navPlacement === "top" ? (
        <TopNav />
      ) : (
        <header className="h-16 border-b border-border flex items-center justify-between px-4 sm:px-6 lg:px-8 shrink-0 bg-card/50 backdrop-blur-md z-30">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/dashboard">
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Back to Dashboard">
                <ArrowLeft size={16} />
              </Button>
            </Link>
            <h1 className="text-lg font-medium tracking-tight truncate">Manage Presets</h1>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <PrivacyToggle />
            <GlobalSearch variant="top" />
            <NotificationDropdown />
            <ProfileDropdown user={navUser} />
          </div>
        </header>
      )}

      <div className="flex-1 overflow-y-auto w-full">
        <main className="px-4 sm:px-6 lg:px-8 py-6 max-w-4xl w-full mx-auto space-y-6">
          {content}
        </main>
      </div>
    </div>
  );
}

function SortablePresetRow({
  preset,
  index,
  total,
  onMove,
  onLog,
  onTogglePin,
  onEdit,
  onDelete,
}: {
  preset: PresetItem;
  index: number;
  total: number;
  onMove: (index: number, delta: -1 | 1) => void;
  onLog: () => void;
  onTogglePin: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: preset.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const accentColor = getPresetColor(preset);
  const LucideIcon =
    preset.icon && !isEmojiIcon(preset.icon)
      ? transactionIconMap[preset.icon]
      : preset.category?.icon && transactionIconMap[preset.category.icon]
        ? transactionIconMap[preset.category.icon]
        : null;

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-testid={`manage-preset-row-${preset.id}`}
      className={cn(
        "rounded-xl border border-border bg-card p-3 sm:p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 transition-shadow",
        isDragging && "shadow-xl ring-2 ring-primary/40 z-20 relative"
      )}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={`Drag to reorder ${preset.label}`}
          className="p-2 -ml-1 text-muted-foreground hover:text-foreground cursor-grab active:cursor-grabbing touch-none"
        >
          <GripVertical size={16} />
        </button>

        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-lg border"
          style={{
            backgroundColor: `${accentColor}1A`,
            color: accentColor,
            borderColor: `${accentColor}33`,
          }}
        >
          {isEmojiIcon(preset.icon) ? (
            <span aria-hidden="true">{preset.icon}</span>
          ) : LucideIcon ? (
            <LucideIcon size={18} />
          ) : (
            <Zap size={18} />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-sm text-foreground truncate">{preset.label}</span>
            {preset.pinned && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                <Pin size={10} /> Pinned
              </span>
            )}
            <span className="text-[11px] text-muted-foreground">
              Used {preset.useCount}x
            </span>
          </div>
          <p className="text-xs text-muted-foreground truncate mt-0.5">
            <Money
              cents={preset.amountMinor}
              currency={preset.currency}
              sign={preset.type === "income" ? "+" : ""}
              disablePeek
            />
            {" • "}
            {preset.category?.name || "Uncategorized"}
            {preset.account?.name ? ` • ${preset.account.name}` : ""}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0 ml-auto">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={index === 0}
          aria-label={`Move ${preset.label} up`}
          onClick={() => onMove(index, -1)}
          className="min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] cursor-pointer"
        >
          <ChevronUp size={15} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={index === total - 1}
          aria-label={`Move ${preset.label} down`}
          onClick={() => onMove(index, 1)}
          className="min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] cursor-pointer"
        >
          <ChevronDown size={15} />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onLog}
          className="min-h-[44px] sm:min-h-[34px] text-xs cursor-pointer"
        >
          Log
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label={preset.pinned ? `Unpin ${preset.label}` : `Pin ${preset.label}`}
          onClick={onTogglePin}
          className="min-h-[44px] sm:min-h-[34px] text-xs gap-1 cursor-pointer"
        >
          {preset.pinned ? <PinOff size={13} /> : <Pin size={13} />}
          <span className="hidden sm:inline">{preset.pinned ? "Unpin" : "Pin"}</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Edit ${preset.label}`}
          onClick={onEdit}
          className="min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] cursor-pointer"
        >
          <Edit2 size={14} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Delete ${preset.label}`}
          onClick={onDelete}
          className="min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] text-muted-foreground hover:text-destructive cursor-pointer"
        >
          <Trash2 size={14} />
        </Button>
      </div>
    </div>
  );
}
