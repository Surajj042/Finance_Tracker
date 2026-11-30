"use client";

import { useSyncExternalStore } from "react";

const DESKTOP_QUERY = "(min-width: 1024px)";

function hasMatchMedia() {
  return typeof window !== "undefined" && typeof window.matchMedia === "function";
}

function subscribe(callback: () => void) {
  if (!hasMatchMedia()) return () => {};
  const mq = window.matchMedia(DESKTOP_QUERY);
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

/**
 * True on desktop (lg+). The server snapshot is mobile-first: callers use this
 * to decide which chrome to MOUNT, never to style it, so hidden duplicate
 * dialogs/shortcut listeners can't exist in the DOM.
 */
export function useIsDesktopViewport() {
  return useSyncExternalStore(
    subscribe,
    () => (hasMatchMedia() ? window.matchMedia(DESKTOP_QUERY).matches : false),
    () => false
  );
}
