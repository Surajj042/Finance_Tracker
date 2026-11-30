/**
 * Best-effort primary-currency suggestion from the browser locale.
 * No network, no vendor: `Intl.Locale` already knows the region.
 */

const REGION_TO_CURRENCY: Record<string, string> = {
  US: "USD",
  CA: "CAD",
  AU: "AUD",
  GB: "GBP",
  IE: "EUR",
  DE: "EUR",
  FR: "EUR",
  ES: "EUR",
  IT: "EUR",
  NL: "EUR",
  PT: "EUR",
  AT: "EUR",
  BE: "EUR",
  FI: "EUR",
  GR: "EUR",
  JP: "JPY",
  IN: "INR",
  NP: "NPR",
  SG: "SGD",
  CH: "CHF",
};

const SUPPORTED = new Set([
  "USD",
  "EUR",
  "GBP",
  "JPY",
  "NPR",
  "INR",
  "CAD",
  "AUD",
]);

export function detectCurrencyFromLocale(
  locale: string | undefined,
  fallback = "USD"
): string {
  if (!locale) return fallback;

  // `en-IN`, `ne-NP`, `de-DE` ...
  const regionMatch = /[-_]([A-Za-z]{2})(?:$|[-_])/.exec(locale);
  if (regionMatch) {
    const code = REGION_TO_CURRENCY[regionMatch[1].toUpperCase()];
    if (code && SUPPORTED.has(code)) return code;
  }

  try {
    const region = new Intl.Locale(locale).maximize().region;
    const code = region ? REGION_TO_CURRENCY[region] : undefined;
    if (code && SUPPORTED.has(code)) return code;
  } catch {
    // Older runtimes: keep the fallback.
  }

  return fallback;
}

/** A locale appropriate for the selected currency when the browser has no match. */
export function localeForCurrency(currency: string): string {
  switch (currency) {
    case "NPR":
      return "ne-NP";
    case "INR":
      return "en-IN";
    case "EUR":
      return "de-DE";
    case "GBP":
      return "en-GB";
    case "JPY":
      return "ja-JP";
    case "CAD":
      return "en-CA";
    case "AUD":
      return "en-AU";
    case "USD":
    default:
      return "en-US";
  }
}
