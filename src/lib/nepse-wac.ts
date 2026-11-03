/**
 * NEPSE Securities Cost Basis & SEBON Accounting Engine.
 * All monetary amounts are computed strictly in integer minor units (paisa: Rs 1 = 100 paisa).
 * Quantities are whole integer lots.
 */

// DP Fee per transaction in paisa (NPR 25 = 2500 paisa)
export const DP_FEE_PAISA = 2500;

// SEBON regulatory fee: 0.015%
export const SEBON_FEE_RATE = 0.00015;

/**
 * Calculates NEPSE Broker commission in paisa based on SEBON slab rates:
 * - Up to Rs 50,000 (5,000,000 paisa): 0.40%
 * - Rs 50,001 to Rs 500,000 (50,000,000 paisa): 0.37%
 * - Rs 500,001 to Rs 2,000,000 (200,000,000 paisa): 0.34%
 * - Rs 2,000,001 to Rs 10,000,000 (1,000,000,000 paisa): 0.30%
 * - Above Rs 10,000,000: 0.27%
 */
export function calculateBrokerCommissionPaisa(amountPaisa: number): number {
  if (amountPaisa <= 0) return 0;
  let rate = 0.0040; // 0.40%
  if (amountPaisa > 1_000_000_000) {
    rate = 0.0027; // 0.27%
  } else if (amountPaisa > 200_000_000) {
    rate = 0.0030; // 0.30%
  } else if (amountPaisa > 50_000_000) {
    rate = 0.0034; // 0.34%
  } else if (amountPaisa > 5_000_000) {
    rate = 0.0037; // 0.37%
  }
  return Math.round(amountPaisa * rate);
}

/**
 * Calculates SEBON regulatory fee in paisa (0.015%).
 */
export function calculateSebonFeePaisa(amountPaisa: number): number {
  if (amountPaisa <= 0) return 0;
  return Math.round(amountPaisa * SEBON_FEE_RATE);
}

/**
 * Calculates total standard transaction fees (Broker Commission + SEBON Fee + DP Fee).
 */
export function calculateTotalTransactionFeesPaisa(amountPaisa: number): number {
  if (amountPaisa <= 0) return 0;
  const commission = calculateBrokerCommissionPaisa(amountPaisa);
  const sebon = calculateSebonFeePaisa(amountPaisa);
  return commission + sebon + DP_FEE_PAISA;
}

/**
 * Weighted Average Cost (WAC) recalculation upon additional stock purchase.
 * Formula: ((Current Qty * Current WAC) + (New Qty * New Buy Price)) / (Current Qty + New Qty)
 */
export function calculateNewWac(
  currentQty: number,
  currentWacPaisa: number,
  newQty: number,
  newBuyPricePaisa: number
): number {
  if (newQty <= 0) return currentWacPaisa;
  if (currentQty <= 0) return newBuyPricePaisa;

  const currentTotal = currentQty * currentWacPaisa;
  const newTotal = newQty * newBuyPricePaisa;
  const totalQty = currentQty + newQty;

  return Math.round((currentTotal + newTotal) / totalQty);
}

/**
 * Calculates Realized Profit & Loss upon a partial or full stock sale.
 * Formula: sellQty * (sellPrice - currentWac) - fees
 */
export function calculateRealizedPnl(
  sellQty: number,
  sellPricePaisa: number,
  currentWacPaisa: number,
  feesPaisa: number = 0
): number {
  if (sellQty <= 0) return 0;
  const grossProceeds = sellQty * sellPricePaisa;
  const costBasis = sellQty * currentWacPaisa;
  return grossProceeds - costBasis - feesPaisa;
}

/**
 * Calculates remaining quantity and WAC after a partial or full sell.
 * Note: Under SEBON / standard accounting principles, a sell does NOT alter the WAC of remaining shares.
 */
export function calculateHoldingAfterSell(
  currentQty: number,
  currentWacPaisa: number,
  sellQty: number
): { remainingQty: number; wacPaisa: number } {
  const remainingQty = Math.max(0, currentQty - sellQty);
  return {
    remainingQty,
    wacPaisa: remainingQty > 0 ? currentWacPaisa : 0,
  };
}

/**
 * Calculates Unrealized P&L for a current holding against live LTP.
 */
export function calculateUnrealizedPnl(
  quantity: number,
  avgBuyPricePaisa: number,
  currentLtpPaisa: number
): { unrealizedPnlPaisa: number; returnPercentage: number } {
  if (quantity <= 0 || avgBuyPricePaisa <= 0) {
    return { unrealizedPnlPaisa: 0, returnPercentage: 0 };
  }

  const totalInvested = quantity * avgBuyPricePaisa;
  const currentValuation = quantity * currentLtpPaisa;
  const unrealizedPnlPaisa = currentValuation - totalInvested;
  const returnPercentage = Number(((unrealizedPnlPaisa / totalInvested) * 100).toFixed(2));

  return { unrealizedPnlPaisa, returnPercentage };
}

/**
 * Calculates Day's P&L based on today's LTP change relative to previous close.
 */
export function calculateDayPnl(
  quantity: number,
  currentLtpPaisa: number,
  previousClosePaisa: number
): { dayPnlPaisa: number; dayReturnPercentage: number } {
  if (quantity <= 0 || previousClosePaisa <= 0) {
    return { dayPnlPaisa: 0, dayReturnPercentage: 0 };
  }

  const dayDeltaPerShare = currentLtpPaisa - previousClosePaisa;
  const dayPnlPaisa = quantity * dayDeltaPerShare;
  const dayReturnPercentage = Number(((dayDeltaPerShare / previousClosePaisa) * 100).toFixed(2));

  return { dayPnlPaisa, dayReturnPercentage };
}

