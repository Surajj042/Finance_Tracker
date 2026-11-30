"use client";

import React from "react";
import { StickyNote, Edit3 } from "lucide-react";
import { WidgetConfig } from "../types";
import { cn } from "cn";

interface TextWidgetProps {
  widget: WidgetConfig;
  isEditing?: boolean;
  onEdit?: () => void;
}

export function TextWidget({ widget, isEditing, onEdit }: TextWidgetProps) {
  const content = widget.settings?.content || "";

  return (
    <div
      className={cn(
        "flex flex-col justify-between h-full w-full",
        !isEditing && "bg-card border border-border rounded-xl p-5 shadow-sm hover:border-border/80 transition-all"
      )}
    >
      <div className="space-y-3 flex-1 flex flex-col">
        {!isEditing && (
          <div className="flex items-center justify-between pb-2 border-b border-border/50">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-md bg-primary/10 text-primary">
                <StickyNote className="w-4 h-4" />
              </div>
              <h4 className="text-sm font-semibold tracking-tight text-foreground line-clamp-1">
                {widget.title || "Note"}
              </h4>
            </div>
            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                className="text-xs text-muted-foreground hover:text-foreground p-1 rounded hover:bg-accent transition-colors"
                title="Edit note"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          {content.trim() ? (
            <p className="text-sm text-foreground/85 leading-relaxed whitespace-pre-wrap break-words font-normal">
              {content}
            </p>
          ) : (
            <div className="h-full flex items-center justify-center p-3 text-center">
              <p className="text-xs text-muted-foreground/60 italic">
                {isEditing ? "Empty note (optional content)" : "No notes written yet. Click edit to write."}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
