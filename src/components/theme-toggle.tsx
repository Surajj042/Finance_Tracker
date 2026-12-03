"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { cn } from "cn";

export function ThemeToggle({ className }: { className?: string } = {}) {
  const { setTheme, resolvedTheme } = useTheme();

  const toggleTheme = () => {
    // If currently dark (resolved or DOM class), switch to light, otherwise switch to dark
    const isDark =
      typeof document !== "undefined"
        ? document.documentElement.classList.contains("dark")
        : resolvedTheme === "dark";

    setTheme(isDark ? "light" : "dark");
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      type="button"
      onClick={toggleTheme}
      className={cn(
        "min-h-[44px] min-w-[44px] lg:min-h-0 lg:min-w-0 rounded-full relative hover:bg-accent hover:text-primary transition-all duration-300 cursor-pointer select-none",
        className
      )}
      aria-label="Toggle light or dark theme"
      title="Toggle theme (Light / Dark)"
    >
      <Sun className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all duration-300 dark:-rotate-90 dark:scale-0 text-amber-500 dark:text-foreground" />
      <Moon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all duration-300 dark:rotate-0 dark:scale-100 text-foreground dark:text-sky-300" />
      <span className="sr-only">Toggle theme</span>
    </Button>
  );
}
