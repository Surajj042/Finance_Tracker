"use client";

import * as React from "react";
import { Input, InputProps } from "./input";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
import { MASKED_MONEY_INLINE } from "@/lib/currency";
import { cn } from "cn";

export interface CurrencyInputProps
  extends Omit<InputProps, "prefix"> {
  currencyPrefix?: string;
}

export function CurrencyInput({
  className,
  currencyPrefix,
  name,
  value,
  defaultValue,
  onChange,
  onFocus,
  onBlur,
  "aria-label": ariaLabel,
  ...props
}: CurrencyInputProps) {
  const { currencySymbol } = usePreferences();
  const { isPrivacyMode } = usePrivacy();
  const symbol = currencyPrefix ?? currencySymbol;

  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = React.useState<string>(() =>
    defaultValue !== undefined && defaultValue !== null ? String(defaultValue) : ""
  );
  const [isFocused, setIsFocused] = React.useState(false);
  const realInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!props.autoFocus) return;
    const rafId = window.requestAnimationFrame(() => realInputRef.current?.focus());
    return () => window.cancelAnimationFrame(rafId);
  }, [props.autoFocus]);

  const currentStrValue = isControlled ? String(value ?? "") : internalValue;
  const hasValue = currentStrValue.trim().length > 0;
  const shouldMask = isPrivacyMode && !isFocused && hasValue;

  const handleRevealFocus = () => {
    setIsFocused(true);
    requestAnimationFrame(() => {
      realInputRef.current?.focus();
    });
  };

  if (shouldMask) {
    return (
      <>
        {name ? <input type="hidden" name={name} value={currentStrValue} /> : null}
        <Input
          prefix={symbol}
          type="text"
          readOnly
          value={MASKED_MONEY_INLINE}
          aria-label={ariaLabel || "amount hidden"}
          onFocus={handleRevealFocus}
          onClick={handleRevealFocus}
          className={cn("font-numbers cursor-pointer", className)}
        />
      </>
    );
  }

  return (
    <Input
      ref={realInputRef}
      prefix={symbol}
      type="number"
      step="0.01"
      name={name}
      value={isControlled ? value : internalValue}
      aria-label={ariaLabel}
      onChange={(e) => {
        if (!isControlled) setInternalValue(e.target.value);
        onChange?.(e);
      }}
      onFocus={(e) => {
        setIsFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setIsFocused(false);
        onBlur?.(e);
      }}
      className={cn("font-numbers", className)}
      {...props}
    />
  );
}
