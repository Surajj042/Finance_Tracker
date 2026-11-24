"use client";

import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Trash2, Loader2 } from "lucide-react";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "destructive" | "default";
  onConfirm: () => void | Promise<void>;
  isLoading?: boolean;
  confirmDisabled?: boolean;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "destructive",
  onConfirm,
  isLoading: externalLoading,
  confirmDisabled = false,
}: ConfirmDialogProps) {
  const [internalLoading, setInternalLoading] = useState(false);
  const loading = externalLoading ?? internalLoading;

  const handleConfirm = async () => {
    try {
      setInternalLoading(true);
      await onConfirm();
      onOpenChange(false);
    } catch {
      // Errors handled by caller or toasts
    } finally {
      setInternalLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md p-6 border-border bg-card">
        <DialogHeader className="space-y-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                variant === "destructive"
                  ? "bg-rose-500/10 text-rose-500 border border-rose-500/20"
                  : "bg-primary/10 text-primary border border-primary/20"
              }`}
            >
              {variant === "destructive" ? <Trash2 size={20} /> : <AlertTriangle size={20} />}
            </div>
            <div>
              <DialogTitle className="text-lg font-medium text-foreground tracking-tight">
                {title}
              </DialogTitle>
            </div>
          </div>
          {typeof description === "string" ? (
            <DialogDescription className="text-xs text-muted-foreground leading-relaxed pt-1">
              {description}
            </DialogDescription>
          ) : (
            <div className="text-xs text-muted-foreground leading-relaxed pt-1">
              {description}
            </div>
          )}
        </DialogHeader>

        <DialogFooter className="flex-row justify-end gap-2 pt-4 border-t border-border/60 mt-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => onOpenChange(false)}
            className="cursor-pointer border-border text-xs"
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={variant === "destructive" ? "destructive" : "default"}
            size="sm"
            disabled={loading || confirmDisabled}
            onClick={handleConfirm}
            className="cursor-pointer text-xs gap-1.5"
          >
            {loading && <Loader2 size={13} className="animate-spin" />}
            <span>{confirmLabel}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

