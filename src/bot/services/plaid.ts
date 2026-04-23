/**
 * Casper - Plaid Service
 *
 * Direct Plaid REST API integration for bank account linking and data retrieval.
 * Calls the Plaid API via fetch — no SDK dependency needed in the bot package.
 *
 * @module @casper/bot/services/plaid
 */

import { Firestore } from '@google-cloud/firestore';
import { getLogger } from '../utils/logger';
import { loadSecret } from '../utils/load-secret';

const logger = getLogger();

function getBaseUrl(): string {
  const env = (process.env.PLAID_ENVIRONMENT || 'production').toLowerCase();
  return `https://${env}.plaid.com`;
}

async function getCredentials(): Promise<{ clientId: string; secret: string }> {
  const [clientId, secret] = await Promise.all([
    loadSecret('PLAID_CLIENT_ID'),
    loadSecret('PLAID_SECRET')
  ]);
  return { clientId, secret };
}

async function plaidHeaders(): Promise<Record<string, string>> {
  const { clientId, secret } = await getCredentials();
  return {
    'Content-Type': 'application/json',
    'PLAID-CLIENT-ID': clientId,
    'PLAID-SECRET': secret
  };
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PlaidAccount {
  accountId: string;
  name: string;
  type: string;
  subtype: string;
  mask: string;
  balance: {
    available: number | null;
    current: number | null;
    currency: string;
  };
}

export interface PlaidTransaction {
  transactionId: string;
  accountId: string;
  amount: number;
  date: string;
  name: string;
  merchantName: string | null;
  category: string[];
  pending: boolean;
}

export interface PlaidConnection {
  accessToken: string;
  itemId: string;
  institutionName: string;
  connectedAt: Date;
}

// ---------------------------------------------------------------------------
// Link token
// ---------------------------------------------------------------------------

/**
 * Create a Plaid Link token for the given user.
 * The returned link_token is embedded in the browser-side Plaid Link widget.
 */
export async function createLinkToken(
  userId: string,
  webhookUrl: string
): Promise<{ linkToken: string; expiration: string }> {
  const clientName = process.env.PLAID_CLIENT_NAME || 'Casper';
  const countryCodes = (process.env.PLAID_DEFAULT_COUNTRY_CODES || 'US').split(',');

  const resp = await fetch(`${getBaseUrl()}/link/token/create`, {
    method: 'POST',
    headers: await plaidHeaders(),
    body: JSON.stringify({
      user: { client_user_id: userId },
      client_name: clientName,
      products: ['transactions'],
      country_codes: countryCodes,
      language: 'en',
      webhook: webhookUrl
    })
  });

  const data = await resp.json() as {
    link_token?: string;
    expiration?: string;
    error_message?: string;
    error_code?: string;
  };

  if (!resp.ok || !data.link_token) {
    throw new Error(`Plaid createLinkToken failed: ${data.error_message || resp.statusText}`);
  }

  logger.info('Plaid link token created', { userId });
  return { linkToken: data.link_token, expiration: data.expiration || '' };
}

// ---------------------------------------------------------------------------
// Token exchange
// ---------------------------------------------------------------------------

/**
 * Exchange a public token (from Plaid Link) for a permanent access token.
 */
export async function exchangePublicToken(
  publicToken: string
): Promise<{ accessToken: string; itemId: string }> {
  const resp = await fetch(`${getBaseUrl()}/item/public_token/exchange`, {
    method: 'POST',
    headers: await plaidHeaders(),
    body: JSON.stringify({ public_token: publicToken })
  });

  const data = await resp.json() as {
    access_token?: string;
    item_id?: string;
    error_message?: string;
  };

  if (!resp.ok || !data.access_token) {
    throw new Error(`Plaid exchangePublicToken failed: ${data.error_message || resp.statusText}`);
  }

  return { accessToken: data.access_token, itemId: data.item_id || '' };
}

// ---------------------------------------------------------------------------
// Firestore — connection storage
// ---------------------------------------------------------------------------

/**
 * Persist an access token for a user after successful Plaid Link.
 */
export async function storeConnection(
  userId: string,
  accessToken: string,
  itemId: string,
  institutionName: string,
  db: Firestore
): Promise<void> {
  await db.collection('plaid_connections').doc(userId).set({
    accessToken,
    itemId,
    institutionName,
    connectedAt: new Date(),
    updatedAt: new Date()
  }, { merge: true });
  logger.info('Plaid connection stored', { userId, itemId, institutionName });
}

/**
 * Retrieve stored Plaid connection for a user, or null if not connected.
 */
export async function getConnection(
  userId: string,
  db: Firestore
): Promise<PlaidConnection | null> {
  const doc = await db.collection('plaid_connections').doc(userId).get();
  if (!doc.exists) return null;
  const d = doc.data()!;
  if (!d.accessToken) return null;
  return {
    accessToken: d.accessToken as string,
    itemId: d.itemId as string,
    institutionName: (d.institutionName as string) || 'Your Bank',
    connectedAt: d.connectedAt?.toDate?.() || new Date()
  };
}

/**
 * Remove a user's Plaid connection (for /disconnect).
 */
export async function removeConnection(userId: string, db: Firestore): Promise<void> {
  await db.collection('plaid_connections').doc(userId).delete();
}

// ---------------------------------------------------------------------------
// Firestore — link sessions (CSRF-like protection for the web flow)
// ---------------------------------------------------------------------------

/**
 * Create a short-lived link session so the web page knows which user is linking.
 */
export async function createLinkSession(
  sessionId: string,
  userId: string,
  linkToken: string,
  db: Firestore
): Promise<void> {
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
  await db.collection('plaid_link_sessions').doc(sessionId).set({
    userId,
    linkToken,
    expiresAt,
    createdAt: new Date(),
    used: false
  });
}

/**
 * Validate a link session and return its data, or null if invalid/expired.
 */
export async function getLinkSession(
  sessionId: string,
  db: Firestore
): Promise<{ userId: string; linkToken: string } | null> {
  const doc = await db.collection('plaid_link_sessions').doc(sessionId).get();
  if (!doc.exists) return null;
  const d = doc.data()!;
  if (d.used || d.expiresAt.toDate() < new Date()) return null;
  return { userId: d.userId as string, linkToken: d.linkToken as string };
}

/**
 * Mark a link session as consumed so it cannot be reused.
 */
export async function consumeLinkSession(sessionId: string, db: Firestore): Promise<void> {
  await db.collection('plaid_link_sessions').doc(sessionId).update({ used: true });
}

// ---------------------------------------------------------------------------
// Plaid data fetching
// ---------------------------------------------------------------------------

/**
 * Fetch live account balances.
 */
export async function getBalances(accessToken: string): Promise<PlaidAccount[]> {
  const resp = await fetch(`${getBaseUrl()}/accounts/balance/get`, {
    method: 'POST',
    headers: await plaidHeaders(),
    body: JSON.stringify({ access_token: accessToken })
  });

  const data = await resp.json() as {
    accounts?: Array<{
      account_id: string;
      name: string;
      type: string;
      subtype: string;
      mask: string;
      balances: { available: number | null; current: number | null; iso_currency_code: string };
    }>;
    error_message?: string;
    error_code?: string;
  };

  if (!resp.ok) {
    throw new Error(`Plaid getBalances failed [${data.error_code}]: ${data.error_message || resp.statusText}`);
  }

  return (data.accounts || []).map(a => ({
    accountId: a.account_id,
    name: a.name,
    type: a.type,
    subtype: a.subtype || '',
    mask: a.mask || '',
    balance: {
      available: a.balances.available,
      current: a.balances.current,
      currency: a.balances.iso_currency_code || 'USD'
    }
  }));
}

/**
 * Fetch transactions for the past N days (default 30).
 */
export async function getTransactions(
  accessToken: string,
  days: number = 30
): Promise<PlaidTransaction[]> {
  const endDate = new Date().toISOString().split('T')[0];
  const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const resp = await fetch(`${getBaseUrl()}/transactions/get`, {
    method: 'POST',
    headers: await plaidHeaders(),
    body: JSON.stringify({
      access_token: accessToken,
      start_date: startDate,
      end_date: endDate,
      options: { count: 100, offset: 0 }
    })
  });

  const data = await resp.json() as {
    transactions?: Array<{
      transaction_id: string;
      account_id: string;
      amount: number;
      date: string;
      name: string;
      merchant_name: string | null;
      category: string[] | null;
      pending: boolean;
    }>;
    error_message?: string;
    error_code?: string;
  };

  if (!resp.ok) {
    throw new Error(`Plaid getTransactions failed [${data.error_code}]: ${data.error_message || resp.statusText}`);
  }

  return (data.transactions || []).map(t => ({
    transactionId: t.transaction_id,
    accountId: t.account_id,
    amount: t.amount,
    date: t.date,
    name: t.name,
    merchantName: t.merchant_name,
    category: t.category || [],
    pending: t.pending
  }));
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Format a dollar amount nicely. */
export function formatCurrency(amount: number | null, currency = 'USD'): string {
  if (amount === null) return 'N/A';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
}

/** Summarise transactions by top-level category. */
export function summariseByCategory(
  transactions: PlaidTransaction[]
): Array<{ category: string; total: number; count: number }> {
  const map = new Map<string, { total: number; count: number }>();

  for (const t of transactions) {
    if (t.pending) continue;
    const cat = t.category[0] || 'Other';
    const entry = map.get(cat) || { total: 0, count: 0 };
    entry.total += t.amount;
    entry.count += 1;
    map.set(cat, entry);
  }

  return Array.from(map.entries())
    .map(([category, v]) => ({ category, ...v }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);
}
