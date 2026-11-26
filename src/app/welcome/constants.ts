import React from "react";
import {
  Briefcase,
  TrendingUp,
  DollarSign,
  Wallet,
  Home,
  Coffee,
  Utensils,
  Car,
  Zap,
  ShoppingBag,
  Film,
  HeartPulse,
  ArrowRightLeft,
  Tag,
} from "lucide-react";

export const ICON_COMPONENTS: Record<string, React.ElementType> = {
  Briefcase,
  TrendingUp,
  DollarSign,
  Wallet,
  Home,
  Coffee,
  Utensils,
  Car,
  Zap,
  ShoppingBag,
  Film,
  HeartPulse,
  ArrowRightLeft,
  Tag,
};

export interface PopularCurrency {
  code: string;
  symbol: string;
  label: string;
  flag: string;
}

export const POPULAR_CURRENCIES: PopularCurrency[] = [
  { code: "USD", symbol: "$", label: "US Dollar", flag: "🇺🇸" },
  { code: "EUR", symbol: "€", label: "Euro", flag: "🇪🇺" },
  { code: "GBP", symbol: "£", label: "British Pound", flag: "🇬🇧" },
  { code: "CAD", symbol: "$", label: "Canadian Dollar", flag: "🇨🇦" },
  { code: "AUD", symbol: "$", label: "Australian Dollar", flag: "🇦🇺" },
  { code: "JPY", symbol: "¥", label: "Japanese Yen", flag: "🇯🇵" },
  { code: "INR", symbol: "₹", label: "Indian Rupee", flag: "🇮🇳" },
  { code: "NPR", symbol: "Rs.", label: "Nepalese Rupee", flag: "🇳🇵" },
  { code: "CHF", symbol: "Fr", label: "Swiss Franc", flag: "🇨🇭" },
  { code: "SGD", symbol: "$", label: "Singapore Dollar", flag: "🇸🇬" },
];
