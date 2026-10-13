"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { GraduationCap, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface TrainingDockProps {
  onOpenTour: () => void;
  onOpenAddTransaction: () => void;
  onOpenAddGoal: () => void;
  onClose: () => void;
}

export function TrainingDock({
  onOpenTour,
  onOpenAddTransaction,
  onOpenAddGoal,
  onClose
}: TrainingDockProps) {
  const router = useRouter();

  return (
    <div className="fixed bottom-6 right-6 z-30 flex items-center gap-2">
      <div className="flex items-center gap-2 p-1.5 pl-3 rounded-2xl bg-card/95 border border-border/80 shadow-2xl backdrop-blur-xl">
        <button
          onClick={onOpenTour}
          className="flex items-center gap-2.5 text-xs font-semibold text-foreground hover:text-primary transition-colors cursor-pointer mr-1"
          title="Open Training Lab"
        >
          <div className="w-6 h-6 rounded-lg bg-primary/15 border border-primary/25 flex items-center justify-center text-primary">
            <GraduationCap size={14} />
          </div>
          <span className="hidden sm:inline">Training Lab</span>
          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-primary/10 text-primary">
            3 Practice Lessons
          </span>
        </button>

        <div className="h-4 w-px bg-border/80 hidden sm:block" />

        <div className="hidden sm:flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/dashboard/accounts")}
            className="h-7 px-2 text-[11px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            + Account
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onOpenAddTransaction}
            className="h-7 px-2 text-[11px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            + Transaction
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onOpenAddGoal}
            className="h-7 px-2 text-[11px] font-medium text-muted-foreground hover:text-foreground cursor-pointer"
          >
            + Goal
          </Button>
        </div>

        <button
          onClick={onClose}
          className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors ml-1 cursor-pointer"
          title="Dismiss Training Dock"
        >
          <X size={13} />
        </button>
      </div>
    </div>
  );
}
