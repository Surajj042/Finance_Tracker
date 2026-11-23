"use client";

/**
 * Feature 3 — Unusual Spending Alerts card on the Dashboard. Flags come from
 * the deterministic statistical engine (z-scores, spikes, duplicates); the
 * text is the grounded explanation persisted by the backend.
 *
 * Each alert row is interactive: tapping it opens the flagged transaction in
 * the edit sheet on the Transactions page (?tx=<id> deep link); the X dismisses.
 */

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ChevronRight, Copy, TrendingUp, X } from "lucide-react";
import { toast } from "sonner";
import { dismissAnomaly, type AiAnomaly } from "@/app/dashboard/actions/ai-actions";
import { usePreferences } from "@/components/providers/preferences-provider";

const TYPE_ICON: Record<AiAnomaly["anomalyType"], React.ElementType> = {
  amount_outlier: TrendingUp,
  category_spike: AlertTriangle,
  duplicate_charge: Copy,
};

const SEVERITY_STYLES: Record<AiAnomaly["severity"], string> = {
  high: "border-destructive/40 bg-destructive/10",
  medium: "border-amber-500/40 bg-amber-500/10",
  low: "border-border bg-accent/30",
};

export function AnomalyAlertsCard({ anomalies }: { anomalies: AiAnomaly[] }) {
  const router = useRouter();
  const { formatCurrency } = usePreferences();
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();
  const visible = anomalies.filter(a => !dismissed.has(a.id));

  if (visible.length === 0) return null;

  const handleDismiss = (id: string) => {
    setDismissed(prev => new Set(prev).add(id)); // optimistic
    startTransition(async () => {
      try {
        await dismissAnomaly(id);
      } catch {
        setDismissed(prev => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        toast.error("Could not dismiss the alert");
      }
    });
  };

  const openTransaction = (a: AiAnomaly) => {
    const q = a.merchant ? `&q=${encodeURIComponent(a.merchant)}` : "";
    router.push(`/dashboard/transactions?tx=${a.transactionId}${q}`);
  };

  return (
    <div className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-3 sm:p-4 animate-in fade-in duration-200">
      {/* Title and meta stack on phones so the heading never wraps awkwardly */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2 mb-3">
        <div className="flex items-center gap-2">
          <AlertTriangle size={16} className="text-amber-500 shrink-0" />
          <h3 className="text-sm font-medium whitespace-nowrap">Unusual Spending Alerts</h3>
        </div>
        <span className="text-xs text-muted-foreground sm:ml-1 sm:truncate">
          {visible.length} open · tap an alert to review the transaction
        </span>
      </div>
      <div className="space-y-2">
        {visible.slice(0, 5).map(a => {
          const Icon = TYPE_ICON[a.anomalyType] ?? AlertTriangle;
          return (
            <div
              key={a.id}
              role="button"
              tabIndex={0}
              onClick={() => openTransaction(a)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  openTransaction(a);
                }
              }}
              aria-label={`Show ${a.merchant ?? "this"} transaction in Transactions`}
              className={`flex items-start justify-between gap-2 sm:gap-3 rounded-lg border p-3 cursor-pointer transition-all hover:border-destructive/50 hover:bg-destructive/[0.04] focus-visible:outline-2 focus-visible:outline-primary ${SEVERITY_STYLES[a.severity]}`}
            >
              <div className="flex gap-2.5 min-w-0">
                <Icon size={16} className="mt-0.5 shrink-0 text-amber-500" />
                <div className="min-w-0">
                  <p className="text-sm font-medium break-words">
                    {a.merchant ?? "Unknown merchant"}
                    {a.categoryName ? ` · ${a.categoryName}` : ""}
                    <span className="text-muted-foreground font-normal font-numbers">
                      {" "}— {formatCurrency(a.amount)}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5 break-words">{a.explanation}</p>
                </div>
              </div>
              <div className="flex items-center gap-0.5 shrink-0 -mr-1.5">
                <ChevronRight size={14} className="text-muted-foreground/50" aria-hidden />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDismiss(a.id);
                  }}
                  disabled={pending}
                  title="Dismiss"
                  aria-label="Dismiss alert"
                  className="p-2 -m-1.5 rounded-md text-muted-foreground hover:text-foreground disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
