/**
 * Utility functions for safely preparing text and email headers.
 */

/**
 * Escapes characters that have special meaning in HTML to prevent XSS / HTML injection.
 */
export function escapeHtml(str: string): string {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Strips carriage returns and newlines to prevent email header injection (CRLF).
 */
export function sanitizeHeader(str: string): string {
  if (!str) return "";
  return str.replace(/[\r\n]+/g, " ").trim();
}

/**
 * Human-friendly labels for ticket categories.
 */
export const CATEGORY_LABELS: Record<string, string> = {
  transactions: "Transactions & Categorization",
  account: "Account Access & Authentication",
  bug: "Technical Bug or Issue",
  feature: "Feature Request",
  privacy: "Privacy & Data Sovereignty",
  other: "General Inquiry",
};

export function getCategoryLabel(category: string): string {
  return CATEGORY_LABELS[category] || category;
}
