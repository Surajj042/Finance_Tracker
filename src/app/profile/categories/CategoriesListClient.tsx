"use client";

import React, { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tag, Trash2 } from "lucide-react";
import { deleteCategory } from "@/app/dashboard/actions";
import { toast } from "sonner";

interface CategoryItem {
  id: string;
  name: string;
  type: string;
}

export function CategoriesListClient({ categories }: { categories: CategoryItem[] }) {
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleDelete = async (id: string, name: string) => {
    try {
      setDeletingId(id);
      await deleteCategory(id);
      toast.success(`Deleted category "${name}"`);
    } catch {
      toast.error(`Failed to delete category "${name}"`);
    } finally {
      setDeletingId(null);
    }
  };

  if (categories.length === 0) {
    return (
      <div className="p-8 border border-border border-dashed bg-card/5 rounded-xl text-center">
        <Tag className="w-8 h-8 mx-auto text-muted-foreground mb-3 opacity-20" />
        <p className="text-sm text-muted-foreground">No custom categories found.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {categories.map((cat) => (
        <div
          key={cat.id}
          className="flex items-center justify-between p-4 border border-border bg-card/10 rounded-xl hover:border-border/80 transition-colors group"
        >
          <div className="flex items-center gap-3">
            <div
              className={`p-2 rounded-lg ${
                cat.type === "income" ? "bg-emerald-500/10" : "bg-rose-500/10"
              }`}
            >
              <Tag
                size={16}
                className={cat.type === "income" ? "text-emerald-500" : "text-rose-500"}
              />
            </div>
            <span className="font-medium text-foreground">{cat.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className={
                cat.type === "income"
                  ? "border-emerald-500/20 text-emerald-500 bg-emerald-500/5 capitalize"
                  : "border-rose-500/20 text-rose-500 bg-rose-500/5 capitalize"
              }
            >
              {cat.type}
            </Badge>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
              disabled={deletingId === cat.id}
              onClick={() => handleDelete(cat.id, cat.name)}
              title={`Delete ${cat.name}`}
            >
              <Trash2 size={14} className={deletingId === cat.id ? "animate-pulse" : ""} />
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
