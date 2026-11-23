/**
 * Client-side market presentation helpers (logo URLs, ticker badges).
 * Market DATA fetching lives in the FastAPI backend (sharehub_service.py).
 */

const ARTHAKENDRA_CDN = 'https://cdn.arthakendra.com/company-logos';

/** Generates an Arthakendra CDN company logo URL for a ticker symbol. */
export function getStockLogoUrl(symbol: string): string {
  const clean = symbol.trim().toUpperCase();
  return `${ARTHAKENDRA_CDN}/${clean}.png`;
}

/** Fallback badge initials for stocks when logo is missing or loading. */
export function getTickerInitials(symbol: string): string {
  const clean = symbol.trim().toUpperCase();
  return clean.slice(0, 2);
}
