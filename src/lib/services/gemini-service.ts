/**
 * AI Financial Copilot Service powered by Google Gemini API.
 * Provides intelligent transaction auto-categorization, predictive cash-flow forecasting,
 * expenditure anomaly detection, and natural language command parsing.
 */

export interface CategorizationResult {
  categoryId: string;
  categoryName: string;
  confidence: number;
  reasoning: string;
}

export interface CashFlowForecast {
  projectedIncomeCents: number;
  projectedExpenseCents: number;
  projectedNetSavingsCents: number;
  burnRateDailyCents: number;
  runwayDays: number;
  liquidityWarnings: string[];
  recommendations: string[];
}

export interface SpendingAnomaly {
  transactionId?: string;
  merchant: string;
  amountCents: number;
  anomalyType: 'price_surge' | 'duplicate_subscription' | 'unusual_category' | 'velocity_spike';
  severity: 'low' | 'medium' | 'high';
  description: string;
}

export interface NaturalLanguageQueryResult {
  actionType: 'navigate' | 'filter' | 'insight' | 'action';
  targetUrl?: string;
  title: string;
  summary: string;
  suggestedFilters?: {
    category?: string;
    type?: 'income' | 'expense';
    minAmount?: number;
    maxAmount?: number;
    dateRange?: string;
  };
}

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent';

/**
 * Categorize a transaction merchant using Gemini API or high-precision semantic fallback.
 */
export async function categorizeMerchant(
  merchant: string,
  availableCategories: { id: string; name: string; type: string }[]
): Promise<CategorizationResult> {
  const cleanMerchant = merchant.trim();
  if (!cleanMerchant || availableCategories.length === 0) {
    return {
      categoryId: availableCategories[0]?.id || '',
      categoryName: availableCategories[0]?.name || 'Uncategorized',
      confidence: 0,
      reasoning: 'Insufficient input or no categories available',
    };
  }

  // 1. Try Gemini API if key is configured
  if (GEMINI_API_KEY) {
    try {
      const categoryNames = availableCategories.map((c) => `"${c.name}" (id: ${c.id}, type: ${c.type})`).join(', ');
      const prompt = `You are a financial accounting intelligence agent. Given the merchant or description: "${cleanMerchant}", classify it into exactly one of these user categories: [${categoryNames}]. Reply ONLY with valid JSON format: {"categoryId": "<uuid>", "categoryName": "<name>", "confidence": <float 0-1>, "reasoning": "<short sentence>"}`;

      const res = await fetch(`${GEMINI_API_URL}?key=${GEMINI_API_KEY}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
        }),
      });

      if (res.ok) {
        const json = await res.json();
        const candidateText = json.candidates?.[0]?.content?.parts?.[0]?.text;
        if (candidateText) {
          const parsed = JSON.parse(candidateText);
          const matched = availableCategories.find((c) => c.id === parsed.categoryId || c.name.toLowerCase() === parsed.categoryName?.toLowerCase());
          if (matched) {
            return {
              categoryId: matched.id,
              categoryName: matched.name,
              confidence: parsed.confidence || 0.9,
              reasoning: parsed.reasoning || `Classified via Gemini Copilot`,
            };
          }
        }
      }
    } catch {
      // Fall through to heuristic matching
    }
  }

  // 2. High-precision semantic heuristics fallback
  const lower = cleanMerchant.toLowerCase();
  
  const rules: { keywords: string[]; categoryMatch: string }[] = [
    { keywords: ['grocery', 'supermarket', 'mart', 'bhatbhateni', 'walmart', 'trader joe', 'costco', 'whole foods', 'vegetable', 'meat', 'milk'], categoryMatch: 'Groceries & Food' },
    { keywords: ['restaurant', 'cafe', 'coffee', 'starbucks', 'mcdonald', 'burger', 'pizza', 'bakery', 'bar', 'kitchen', 'diner', 'bhoj', 'foodmandu'], categoryMatch: 'Dining & Drinks' },
    { keywords: ['fuel', 'petrol', 'gas', 'uber', 'lyft', 'pathao', 'indrive', 'taxi', 'parking', 'subway', 'transit', 'metro'], categoryMatch: 'Transportation' },
    { keywords: ['rent', 'mortgage', 'apartment', 'housing', 'lease'], categoryMatch: 'Housing & Rent' },
    { keywords: ['electricity', 'water', 'internet', 'wifi', 'worldlink', 'vianet', 'nea', 'khanepani', 'utility', 'telecom', 'ntc', 'ncell'], categoryMatch: 'Utilities & Bills' },
    { keywords: ['netflix', 'spotify', 'cinema', 'qfx', 'steam', 'game', 'movie', 'theatre', 'concert', 'hulu', 'disney'], categoryMatch: 'Entertainment' },
    { keywords: ['hospital', 'pharmacy', 'medicine', 'clinic', 'dental', 'doctor', 'gym', 'fitness', 'wellness'], categoryMatch: 'Health & Wellness' },
    { keywords: ['salary', 'payroll', 'wages', 'employer', 'remittance'], categoryMatch: 'Salary & Wages' },
    { keywords: ['dividend', 'nepse', 'interest', 'capital gain', 't-bill', 'debenture'], categoryMatch: 'Investments & Dividends' },
    { keywords: ['freelance', 'upwork', 'fiverr', 'contract', 'consulting'], categoryMatch: 'Freelance & Extra' },
    { keywords: ['amazon', 'daraz', 'ebay', 'cloth', 'apparel', 'shoes', 'electronics'], categoryMatch: 'Shopping' },
  ];

  for (const rule of rules) {
    if (rule.keywords.some((kw) => lower.includes(kw))) {
      const match = availableCategories.find((c) => c.name.toLowerCase() === rule.categoryMatch.toLowerCase());
      if (match) {
        return {
          categoryId: match.id,
          categoryName: match.name,
          confidence: 0.85,
          reasoning: `Matched via merchant keywords "${cleanMerchant}"`,
        };
      }
    }
  }

  // Fallback to first expense category or unclassified
  const defaultCat = availableCategories.find((c) => c.type === 'expense') || availableCategories[0];
  return {
    categoryId: defaultCat?.id || '',
    categoryName: defaultCat?.name || 'Uncategorized',
    confidence: 0.5,
    reasoning: 'Default fallback category',
  };
}

/**
 * Predicts upcoming cash flow dynamics based on recent ledger activity.
 */
export function forecastCashFlow(
  transactions: { amount: number; date: Date | string; type: string }[],
  currentTotalBalanceCents: number
): CashFlowForecast {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  // Filter last 30 days
  const recent30Days = transactions.filter((t) => new Date(t.date) >= thirtyDaysAgo);

  const monthlyIncomeCents = recent30Days
    .filter((t) => (t as any).type !== 'transfer' && (t.type === 'income' || t.amount > 0))
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);

  const monthlyExpenseCents = recent30Days
    .filter((t) => (t as any).type !== 'transfer' && (t.type === 'expense' || t.amount < 0))
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);

  const netSavingsCents = monthlyIncomeCents - monthlyExpenseCents;
  const burnRateDailyCents = Math.round(monthlyExpenseCents / 30);
  const runwayDays = burnRateDailyCents > 0 ? Math.round(Math.max(0, currentTotalBalanceCents) / burnRateDailyCents) : 999;

  const liquidityWarnings: string[] = [];
  const recommendations: string[] = [];

  if (monthlyExpenseCents > monthlyIncomeCents && monthlyIncomeCents > 0) {
    liquidityWarnings.push(`Monthly spending exceeds income by ${((monthlyExpenseCents - monthlyIncomeCents) / 100).toFixed(2)}.`);
    recommendations.push('Review non-essential subscription and dining expenses to balance liquidity.');
  }

  if (runwayDays < 60 && burnRateDailyCents > 0) {
    liquidityWarnings.push(`Estimated cash runway is under 60 days (${runwayDays} days remaining at current burn).`);
    recommendations.push('Prioritize building a 3-to-6 month emergency cash reserve in a high-yield account.');
  } else if (runwayDays >= 180) {
    recommendations.push('Strong cash reserves. Consider deploying excess liquidity into dividend-yielding NEPSE equities or fixed deposits.');
  }

  return {
    projectedIncomeCents: monthlyIncomeCents,
    projectedExpenseCents: monthlyExpenseCents,
    projectedNetSavingsCents: netSavingsCents,
    burnRateDailyCents,
    runwayDays,
    liquidityWarnings,
    recommendations,
  };
}

/**
 * Detects price surges, unusual spending spikes, or potential duplicate charges.
 */
export function detectSpendingAnomalies(
  transactions: { id?: string; merchant?: string | null; amount: number; date: Date | string; categoryId?: string | null }[]
): SpendingAnomaly[] {
  const anomalies: SpendingAnomaly[] = [];
  const expenseTx = transactions.filter((t) => (t as any).type !== 'transfer' && (t.amount < 0 || (t.amount > 0 && (t as any).type === 'expense')));

  // 1. Group by merchant to compute historical average and detect surges
  const merchantHistory = new Map<string, number[]>();

  for (const t of expenseTx) {
    const m = (t.merchant || 'Unknown').trim().toLowerCase();
    const cents = Math.abs(t.amount);
    if (!merchantHistory.has(m)) {
      merchantHistory.set(m, []);
    }
    merchantHistory.get(m)!.push(cents);
  }

  // Check recent transactions against merchant history
  const recentTx = expenseTx.slice(0, 50);

  for (const t of recentTx) {
    const m = (t.merchant || 'Unknown').trim().toLowerCase();
    const cents = Math.abs(t.amount);
    const history = merchantHistory.get(m) || [];

    if (history.length >= 3) {
      const avg = history.reduce((a, b) => a + b, 0) / history.length;
      if (cents > avg * 2.5 && cents - avg > 5000) { // Surge > 2.5x and > Rs 50 / $50 difference
        anomalies.push({
          transactionId: t.id,
          merchant: t.merchant || 'Unknown',
          amountCents: cents,
          anomalyType: 'price_surge',
          severity: cents > avg * 4 ? 'high' : 'medium',
          description: `Price surge: ${t.merchant} charged ${(cents / 100).toFixed(2)}, which is ${(cents / avg).toFixed(1)}x higher than your average (${(avg / 100).toFixed(2)}).`,
        });
      }
    }
  }

  // 2. Check for potential duplicate charges (same merchant and same amount within 48 hours)
  for (let i = 0; i < Math.min(recentTx.length, 30); i++) {
    for (let j = i + 1; j < Math.min(recentTx.length, 30); j++) {
      const a = recentTx[i];
      const b = recentTx[j];

      if (
        a.merchant &&
        b.merchant &&
        a.merchant.toLowerCase() === b.merchant.toLowerCase() &&
        Math.abs(a.amount) === Math.abs(b.amount)
      ) {
        const timeDiff = Math.abs(new Date(a.date).getTime() - new Date(b.date).getTime());
        if (timeDiff <= 48 * 60 * 60 * 1000) {
          anomalies.push({
            transactionId: a.id,
            merchant: a.merchant,
            amountCents: Math.abs(a.amount),
            anomalyType: 'duplicate_subscription',
            severity: 'high',
            description: `Potential duplicate charge: "${a.merchant}" billed ${(Math.abs(a.amount) / 100).toFixed(2)} twice within 48 hours.`,
          });
          break;
        }
      }
    }
  }

  return anomalies.slice(0, 10);
}

/**
 * Parses natural language queries entered into the Global Command Palette (Cmd+K).
 */
export function parseNaturalLanguageQuery(query: string): NaturalLanguageQueryResult {
  const q = query.toLowerCase().trim();

  if (q.includes('nepse') || q.includes('share') || q.includes('stock') || q.includes('market')) {
    return {
      actionType: 'navigate',
      targetUrl: '/dashboard/investments',
      title: 'NEPSE Securities & Market',
      summary: 'View real-time Nepal Stock Exchange market index, gainers/losers, and sub-indices.',
    };
  }

  if (q.includes('portfolio') || q.includes('holdings') || q.includes('wac') || q.includes('dividend')) {
    return {
      actionType: 'navigate',
      targetUrl: '/dashboard/investments/portfolios',
      title: 'Equity Portfolios & WAC Cost Basis',
      summary: 'Manage stock positions, calculate SEBON capital gains, and record buy/sell transactions.',
    };
  }

  if (q.includes('budget') || q.includes('envelope') || q.includes('limit')) {
    return {
      actionType: 'navigate',
      targetUrl: '/dashboard/budgets',
      title: 'Category Envelopes & Budgets',
      summary: 'Review real-time monthly spending against envelope thresholds.',
    };
  }

  if (q.includes('goal') || q.includes('saving') || q.includes('target')) {
    return {
      actionType: 'navigate',
      targetUrl: '/dashboard/goals',
      title: 'Savings Goals & Milestones',
      summary: 'Track goal progress, deposit contributions, and celebrate targets.',
    };
  }

  if (q.includes('csv') || q.includes('export') || q.includes('backup') || q.includes('archive')) {
    return {
      actionType: 'navigate',
      targetUrl: '/profile/data-export',
      title: 'Data Portability & CSV Export',
      summary: 'Download instant transaction CSV or complete JSON data archive.',
    };
  }

  if (q.includes('theme') || q.includes('dark') || q.includes('light') || q.includes('accent')) {
    return {
      actionType: 'navigate',
      targetUrl: '/profile/appearance',
      title: 'Appearance & Themes',
      summary: 'Customize dark cinematic theme, dynamic accent colors, and navigation layout.',
    };
  }

  // Default transaction search query
  return {
    actionType: 'filter',
    targetUrl: `/dashboard/transactions?q=${encodeURIComponent(query)}`,
    title: `Search Transactions: "${query}"`,
    summary: `Filter ledger history for transactions matching "${query}".`,
  };
}

