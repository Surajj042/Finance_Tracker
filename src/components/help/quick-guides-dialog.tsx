"use client";

import React from "react";
import Link from "next/link";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { QuickGuide } from "@/lib/data/help-content";
import { CheckCircle2, Lightbulb, Clock, BookOpen } from "lucide-react";

interface QuickGuidesDialogProps {
  guide: QuickGuide | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function QuickGuidesDialog({
  guide,
  open,
  onOpenChange,
}: QuickGuidesDialogProps) {
  if (!guide) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto p-6 sm:p-8">
        <DialogHeader className="space-y-2 text-left border-b border-border/60 pb-4">
          <div className="flex items-center gap-2 text-xs font-medium text-primary uppercase tracking-wider">
            <BookOpen size={14} />
            <span>Essential Walkthrough</span>
            <span className="text-muted-foreground/60">•</span>
            <span className="text-muted-foreground flex items-center gap-1 font-normal">
              <Clock size={12} />
              {guide.readTime}
            </span>
          </div>
          <DialogTitle className="text-xl sm:text-2xl font-serif font-normal text-foreground">
            {guide.title}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground font-light leading-relaxed">
            {guide.summary}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-6 space-y-6">
          {guide.steps.map((step, idx) => (
            <div
              key={idx}
              className="flex gap-4 items-start rounded-xl p-4 bg-muted/30 border border-border/50 transition-colors hover:bg-muted/50"
            >
              <div className="flex-shrink-0 size-7 rounded-full bg-primary/10 text-primary flex items-center justify-center font-medium text-xs font-mono">
                {idx + 1}
              </div>
              <div className="space-y-1.5 flex-1 min-w-0">
                <h4 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <span>{step.title}</span>
                </h4>
                <p className="text-xs sm:text-sm text-muted-foreground font-light leading-relaxed">
                  {step.detail}
                </p>
                {step.tip && (
                  <div className="mt-2.5 flex items-start gap-2 p-2.5 rounded-lg bg-primary/5 border border-primary/15 text-xs text-foreground/80 font-normal">
                    <Lightbulb size={14} className="text-primary shrink-0 mt-0.5" />
                    <span className="leading-relaxed">
                      <strong className="text-primary font-medium">Pro Tip: </strong>
                      {step.tip}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 pt-4 border-t border-border/60 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 size={14} className="text-emerald-500" />
            Verified for FinSpace v2.1
          </span>
          <div className="flex items-center gap-2">
            {(guide.id === "guide-ai-api-keys" || guide.id === "guide-ollama-local") && (
              <Link
                href="/settings/ai"
                onClick={() => onOpenChange(false)}
                className="px-4 py-2 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-medium transition-colors"
              >
                Open AI &amp; Models Settings
              </Link>
            )}
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="px-4 py-2 rounded-lg bg-secondary text-secondary-foreground hover:bg-secondary/80 text-xs font-medium transition-colors cursor-pointer"
            >
              Done Reading
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
