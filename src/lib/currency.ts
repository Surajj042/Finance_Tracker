/**
 * Multi-Currency and Number Formatting Engine for FinSpace
 */

export interface CurrencyConfig {
  code: string;
  symbol: string;
  name: string;
  position: 'before' | 'after';
  space: boolean;
  defaultDecimals: number;
  /** DB minor units per major unit (100 for 0/2-dec legacy storage, 1000 for 3-dec currencies). */
  minorScale?: number;
}

export const DEFAULT_CURRENCY = 'NPR';

export const SUPPORTED_CURRENCIES: Record<string, CurrencyConfig> = {
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', position: 'before', space: false, defaultDecimals: 2, minorScale: 100 },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', position: 'before', space: false, defaultDecimals: 2, minorScale: 100 },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', position: 'before', space: false, defaultDecimals: 2, minorScale: 100 },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', position: 'before', space: false, defaultDecimals: 0, minorScale: 100 },
  NPR: { code: 'NPR', symbol: 'Rs.', name: 'Nepalese Rupee', position: 'before', space: true, defaultDecimals: 2, minorScale: 100 },
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', position: 'before', space: false, defaultDecimals: 2, minorScale: 100 },
  CAD: { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', position: 'before', space: false, defaultDecimals: 2, minorScale: 100 },
  AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', position: 'before', space: false, defaultDecimals: 2, minorScale: 100 },
  BHD: { code: 'BHD', symbol: 'BD', name: 'Bahraini Dinar', position: 'before', space: true, defaultDecimals: 3, minorScale: 1000 },
  KWD: { code: 'KWD', symbol: 'KD', name: 'Kuwaiti Dinar', position: 'before', space: true, defaultDecimals: 3, minorScale: 1000 },
};

/** Return minor units per major unit for the currency (1000 for 3-decimal currencies, else 100). */
export function getCurrencyMinorScale(currencyCode: string = DEFAULT_CURRENCY): number {
  const normalized = currencyCode?.toUpperCase() || DEFAULT_CURRENCY;
  return SUPPORTED_CURRENCIES[normalized]?.minorScale ?? 100;
}

/** Resolve display decimal places without letting default '2' preference stomp 0/3-decimal currencies. */
export function resolveDisplayDecimals(
  targetCurrency: string,
  explicitPrecision?: number | string,
  prefsPrecision?: number | string,
  prefsCurrency?: string
): number {
  if (explicitPrecision !== undefined) {
    return Number(explicitPrecision);
  }
  const normTarget = targetCurrency?.toUpperCase() || DEFAULT_CURRENCY;
  const config = SUPPORTED_CURRENCIES[normTarget] || SUPPORTED_CURRENCIES[DEFAULT_CURRENCY];
  if (prefsPrecision !== undefined) {
    const normPrefs = prefsCurrency?.toUpperCase() || DEFAULT_CURRENCY;
    const isSameCurrency = normTarget === normPrefs;
    const isUnmodifiedDefaultTwo = String(prefsPrecision) === '2' && config.defaultDecimals !== 2;
    if (isSameCurrency && !isUnmodifiedDefaultTwo) {
      return Number(prefsPrecision);
    }
  }
  return config.defaultDecimals;
}

export const MASKED_MONEY_INLINE = '••••';
export const MASKED_MONEY_DISPLAY = '••••••';

export interface FormatMoneyOptions {
  currency?: string;
  numberFormatting?: 'comma' | 'period' | 'space' | 'indian' | string;
  decimalPrecision?: number | string;
  showSign?: boolean;
  absolute?: boolean;
  privacy?: boolean;
}

/**
 * Returns currency symbol for a given currency code. Defaults to Rs. (NPR) when omitted.
 */
export function getCurrencySymbol(currencyCode: string = DEFAULT_CURRENCY): string {
  const normalized = currencyCode?.toUpperCase() || DEFAULT_CURRENCY;
  return SUPPORTED_CURRENCIES[normalized]?.symbol || '$';
}

/**
 * Formats chart Y-axis values compactly (`$75k`, `Rs. 1.2M`) so narrow phone
 * charts don't clip tick labels against the left SVG boundary.
 */
export function formatCompactAxisTick(value: number, currencySymbol: string): string {
  if (!Number.isFinite(value)) return '';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const sep = currencySymbol.length > 1 ? ' ' : '';
  let formatted: string;
  if (abs >= 1_000_000) {
    const m = abs / 1_000_000;
    formatted = `${Number.isInteger(m) ? m : Number(m.toFixed(1))}M`;
  } else if (abs >= 1_000) {
    const k = abs / 1_000;
    formatted = `${Number.isInteger(k) ? k : Number(k.toFixed(1))}k`;
  } else {
    formatted = `${Math.round(abs)}`;
  }
  return `${sign}${currencySymbol}${sep}${formatted}`;
}

/**
 * Formats a raw number according to number formatting rule and decimal precision.
 */
function formatNumberPart(
  value: number,
  formatRule: string = 'comma',
  decimals: number = 2
): string {
  const fixedStr = Math.abs(value).toFixed(decimals);
  const [integerPart, decimalPart] = fixedStr.split('.');

  let formattedInteger: string;

  if (formatRule === 'indian') {
    // Indian Numbering System: e.g. 12,34,567
    const lastThree = integerPart.slice(-3);
    const otherNumbers = integerPart.slice(0, -3);
    if (otherNumbers !== '') {
      formattedInteger = otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + lastThree;
    } else {
      formattedInteger = lastThree;
    }
  } else if (formatRule === 'period') {
    // European style: dots for thousands, comma for decimal
    formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  } else if (formatRule === 'space') {
    // International space style: e.g. 1 234 567
    formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  } else {
    // Standard US comma style: e.g. 1,234,567
    formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  if (decimals === 0 || !decimalPart) {
    return formattedInteger;
  }

  const decimalSeparator = formatRule === 'period' ? ',' : '.';
  return `${formattedInteger}${decimalSeparator}${decimalPart}`;
}

/**
 * Primary formatting function accepting minor units (integer cents).
 */
export function formatMoney(
  cents: number,
  options: FormatMoneyOptions = {}
): string {
  if (options.privacy) {
    return MASKED_MONEY_INLINE;
  }

  const safeCents = Number.isFinite(cents) ? cents : 0;

  const {
    currency = DEFAULT_CURRENCY,
    numberFormatting = 'comma',
    decimalPrecision,
    showSign = false,
    absolute = false
  } = options;

  const config = SUPPORTED_CURRENCIES[currency.toUpperCase()] || SUPPORTED_CURRENCIES[DEFAULT_CURRENCY];
  const decimals = decimalPrecision !== undefined 
    ? Number(decimalPrecision) 
    : config.defaultDecimals;
  const minorScale = config.minorScale ?? 100;

  const majorUnits = safeCents / minorScale;
  const absValue = Math.abs(majorUnits);
  const numPart = formatNumberPart(absValue, numberFormatting, decimals);

  const symbol = config.symbol;
  const space = config.space ? ' ' : '';
  const renderedAmount = config.position === 'after'
    ? `${numPart}${space}${symbol}`
    : `${symbol}${space}${numPart}`;

  if (absolute) {
    return renderedAmount;
  }

  if (showSign) {
    const sign = majorUnits >= 0 ? '+' : '-';
    return `${sign}${renderedAmount}`;
  }

  return majorUnits < 0 ? `-${renderedAmount}` : renderedAmount;
}

/**
 * Redacts monetary amounts inside freeform prose (AI insights, forecast narratives,
 * anomaly explanations, chat responses) while keeping percentages, dates, and small counts intact.
 */
export function redactMonetaryText(text: string): string {
  if (!text) return text;
  return text
    // Currency symbol + number (e.g. $185.00, -$47.06, Rs. 1,234.56, रू 500, ₹12,34,567)
    .replace(
      /(?:[+-]\s*)?(?:CA\$|A\$|Rs\.?|रू|[$€£¥₹])\s*\d[\d,]*(?:\.\d+)?/gi,
      MASKED_MONEY_INLINE
    )
    // ISO currency code paired with a number (e.g. USD 1,234.56 or 1,234.56 NPR)
    .replace(
      /\b(?:USD|EUR|GBP|JPY|NPR|INR|CAD|AUD|BHD|KWD)\s+\d[\d,]*(?:\.\d+)?\b/gi,
      MASKED_MONEY_INLINE
    )
    .replace(
      /\b\d[\d,]*(?:\.\d+)?\s+(?:USD|EUR|GBP|JPY|NPR|INR|CAD|AUD|BHD|KWD)\b/gi,
      MASKED_MONEY_INLINE
    )
    // Comma-grouped monetary totals without currency prefix (e.g. 5,200 or 12,34,567.89)
    .replace(/(?<![\w.-])[+-]?\d{1,3}(?:,\d{2,3})+(?:\.\d+)?(?![%\wx])/g, MASKED_MONEY_INLINE)
    // Bare 2-decimal monetary figures (e.g. 450.00 in anomaly explanations), excluding % or x ratios
    .replace(/(?<![\w.-])[+-]?\d+\.\d{2}(?![%\dx])/g, MASKED_MONEY_INLINE);
}

/**
 * Convert integer minor units between currencies using spot `ratesToBase`
 * (`currency -> rate(1 unit of currency in baseCurrency)`). Uses symmetric
 * half-away-from-zero rounding to target minor scale; returns null if rate unknown.
 */
export function convertMinorUsingBaseRates(
  amountMinor: number,
  fromCurrency?: string | null,
  toCurrency?: string | null,
  ratesToBase?: Record<string, number> | null
): number | null {
  const src = (fromCurrency || DEFAULT_CURRENCY).trim().toUpperCase();
  const dst = (toCurrency || DEFAULT_CURRENCY).trim().toUpperCase();
  if (src === dst) return Math.round(amountMinor);
  if (!ratesToBase) return null;
  const srcRate = ratesToBase[src];
  const dstRate = ratesToBase[dst];
  if (!srcRate || !dstRate || srcRate <= 0 || dstRate <= 0) return null;
  const srcScale = getCurrencyMinorScale(src);
  const dstScale = getCurrencyMinorScale(dst);
  const raw = (amountMinor / srcScale) * (srcRate / dstRate) * dstScale;
  return raw >= 0 ? Math.floor(raw + 0.5) : -Math.floor(-raw + 0.5);
}
