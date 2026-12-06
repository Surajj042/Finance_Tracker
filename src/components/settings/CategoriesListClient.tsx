"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogDescription, 
  DialogFooter 
} from "@/components/ui/dialog";
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from "@/components/ui/select";
import { Tag, Trash2, Edit2, Search, TrendingDown, TrendingUp, ArrowRightLeft, Check } from "lucide-react";
import { deleteCategory, saveCategory } from "@/app/(workspace)/dashboard/actions";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/modals/confirm-dialog";

export interface CategoryItem {
  id: string;
  name: string;
  type: string;
  icon?: string | null;
  color?: string | null;
}

const CATEGORY_COLORS = [
  { value: "#EF4444", label: "Red" },
  { value: "#F97316", label: "Orange" },
  { value: "#F59E0B", label: "Amber" },
  { value: "#10B981", label: "Emerald" },
  { value: "#06B6D4", label: "Cyan" },
  { value: "#3B82F6", label: "Blue" },
  { value: "#8B5CF6", label: "Purple" },
  { value: "#EC4899", label: "Pink" },
];

export function CategoriesListClient({ categories }: { categories: CategoryItem[] }) {
  const router = useRouter();
  const [localCategories, setLocalCategories] = useState(categories);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<"all" | "expense" | "income" | "transfer">("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<{ id: string; name: string } | null>(null);

  // Edit category modal states
  const [editingCategory, setEditingCategory] = useState<CategoryItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editType, setEditType] = useState<string>("expense");
  const [editColor, setEditColor] = useState<string>("");
  const [isSaving, setIsSaving] = useState(false);

  const [prevCategories, setPrevCategories] = useState(categories);
  if (categories !== prevCategories) {
    setPrevCategories(categories);
    setLocalCategories(categories);
  }

  const stats = useMemo(() => {
    const expenses = localCategories.filter((c) => c.type === "expense").length;
    const income = localCategories.filter((c) => c.type === "income").length;
    const transfers = localCategories.filter((c) => c.type === "transfer").length;
    return { total: localCategories.length, expenses, income, transfers };
  }, [localCategories]);

  const filteredCategories = useMemo(() => {
    return localCategories.filter((cat) => {
      const matchesSearch = cat.name.toLowerCase().includes(search.toLowerCase());
      const matchesType = filterType === "all" || cat.type === filterType;
      return matchesSearch && matchesType;
    });
  }, [localCategories, search, filterType]);

  const openEdit = (cat: CategoryItem) => {
    setEditingCategory(cat);
    setEditName(cat.name);
    setEditType(cat.type);
    setEditColor(cat.color || "");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory || !editName.trim()) return;

    try {
      setIsSaving(true);
      await saveCategory({
        id: editingCategory.id,
        name: editName.trim(),
        type: editType,
        color: editColor || undefined,
        icon: editingCategory.icon || undefined,
      });

      setLocalCategories((prev) =>
        prev.map((c) =>
          c.id === editingCategory.id
            ? { ...c, name: editName.trim(), type: editType, color: editColor }
            : c
        )
      );

      toast.success(`Category "${editName.trim()}" updated`);
      setEditingCategory(null);
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : `Failed to update category "${editingCategory.name}"`);
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!categoryToDelete) return;
    try {
      setDeletingId(categoryToDelete.id);
      await deleteCategory(categoryToDelete.id);
      setLocalCategories((prev) => prev.filter((c) => c.id !== categoryToDelete.id));
      toast.success(`Category "${categoryToDelete.name}" deleted`);
      setCategoryToDelete(null);
      router.refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : `Failed to delete category "${categoryToDelete.name}"`);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Category Summary Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-card ring-1 ring-foreground/10 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-muted-foreground">Total Categories</p>
            <div className="size-7 rounded-lg bg-accent/70 text-muted-foreground flex items-center justify-center">
              <Tag size={14} />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-semibold font-numbers text-foreground">{stats.total}</p>
        </div>
        <div className="p-4 rounded-xl bg-card ring-1 ring-foreground/10 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-muted-foreground">Expense</p>
            <div className="size-7 rounded-lg bg-accent/70 text-muted-foreground flex items-center justify-center">
              <TrendingDown size={14} />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-semibold font-numbers text-foreground">{stats.expenses}</p>
        </div>
        <div className="p-4 rounded-xl bg-card ring-1 ring-foreground/10 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-muted-foreground">Income</p>
            <div className="size-7 rounded-lg bg-accent/70 text-muted-foreground flex items-center justify-center">
              <TrendingUp size={14} />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-semibold font-numbers text-foreground">{stats.income}</p>
        </div>
        <div className="p-4 rounded-xl bg-card ring-1 ring-foreground/10 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-muted-foreground">Transfers</p>
            <div className="size-7 rounded-lg bg-accent/70 text-muted-foreground flex items-center justify-center">
              <ArrowRightLeft size={14} />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-semibold font-numbers text-foreground">{stats.transfers}</p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-2 bg-card/40 border border-border/80 rounded-xl">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/60 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search categories..."
            className="w-full pl-8 pr-3 py-1.5 text-base lg:text-xs bg-background border border-border rounded-lg placeholder:text-muted-foreground/60 focus:outline-hidden focus:ring-1 focus:ring-primary"
          />
        </div>

        <div className="flex items-center gap-1 bg-muted/60 p-1 rounded-lg self-end sm:self-auto">
          {(["all", "expense", "income", "transfer"] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setFilterType(type)}
              className={`px-3 py-1 rounded-md text-xs font-medium capitalize transition-all cursor-pointer ${
                filterType === type
                  ? "bg-background text-foreground shadow-2xs font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {/* Empty State */}
      {filteredCategories.length === 0 && (
        <div className="p-8 border border-border/80 border-dashed bg-card/20 rounded-2xl text-center space-y-2">
          <Tag className="w-8 h-8 mx-auto text-muted-foreground/40 mb-2" />
          <p className="text-sm font-medium text-foreground">No matching categories</p>
          <p className="text-xs text-muted-foreground">Try clearing your search query or filter parameters.</p>
        </div>
      )}

      {/* Categories Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {filteredCategories.map((cat) => {
          const isIncome = cat.type === "income";
          const isTransfer = cat.type === "transfer";
          const typeTone = isIncome
            ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
            : isTransfer
            ? "bg-slate-500/10 text-slate-400 border-slate-500/20"
            : "bg-rose-500/10 text-rose-500 border-rose-500/20";
          const badgeTone = isIncome
            ? "border-emerald-500/30 text-emerald-800 dark:text-emerald-300 bg-emerald-500/5"
            : isTransfer
            ? "border-slate-500/30 text-slate-700 dark:text-slate-300 bg-slate-500/5"
            : "border-rose-500/30 text-rose-700 dark:text-rose-300 bg-rose-500/5";
          const fallbackColor = isIncome ? "#10B981" : isTransfer ? "#64748B" : "#F43F5E";
          return (
            <div
              key={cat.id}
              className="flex items-center justify-between p-3.5 border border-border/80 bg-card/60 hover:bg-card hover:border-primary/40 rounded-xl transition-all shadow-2xs group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${typeTone}`}
                  style={cat.color ? { color: cat.color, backgroundColor: `${cat.color}15`, borderColor: `${cat.color}30` } : undefined}
                >
                  {isTransfer ? <ArrowRightLeft size={15} /> : <Tag size={15} />}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{cat.name}</p>
                  <p className="text-[10px] text-muted-foreground capitalize flex items-center gap-1 mt-0.5">
                    <span 
                      className="w-1.5 h-1.5 rounded-full" 
                      style={{ backgroundColor: cat.color || fallbackColor }}
                    />
                    <span>{cat.type} Envelope</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Badge
                  variant="outline"
                  className={`text-[10px] uppercase font-semibold border text-foreground/90 ${!cat.color ? badgeTone : ""}`}
                  style={cat.color ? { borderColor: `${cat.color}50`, backgroundColor: `${cat.color}12` } : undefined}
                >
                  {cat.type}
                </Badge>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 max-lg:min-h-[44px] max-lg:min-w-[44px] text-muted-foreground hover:text-foreground lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                  onClick={() => openEdit(cat)}
                  title={`Edit ${cat.name}`}
                  aria-label={`Edit ${cat.name}`}
                >
                  <Edit2 size={13} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 max-lg:min-h-[44px] max-lg:min-w-[44px] text-muted-foreground hover:text-destructive lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                  onClick={() => setCategoryToDelete({ id: cat.id, name: cat.name })}
                  title={`Delete ${cat.name}`}
                  aria-label={`Delete ${cat.name}`}
                >
                  <Trash2 size={13} />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Edit Category Dialog */}
      <Dialog open={Boolean(editingCategory)} onOpenChange={(open) => !open && setEditingCategory(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Category</DialogTitle>
            <DialogDescription>
              Modify category name, envelope type, or tag color.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEdit} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <label htmlFor="edit-category-name" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Category Name
              </label>
              <Input
                id="edit-category-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Category name"
                required
                className="h-10 rounded-xl bg-background px-3.5"
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="edit-category-type" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Envelope Type
              </label>
              <Select value={editType} onValueChange={(val) => { if (val) setEditType(val); }}>
                <SelectTrigger id="edit-category-type" className="h-10 rounded-xl bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="expense">Expense Envelope</SelectItem>
                  <SelectItem value="income">Income Stream</SelectItem>
                  <SelectItem value="transfer">Transfer</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Tag Color
                </label>
                {editColor && (
                  <button
                    type="button"
                    onClick={() => setEditColor("")}
                    className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Reset color
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2.5 flex-wrap pt-1">
                {CATEGORY_COLORS.map((color) => {
                  const isSelected = editColor?.toLowerCase() === color.value.toLowerCase();
                  return (
                    <button
                      key={color.value}
                      type="button"
                      onClick={() => setEditColor(color.value)}
                      className={`w-7 h-7 rounded-full transition-all cursor-pointer flex items-center justify-center border ${
                        isSelected 
                          ? "ring-2 ring-primary ring-offset-2 ring-offset-background scale-110 border-transparent shadow-xs" 
                          : "border-border/60 hover:scale-105"
                      }`}
                      style={{ backgroundColor: color.value }}
                      title={color.label}
                      aria-label={color.label}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <DialogFooter className="pt-4 gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-xl px-4"
                onClick={() => setEditingCategory(null)}
                disabled={isSaving}
              >
                Cancel
              </Button>
              <Button type="submit" className="h-10 rounded-xl px-4" disabled={isSaving || !editName.trim()}>
                {isSaving ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Category Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(categoryToDelete)}
        onOpenChange={(open) => !open && setCategoryToDelete(null)}
        title="Delete Category"
        description={`Are you sure you want to delete category "${categoryToDelete?.name}"? Historical transactions assigned to this category will have their category unlinked.`}
        confirmLabel="Delete Category"
        variant="destructive"
        isLoading={Boolean(deletingId)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
