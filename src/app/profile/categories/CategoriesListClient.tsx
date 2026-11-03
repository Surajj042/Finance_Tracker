"use client";

import React, { useState, useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tag, Trash2, Search, Plus, Filter, TrendingDown, TrendingUp, CheckCircle2 } from "lucide-react";
import { deleteCategory } from "@/app/dashboard/actions";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/modals/confirm-dialog";

export interface CategoryItem {
  id: string;
  name: string;
  type: string;
  icon?: string | null;
  color?: string | null;
}

export function CategoriesListClient({ categories }: { categories: CategoryItem[] }) {
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<"all" | "expense" | "income">("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<{ id: string; name: string } | null>(null);

  const stats = useMemo(() => {
    const expenses = categories.filter((c) => c.type === "expense").length;
    const income = categories.filter((c) => c.type === "income").length;
    return { total: categories.length, expenses, income };
  }, [categories]);

  const filteredCategories = useMemo(() => {
    return categories.filter((cat) => {
      const matchesSearch = cat.name.toLowerCase().includes(search.toLowerCase());
      const matchesType = filterType === "all" || cat.type === filterType;
      return matchesSearch && matchesType;
    });
  }, [categories, search, filterType]);

  const confirmDelete = async () => {
    if (!categoryToDelete) return;
    try {
      setDeletingId(categoryToDelete.id);
      await deleteCategory(categoryToDelete.id);
      toast.success(`Category "${categoryToDelete.name}" deleted`);
      setCategoryToDelete(null);
    } catch {
      toast.error(`Failed to delete category "${categoryToDelete.name}"`);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Category Summary Metric Cards */}
      <div className="grid grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl border border-border/70 bg-card/50 flex flex-col justify-between">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Total Categories</p>
          <p className="text-xl sm:text-2xl font-bold font-numbers text-foreground mt-1">{stats.total}</p>
        </div>
        <div className="p-3.5 rounded-xl border border-rose-500/20 bg-rose-500/5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium text-rose-500/90 uppercase tracking-wider">Expense Envelopes</p>
            <TrendingDown size={14} className="text-rose-500" />
          </div>
          <p className="text-xl sm:text-2xl font-bold font-numbers text-rose-500 mt-1">{stats.expenses}</p>
        </div>
        <div className="p-3.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium text-emerald-500/90 uppercase tracking-wider">Income Streams</p>
            <TrendingUp size={14} className="text-emerald-500" />
          </div>
          <p className="text-xl sm:text-2xl font-bold font-numbers text-emerald-500 mt-1">{stats.income}</p>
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
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-background border border-border rounded-lg placeholder:text-muted-foreground/60 focus:outline-hidden focus:ring-1 focus:ring-primary"
          />
        </div>

        <div className="flex items-center gap-1 bg-muted/60 p-1 rounded-lg self-end sm:self-auto">
          {(["all", "expense", "income"] as const).map((type) => (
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
          return (
            <div
              key={cat.id}
              className="flex items-center justify-between p-3.5 border border-border/80 bg-card/60 hover:bg-card hover:border-primary/40 rounded-xl transition-all shadow-2xs group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                    isIncome 
                      ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" 
                      : "bg-rose-500/10 text-rose-500 border-rose-500/20"
                  }`}
                >
                  <Tag size={15} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{cat.name}</p>
                  <p className="text-[10px] text-muted-foreground capitalize flex items-center gap-1 mt-0.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${isIncome ? "bg-emerald-500" : "bg-rose-500"}`} />
                    <span>{cat.type} Envelope</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Badge
                  variant="outline"
                  className={`text-[10px] uppercase font-semibold border ${
                    isIncome
                      ? "border-emerald-500/30 text-emerald-500 bg-emerald-500/5"
                      : "border-rose-500/30 text-rose-500 bg-rose-500/5"
                  }`}
                >
                  {cat.type}
                </Badge>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                  onClick={() => setCategoryToDelete({ id: cat.id, name: cat.name })}
                  title={`Delete ${cat.name}`}
                >
                  <Trash2 size={13} />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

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
