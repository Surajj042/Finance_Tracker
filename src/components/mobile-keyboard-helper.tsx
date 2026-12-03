"use client";

import { useEffect } from "react";

const FIELD_SELECTOR = "input, textarea, select, [contenteditable='true']";

/** Keeps the currently focused form control visible when a mobile soft keyboard shrinks the viewport. */
export function MobileKeyboardHelper() {
  useEffect(() => {
    let lastHeight = window.innerHeight;

    const scrollActiveIntoView = () => {
      const nextHeight = window.visualViewport?.height ?? window.innerHeight;
      const shrunk = nextHeight < lastHeight - 80;
      lastHeight = nextHeight;
      if (!shrunk && nextHeight > 500) return;

      const active = document.activeElement as HTMLElement | null;
      if (!active || !active.matches(FIELD_SELECTOR)) return;

      requestAnimationFrame(() => {
        active.scrollIntoView({ block: "center", inline: "nearest" });
      });
    };

    const vv = window.visualViewport;
    window.addEventListener("resize", scrollActiveIntoView);
    vv?.addEventListener("resize", scrollActiveIntoView);
    return () => {
      window.removeEventListener("resize", scrollActiveIntoView);
      vv?.removeEventListener("resize", scrollActiveIntoView);
    };
  }, []);

  return null;
}
