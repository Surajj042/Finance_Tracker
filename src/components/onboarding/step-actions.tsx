"use client";

import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { StepActionProps } from "./types";

export function StepActions({
  onBack,
  onSkip,
  onNext,
  nextLabel = "Continue",
  skipLabel = "Skip for now",
  saving = false,
  error,
  nextDisabled = false,
  hideBack = false,
}: StepActionProps) {
  return (
    <div className="mt-6 border-t border-border/60 pt-4 pb-[env(safe-area-inset-bottom)] sm:pb-0">
      {error && (
        <p
          role="alert"
          className="mb-3 rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {!hideBack && onBack && (
            <Button type="button" variant="ghost" size="sm" onClick={onBack} className="gap-1.5">
              <ArrowLeft className="size-3.5" />
              Back
            </Button>
          )}
          {onSkip && (
            <button
              type="button"
              onClick={onSkip}
              className="px-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {skipLabel}
            </button>
          )}
        </div>
        <Button
          type="button"
          onClick={onNext}
          disabled={saving || nextDisabled}
          className="min-w-28 gap-2"
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : null}
          {nextLabel}
          {!saving && <ArrowRight className="size-4" />}
        </Button>
      </div>
    </div>
  );
}
