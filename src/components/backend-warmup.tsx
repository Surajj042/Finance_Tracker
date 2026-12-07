"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

export const WARMUP_STORAGE_KEY = "finspace:last-warmup-ms";
export const WARMUP_INTERVAL_MS = 10 * 60 * 1000;

/**
 * Fires a single no-cors health ping on page load (throttled per tab session)
 * so a cold-sleeping backend begins booting before the user signs in or
 * triggers an authenticated data fetch.
 */
export function BackendWarmup({ apiUrl }: { apiUrl: string }) {
  useEffect(() => {
    const baseUrl = apiUrl.trim().replace(/\/+$/, "");
    if (!baseUrl || typeof fetch !== "function") return;

    const now = Date.now();
    try {
      const lastRaw = window.sessionStorage.getItem(WARMUP_STORAGE_KEY);
      const lastMs = lastRaw ? Number(lastRaw) : 0;
      if (Number.isFinite(lastMs) && lastMs > 0 && now - lastMs < WARMUP_INTERVAL_MS) {
        return;
      }
      window.sessionStorage.setItem(WARMUP_STORAGE_KEY, String(now));
    } catch {
      // sessionStorage can throw in restricted contexts; proceed with ping.
    }

    void fetch(`${baseUrl}/api/v1/healthz`, {
      mode: "no-cors",
      cache: "no-store",
      keepalive: true,
    }).catch(() => {});
  }, [apiUrl]);

  return null;
}

/**
 * Reveals a cold-start reassurance notice once a loading boundary or form
 * submission has been waiting longer than `delayMs` (default 3s).
 */
export function SlowWakeNotice({
  delayMs = 3000,
  compact = false,
}: {
  delayMs?: number;
  compact?: boolean;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setVisible(true), delayMs);
    return () => window.clearTimeout(id);
  }, [delayMs]);

  if (!visible) return null;

  if (compact) {
    return (
      <p
        role="status"
        aria-live="polite"
        className="mt-2 text-center text-xs text-muted-foreground"
      >
        Server is waking up from sleep — first load can take up to a minute.
      </p>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-xl border border-border/60 bg-card/70 px-4 py-2.5 text-sm text-muted-foreground flex items-center gap-2.5"
    >
      <Loader2 className="h-4 w-4 animate-spin shrink-0" />
      <span>Waking up server — first load after idle can take up to a minute.</span>
    </div>
  );
}
