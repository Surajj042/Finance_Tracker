"use client";

import * as React from "react";
import { Input, InputProps } from "./input";
import { usePreferences } from "@/components/providers/preferences-provider";
import { cn } from "cn";

export interface CurrencyInputProps
  extends Omit<InputProps, "prefix"> {
  currencyPrefix?: string;
}

export function CurrencyInput({
  className,
  currencyPrefix,
  ...props
}: CurrencyInputProps) {
  const { currencySymbol } = usePreferences();
  const symbol = currencyPrefix ?? currencySymbol;

  return (
    <Input
      prefix={symbol}
      type="number"
      step="0.01"
      className={cn("font-numbers", className)}
      {...props}
    />
  );
}
