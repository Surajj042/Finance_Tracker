import { db } from "@/db";
import { accounts, transactions } from "@/db/schema";
import { eq, and, sql } from "drizzle-orm";
import { parseDateInput } from "@/lib/financial";

export interface PlaidAccountInfo {
  id: string;
  name: string;
  mask?: string;
  type: string;
  subtype?: string;
  balanceMinorUnits: number;
}

export interface StagedTransaction {
  id: string;
  accountId: string;
  accountName?: string;
  amountMinorUnits: number;
  date: string;
  merchant: string;
  category?: string;
  pending: boolean;
  isDuplicate: boolean;
  status: 'pending' | 'approved' | 'rejected';
}

const PLAID_ENV = process.env.PLAID_ENV || 'sandbox';
const PLAID_CLIENT_ID = process.env.PLAID_CLIENT_ID;
const PLAID_SECRET = process.env.PLAID_SECRET;

const PLAID_URLS: Record<string, string> = {
  sandbox: 'https://sandbox.plaid.com',
  development: 'https://development.plaid.com',
  production: 'https://production.plaid.com',
};

const BASE_URL = PLAID_URLS[PLAID_ENV] || PLAID_URLS.sandbox;

function requirePlaidCredentials(): { clientId: string; secret: string } {
  if (!PLAID_CLIENT_ID || !PLAID_SECRET) {
    throw new Error('Open Banking is not configured. Set PLAID_CLIENT_ID and PLAID_SECRET.')
  }
  return { clientId: PLAID_CLIENT_ID, secret: PLAID_SECRET }
}

/**
 * Creates a Plaid Link Token for the client-side Plaid Link SDK.
 */
export async function createLinkToken(userId: string): Promise<{ linkToken: string; expiration?: string }> {
  const { clientId, secret } = requirePlaidCredentials()

  const res = await fetch(`${BASE_URL}/link/token/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      secret,
      client_name: 'FinSpace Wealth',
      country_codes: ['US', 'CA', 'GB'],
      language: 'en',
      user: { client_user_id: userId },
      products: ['transactions'],
    }),
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error_message || 'Failed to create Plaid Link Token');
  }

  const data = await res.json();
  return {
    linkToken: data.link_token,
    expiration: data.expiration,
  };
}

/**
 * Exchanges a public token received from Plaid Link for a permanent access token and item ID.
 */
export async function exchangePublicToken(publicToken: string): Promise<{ accessToken: string; itemId: string }> {
  const { clientId, secret } = requirePlaidCredentials()

  const res = await fetch(`${BASE_URL}/item/public_token/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      secret,
      public_token: publicToken,
    }),
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error_message || 'Failed to exchange Plaid public token');
  }

  const data = await res.json();
  return {
    accessToken: data.access_token,
    itemId: data.item_id,
  };
}

export interface PlaidAccount {
  account_id: string;
  name: string;
  official_name?: string | null;
  mask?: string | null;
  type: string;
  subtype?: string | null;
  balances?: { current?: number | null; available?: number | null };
}

/**
 * Fetches the authoritative account list for an access token. Balances come
 * from Plaid, never from the browser.
 */
export async function getAccounts(accessToken: string): Promise<PlaidAccount[]> {
  const { clientId, secret } = requirePlaidCredentials()

  const res = await fetch(`${BASE_URL}/accounts/get`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      secret,
      access_token: accessToken,
    }),
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error_message || 'Failed to fetch Plaid accounts');
  }

  const data = await res.json();
  return Array.isArray(data.accounts) ? data.accounts : [];
}

export function mapPlaidAccountType(type: string, subtype?: string | null): string {
  if (type === 'depository') return subtype === 'savings' ? 'savings' : 'checking';
  if (type === 'credit') return 'credit';
  if (type === 'investment' || type === 'brokerage') return 'investment';
  return 'cash';
}

export interface PlaidTransaction {
  transaction_id: string;
  account_id: string;
  amount: number;
  date: string;
  name: string;
  merchant_name?: string | null;
  pending: boolean;
}

/**
 * Converts a posted Plaid transaction into a ledger row. Plaid reports outflows
 * as positive amounts; the ledger stores expenses negative.
 */
export function mapPlaidTransactionToLedger(
  userId: string,
  accountId: string,
  tx: PlaidTransaction
) {
  const amount = -Math.round(tx.amount * 100);
  return {
    userId,
    accountId,
    amount,
    type: amount < 0 ? 'expense' : 'income',
    merchant: tx.merchant_name || tx.name || 'Plaid transaction',
    date: parseDateInput(tx.date),
    notes: 'Imported via Plaid',
    status: 'completed',
    plaidTransactionId: tx.transaction_id,
  };
}

export interface PlaidSyncPage {
  added: PlaidTransaction[];
  modified: PlaidTransaction[];
  removed: { transaction_id: string }[];
  nextCursor: string;
  hasMore: boolean;
}

/**
 * Fetches one page of Plaid transaction changes since the stored cursor.
 * Plaid positive amounts are outflows; callers negate them for the ledger.
 */
export async function syncTransactions(accessToken: string, cursor?: string | null): Promise<PlaidSyncPage> {
  const { clientId, secret } = requirePlaidCredentials()

  const res = await fetch(`${BASE_URL}/transactions/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: clientId,
      secret,
      access_token: accessToken,
      cursor: cursor || undefined,
      count: 500,
    }),
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error_message || 'Failed to sync Plaid transactions');
  }

  const data = await res.json();
  return {
    added: Array.isArray(data.added) ? data.added : [],
    modified: Array.isArray(data.modified) ? data.modified : [],
    removed: Array.isArray(data.removed) ? data.removed : [],
    nextCursor: data.next_cursor,
    hasMore: Boolean(data.has_more),
  };
}

/**
 * Normalizes merchant names to enhance duplicate detection match rates.
 */
function normalizeMerchant(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeMerchant(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['com', 'inc', 'ltd', 'payment', 'pos', 'card', 'debit', 'bill'].includes(w));
}

/**
 * Checks whether a staged transaction appears to be a duplicate of an existing recorded transaction.
 * Considers matching amounts (exact minor units), transaction date within +/- 2 calendar days,
 * and string similarity / token overlap of merchant descriptions.
 */
export function isDuplicateTransaction(
  staged: { amountMinorUnits: number; date: string; merchant: string },
  existing: { amount: number; date: Date | string; merchant?: string | null }[]
): boolean {
  const stagedDate = new Date(staged.date).getTime();
  const stagedMerchant = normalizeMerchant(staged.merchant);
  const stagedTokens = tokenizeMerchant(staged.merchant);

  return existing.some((ex) => {
    // Match amounts (negative sign for expense or matching magnitude)
    const amountMatches =
      ex.amount === staged.amountMinorUnits ||
      Math.abs(ex.amount) === Math.abs(staged.amountMinorUnits);

    if (!amountMatches) return false;

    // Date proximity within 2.5 days (approx +/- 2 calendar days)
    const exDate = new Date(ex.date).getTime();
    const dateDiffDays = Math.abs(stagedDate - exDate) / (1000 * 60 * 60 * 24);
    if (dateDiffDays > 2.5) return false;

    // Merchant similarity
    if (!ex.merchant) return true;
    const exMerchant = normalizeMerchant(ex.merchant);
    const exTokens = tokenizeMerchant(ex.merchant);

    const hasSubstrMatch =
      stagedMerchant.includes(exMerchant) ||
      exMerchant.includes(stagedMerchant) ||
      stagedMerchant === exMerchant;

    const hasTokenOverlap = stagedTokens.some((token) => exTokens.includes(token));

    return hasSubstrMatch || hasTokenOverlap;
  });
}

/**
 * Evaluates a list of incoming staged transactions against existing user transactions,
 * flagging potential duplicates.
 */
export function evaluateStagedTransactions(
  incoming: StagedTransaction[],
  existingUserTransactions: { amount: number; date: Date | string; merchant?: string | null }[]
): StagedTransaction[] {
  return incoming.map((tx) => {
    const isDup = isDuplicateTransaction(
      {
        amountMinorUnits: tx.amountMinorUnits,
        date: tx.date,
        merchant: tx.merchant,
      },
      existingUserTransactions
    );

    return {
      ...tx,
      isDuplicate: isDup,
      status: isDup ? 'pending' : 'approved',
    };
  });
}

/**
 * One-click reconciliation: commits approved staged transactions to the database ledger inside
 * an atomic transaction, updating respective account balances.
 */
export async function reconcileStagedTransactions(
  userId: string,
  stagedList: StagedTransaction[]
): Promise<{ reconciledCount: number; balanceDeltas: Record<string, number> }> {
  const toProcess = stagedList.filter((tx) => tx.status === 'approved');
  if (toProcess.length === 0) {
    return { reconciledCount: 0, balanceDeltas: {} };
  }

  const balanceDeltas: Record<string, number> = {};

  await db.transaction(async (tx) => {
    for (const item of toProcess) {
      // 1. Verify user owns the target account
      const acc = await tx.query.accounts.findFirst({
        where: and(eq(accounts.id, item.accountId), eq(accounts.userId, userId)),
      });

      if (!acc) continue;

      // 2. Insert transaction
      await tx.insert(transactions).values({
        userId,
        accountId: item.accountId,
        amount: item.amountMinorUnits,
        type: item.amountMinorUnits < 0 ? 'expense' : 'income',
        merchant: item.merchant,
        date: new Date(item.date),
        notes: `Imported via Open Banking (${item.accountName || acc.name})`,
        status: 'completed',
      });

      // 3. Accumulate balance delta
      balanceDeltas[item.accountId] = (balanceDeltas[item.accountId] || 0) + item.amountMinorUnits;
    }

    // 4. Update balances on all affected accounts atomically
    for (const [accId, delta] of Object.entries(balanceDeltas)) {
      await tx.update(accounts)
        .set({
          balance: sql`${accounts.balance} + ${delta}`,
          updatedAt: new Date(),
        })
        .where(and(eq(accounts.id, accId), eq(accounts.userId, userId)));
    }
  });

  return {
    reconciledCount: toProcess.length,
    balanceDeltas,
  };
}
