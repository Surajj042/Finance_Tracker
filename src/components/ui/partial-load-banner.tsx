"use client";

import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";

function RetryRefreshButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.refresh()}
      className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 px-2 py-1 font-medium hover:bg-amber-500/15 transition-colors cursor-pointer shrink-0"
    >
      <RotateCcw size={12} aria-hidden="true" />
      Retry
    </button>
  );
}

/**
 * Surfaces partial server-fetch failures clearly instead of presenting
 * silent empty/zero fallback figures as real financial state.
 */
export function PartialLoadBanner({
  errors = [],
}: {
  errors?: string[];
}) {
  if (!errors || errors.length === 0) return null;

  return (
    <div
      role="alert"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200"
    >
      <div className="flex items-center gap-2 min-w-0">
        <AlertTriangle size={14} className="shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        <span>
          Some data failed to load (<strong>{errors.join(", ")}</strong>). Displayed figures may be incomplete.
        </span>
      </div>
      <RetryRefreshButton />
    </div>
  );
}
