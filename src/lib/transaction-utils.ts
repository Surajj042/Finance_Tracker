import React from "react";
import { 
  ArrowRightLeft, 
  CreditCard, 
  DollarSign, 
  Tag, 
  Wallet,
  Coffee,
  ShoppingBag,
  Zap,
  Car,
  Film,
  Smartphone,
  Briefcase,
  Utensils,
  Home,
  Plane,
  HeartPulse,
  GraduationCap,
  RefreshCw,
  TrendingUp,
  Receipt
} from "lucide-react";
import { formatMoney } from "./currency";

export type TransactionKind =
  | 'income'
  | 'expense'
  | 'transfer-deduction'
  | 'transfer-income'
  | 'iou-lend'
  | 'iou-borrow'
  | 'iou-repayment'
  | 'investment-buy'
  | 'investment-sell';

export interface BaseTransaction {
  id?: string;
  amount: number;
  type?: string;
  merchant?: string | null;
  categoryId?: string | null;
  /** Display category: string from mapped pages, or the raw embedded category object from the API. */
  category?: string | { name?: string | null } | null;
  icon?: string | null;
  date?: string | Date;
  isIncome?: boolean;
  isTransfer?: boolean;
  notes?: string | null;
  transferGroupId?: string | null;
}

export interface CategoryLike {
  id: string;
  name: string;
  icon?: string | null;
  color?: string | null;
  type?: string | null;
}

export const transactionIconMap: Record<string, React.ElementType> = {
  Coffee,
  ShoppingBag,
  Zap,
  Car,
  Film,
  Smartphone,
  Briefcase,
  Tag,
  Wallet,
  CreditCard,
  DollarSign,
  ArrowRightLeft,
  Transfer: ArrowRightLeft,
  Utensils,
  Home,
  Plane,
  HeartPulse,
  GraduationCap,
  RefreshCw,
  TrendingUp,
  Receipt
};

/**
 * Determine the exact transaction kind: income, expense, transfer-deduction, or transfer-income
 */
export function resolveTransactionKind(tx: BaseTransaction): TransactionKind {
  if (tx.type === 'iou_lend') return 'iou-lend';
  if (tx.type === 'iou_borrow') return 'iou-borrow';
  if (tx.type === 'iou_repayment') return 'iou-repayment';
  if (tx.type === 'investment_buy') return 'investment-buy';
  if (tx.type === 'investment_sell') return 'investment-sell';

  const isTransfer = tx.type === 'transfer' || tx.isTransfer === true || Boolean(tx.transferGroupId);

  if (isTransfer) {
    // If it's a transfer, check whether it is a deduction (outgoing) or credit (incoming)
    // In DB: source account has negative amount, destination has positive amount.
    // If tx.amount is signed:
    if (tx.amount < 0) return 'transfer-deduction';
    if (tx.amount > 0) return 'transfer-income';
    // Fallback if amount was absolute and isIncome was provided
    if (tx.isIncome === false) return 'transfer-deduction';
    if (tx.isIncome === true) return 'transfer-income';
    return 'transfer-deduction';
  }

  if (tx.type === 'income' || tx.isIncome === true || (tx.type !== 'expense' && tx.amount > 0)) {
    return 'income';
  }

  return 'expense';
}

/**
 * Format transaction amount with sign (+ or -) and currency
 */
export function formatTransactionAmount(
  tx: BaseTransaction,
  options?: { 
    isMinorUnits?: boolean; 
    currency?: string; 
    numberFormatting?: string; 
    decimalPrecision?: number | string; 
    privacy?: boolean;
  }
) {
  const kind = resolveTransactionKind(tx);
  const isMinorUnits = options?.isMinorUnits ?? false;
  const rawValue = isMinorUnits ? Math.abs(tx.amount) / 100 : Math.abs(tx.amount);
  const rawValueCents = isMinorUnits ? Math.abs(tx.amount) : Math.round(Math.abs(tx.amount) * 100);
  const isPositive =
    kind === 'income' ||
    kind === 'transfer-income' ||
    kind === 'iou-borrow' ||
    kind === 'investment-sell' ||
    (kind === 'iou-repayment' && (tx.amount > 0 || tx.isIncome === true));
  const sign = isPositive ? '+' : '-';
  
  const moneyFormatted = formatMoney(rawValueCents, {
    currency: options?.currency || (tx as any)?.currency,
    numberFormatting: options?.numberFormatting,
    decimalPrecision: options?.decimalPrecision,
    absolute: true,
    privacy: options?.privacy,
  });

  const formatted = options?.privacy ? moneyFormatted : `${sign}${moneyFormatted}`;

  return {
    kind,
    value: rawValue,
    cents: rawValueCents,
    isPositive,
    sign,
    formatted
  };
}

/**
 * Get color scheme based on transaction kind:
 * - Transfer deduction: Orange color (as requested: "make transfer deduction to orange color")
 * - Expense: Rose / Red
 * - Income & Transfer income: Emerald / Green
 */
export function getTransactionColors(tx: BaseTransaction) {
  const kind = resolveTransactionKind(tx);

  switch (kind) {
    case 'transfer-deduction':
      return {
        kind,
        text: 'text-orange-700 dark:text-orange-400',
        border: 'border-orange-500/20',
        badge: 'border-orange-500/30 text-orange-700 dark:text-orange-400 bg-orange-500/10',
        iconBg: 'bg-orange-500/10 text-orange-700 dark:text-orange-400 group-hover/item:bg-orange-500/20 group-hover/tx:bg-orange-500/20',
        hoverBorder: 'group-hover/item:border-orange-500/50 group-hover/tx:border-orange-500/50',
        dot: 'bg-orange-500'
      };

    case 'transfer-income':
      return {
        kind,
        text: 'text-emerald-700 dark:text-emerald-400',
        border: 'border-emerald-500/20',
        badge: 'border-emerald-500/30 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10',
        iconBg: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 group-hover/item:bg-emerald-500/20 group-hover/tx:bg-emerald-500/20',
        hoverBorder: 'group-hover/item:border-emerald-500/50 group-hover/tx:border-emerald-500/50',
        dot: 'bg-emerald-500'
      };

    case 'income':
      return {
        kind,
        text: 'text-emerald-700 dark:text-emerald-400',
        border: 'border-emerald-500/20',
        badge: 'border-emerald-500/30 text-emerald-700 dark:text-emerald-400 bg-emerald-500/10',
        iconBg: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 group-hover/item:bg-emerald-500/20 group-hover/tx:bg-emerald-500/20',
        hoverBorder: 'group-hover/item:border-emerald-500/50 group-hover/tx:border-emerald-500/50',
        dot: 'bg-emerald-500'
      };

    case 'iou-lend':
    case 'iou-borrow':
    case 'iou-repayment': {
      const isInflow =
        kind === 'iou-borrow' ||
        (kind === 'iou-repayment' && (tx.amount > 0 || tx.isIncome === true));
      return {
        kind,
        text: isInflow
          ? 'text-emerald-600 dark:text-emerald-400'
          : 'text-amber-600 dark:text-amber-400',
        border: 'border-amber-500/20',
        badge: 'border-amber-500/30 text-amber-700 dark:text-amber-300 bg-amber-500/10',
        iconBg: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 group-hover/item:bg-amber-500/20 group-hover/tx:bg-amber-500/20',
        hoverBorder: 'group-hover/item:border-amber-500/50 group-hover/tx:border-amber-500/50',
        dot: 'bg-amber-500'
      };
    }

    case 'investment-buy':
    case 'investment-sell': {
      const isSell = kind === 'investment-sell';
      return {
        kind,
        text: isSell
          ? 'text-emerald-600 dark:text-emerald-400'
          : 'text-blue-600 dark:text-blue-400',
        border: 'border-blue-500/20',
        badge: 'border-blue-500/30 text-blue-700 dark:text-blue-300 bg-blue-500/10',
        iconBg: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 group-hover/item:bg-blue-500/20 group-hover/tx:bg-blue-500/20',
        hoverBorder: 'group-hover/item:border-blue-500/50 group-hover/tx:border-blue-500/50',
        dot: 'bg-blue-500'
      };
    }

    case 'expense':
    default:
      return {
        kind,
        text: 'text-rose-700 dark:text-rose-400',
        border: 'border-border',
        badge: 'border-border bg-background text-muted-foreground',
        iconBg: 'bg-accent text-muted-foreground group-hover/item:text-rose-500 group-hover/item:bg-rose-500/10 group-hover/tx:text-rose-500 group-hover/tx:bg-rose-500/10',
        hoverBorder: 'group-hover/item:border-rose-500/50 group-hover/tx:border-rose-500/50',
        dot: 'bg-rose-500'
      };
  }
}

export function filterCategoriesByType<T extends CategoryLike>(
  categories: T[],
  txType: string
): T[] {
  const matching = categories.filter((c) => c.type === txType);
  if (matching.length > 0) return matching;
  // Preserve untyped test fixtures while keeping strict filtering for typed categories.
  return categories.some((c) => Boolean(c.type)) ? [] : categories;
}

export function resolveCategoryIdForType<T extends CategoryLike>(
  categories: T[],
  txType: string,
  preferredId?: string | null
): string | undefined {
  const filtered = filterCategoriesByType(categories, txType);
  if (preferredId && filtered.some((c) => c.id === preferredId)) {
    return preferredId;
  }
  return filtered[0]?.id;
}

/**
 * Resolve display category name for a transaction
 */
export function getTransactionCategoryName(
  tx: BaseTransaction,
  categories?: CategoryLike[]
): string {
  const transferGroupId = tx.transferGroupId || (tx as any).transfer_group_id;
  const isTransfer = tx.type === 'transfer' || tx.isTransfer === true || Boolean(transferGroupId);
  const categoryId = tx.categoryId || (tx as any).category_id;
  if (categoryId && categories && categories.length > 0) {
    const matched = categories.find(c => c.id === categoryId);
    if (matched?.name) return matched.name;
  }

  if (tx.category) {
    // Backend JSON embeds the category relation as an object; mapped pages pass a string.
    const categoryName = typeof tx.category === 'string' ? tx.category : tx.category.name;
    if (categoryName && categoryName !== 'Uncategorized') {
      return categoryName;
    }
  }

  if (isTransfer) {
    return 'Transfer';
  }

  const kind = resolveTransactionKind(tx);
  if (kind === 'iou-lend') return 'IOU • Lent';
  if (kind === 'iou-borrow') return 'IOU • Borrowed';
  if (kind === 'iou-repayment') return 'IOU • Repayment';
  if (kind === 'income') return 'Income';
  return 'General';
}

/**
 * Resolve icon component for a transaction
 */
export function getTransactionIcon(
  tx: BaseTransaction,
  categories?: CategoryLike[]
): React.ElementType {
  const transferGroupId = tx.transferGroupId || (tx as any).transfer_group_id;
  const isTransfer = tx.type === 'transfer' || tx.isTransfer === true || Boolean(transferGroupId);
  if (isTransfer || tx.type?.startsWith('iou_')) {
    return ArrowRightLeft;
  }

  let iconKey = tx.icon;
  const categoryId = tx.categoryId || (tx as any).category_id;
  if (!iconKey && categoryId && categories && categories.length > 0) {
    const matched = categories.find(c => c.id === categoryId);
    if (matched?.icon) iconKey = matched.icon;
  }

  if (iconKey && transactionIconMap[iconKey]) {
    return transactionIconMap[iconKey];
  }

  const kind = resolveTransactionKind(tx);
  if (kind === 'income') return DollarSign;
  return CreditCard;
}
