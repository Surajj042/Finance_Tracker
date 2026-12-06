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
import { AlertTriangle, CheckCheck, ChevronRight, Copy, Trash2, TrendingUp, X } from "lucide-react";
import { toast } from "sonner";
import { dismissAnomaly, dismissAllAnomalies, deleteAllAnomalyTransactions, type AiAnomaly } from "@/app/(workspace)/dashboard/actions/ai-actions";
import { deleteTransaction } from "@/app/(workspace)/dashboard/actions";
import { ConfirmDialog } from "@/components/modals/confirm-dialog";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
import { Money } from "@/components/ui/money";
import { redactMonetaryText } from "@/lib/currency";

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
  const { isPrivacyMode } = usePrivacy();
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [showAll, setShowAll] = useState(false);
  const [txToDelete, setTxToDelete] = useState<AiAnomaly | null>(null);
  const [isDeleteAllOpen, setIsDeleteAllOpen] = useState(false);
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

  const handleDismissAll = () => {
    const ids = visible.map(a => a.id);
    setDismissed(prev => {
      const next = new Set(prev);
      ids.forEach(id => next.add(id));
      return next;
    });
    startTransition(async () => {
      try {
        await dismissAllAnomalies();
        toast.success("All anomaly alerts dismissed");
        router.refresh();
      } catch {
        setDismissed(prev => {
          const next = new Set(prev);
          ids.forEach(id => next.delete(id));
          return next;
        });
        toast.error("Failed to dismiss alerts");
      }
    });
  };

  const handleDeleteConfirmed = () => {
    if (!txToDelete) return;
    const a = txToDelete;
    setTxToDelete(null);
    setDismissed(prev => new Set(prev).add(a.id));
    startTransition(async () => {
      try {
        await deleteTransaction(a.transactionId);
        toast.success(a.merchant ? `Deleted ${a.merchant}` : "Transaction deleted");
        router.refresh();
      } catch {
        setDismissed(prev => {
          const next = new Set(prev);
          next.delete(a.id);
          return next;
        });
        toast.error("Failed to delete transaction");
      }
    });
  };

  const handleDeleteAllConfirmed = () => {
    setIsDeleteAllOpen(false);
    const ids = visible.map(a => a.id);
    setDismissed(prev => {
      const next = new Set(prev);
      ids.forEach(id => next.add(id));
      return next;
    });
    startTransition(async () => {
      try {
        const res = await deleteAllAnomalyTransactions();
        toast.success(`Deleted ${res.count} transactions`);
        router.refresh();
      } catch {
        setDismissed(prev => {
          const next = new Set(prev);
          ids.forEach(id => next.delete(id));
          return next;
        });
        toast.error("Failed to delete transactions");
      }
    });
  };

  const openTransaction = (a: AiAnomaly) => {
    const q = a.merchant ? `&q=${encodeURIComponent(a.merchant)}` : "";
    router.push(`/dashboard/transactions?tx=${a.transactionId}${q}`);
  };

  const displayed = showAll ? visible : visible.slice(0, 5);

  return (
    <div className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-3 sm:p-4 animate-in fade-in duration-200">
      {/* Title, meta, and action buttons */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-3">
        <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle size={16} className="text-amber-500 shrink-0" />
            <h3 className="text-sm font-medium whitespace-nowrap">Unusual Activity Alerts</h3>
          </div>
          <span className="text-xs text-muted-foreground sm:ml-1 sm:truncate">
            {visible.length} open · tap an alert to review
          </span>
        </div>
        <div className="flex items-center gap-1.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setIsDeleteAllOpen(true)}
            disabled={pending}
            className="inline-flex items-center gap-1.5 text-xs text-destructive hover:text-destructive font-medium transition-colors cursor-pointer disabled:opacity-50 px-2 py-1 rounded-md hover:bg-destructive/10"
            title="Delete all anomaly transactions"
          >
            <Trash2 size={13} />
            <span>Delete all</span>
          </button>
          <button
            type="button"
            onClick={handleDismissAll}
            disabled={pending}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground font-medium transition-colors cursor-pointer disabled:opacity-50 px-2 py-1 rounded-md hover:bg-amber-500/10"
            title="Dismiss all alerts"
          >
            <CheckCheck size={13} />
            <span>Dismiss all</span>
          </button>
        </div>
      </div>

      <div className="space-y-2">
        {displayed.map(a => {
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
                      {" "}— <Money cents={a.amount} />
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5 break-words">{isPrivacyMode ? redactMonetaryText(a.explanation) : a.explanation}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0 -mr-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setTxToDelete(a);
                  }}
                  disabled={pending}
                  title="Delete transaction"
                  aria-label="Delete transaction"
                  className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 disabled:opacity-50 cursor-pointer shrink-0 transition-colors"
                >
                  <Trash2 size={14} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDismiss(a.id);
                  }}
                  disabled={pending}
                  title="Dismiss alert"
                  aria-label="Dismiss alert"
                  className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent/40 disabled:opacity-50 cursor-pointer shrink-0 transition-colors"
                >
                  <X size={14} />
                </button>
                <ChevronRight size={14} className="text-muted-foreground/50 ml-0.5" aria-hidden />
              </div>
            </div>
          );
        })}
      </div>

      {visible.length > 5 && (
        <button
          type="button"
          onClick={() => setShowAll(v => !v)}
          className="mt-2.5 w-full py-1.5 text-center text-xs text-muted-foreground hover:text-foreground font-medium transition-colors cursor-pointer rounded-md hover:bg-amber-500/10"
        >
          {showAll ? "Show fewer alerts" : `Show ${visible.length - 5} more alerts`}
        </button>
      )}

      <ConfirmDialog
        open={Boolean(txToDelete)}
        onOpenChange={(open) => !open && setTxToDelete(null)}
        title="Delete Transaction"
        description={`Permanently delete this ${txToDelete?.merchant ? `"${txToDelete.merchant}" ` : ""}transaction (${txToDelete ? formatCurrency(txToDelete.amount) : ""})? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={handleDeleteConfirmed}
      />

      <ConfirmDialog
        open={isDeleteAllOpen}
        onOpenChange={(open) => !open && setIsDeleteAllOpen(false)}
        title="Delete All Anomaly Transactions"
        description={`Permanently delete all ${visible.length} transactions associated with these anomaly alerts? Account balances will be updated and this action cannot be undone.`}
        confirmLabel={`Delete All (${visible.length})`}
        variant="destructive"
        onConfirm={handleDeleteAllConfirmed}
      />
    </div>
  );
}
