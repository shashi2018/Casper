import { Firestore } from '@google-cloud/firestore';
import { AccountInfo, TransactionInfo, AnomalyInfo, CategoryResult } from './types';

// Firestore collection layout:
//   plaid_accounts      — flat, doc ID = accountId, has userId + isActive fields
//   plaid_transactions  — flat, doc ID = transactionId, has userId + date fields
//   action_log          — flat, anomalies logged by executeIfAllowed as domain='financial' action_type='flag_anomaly'

export async function getAccounts(userId: string, db: Firestore): Promise<AccountInfo[]> {
  const snap = await db
    .collection('plaid_accounts')
    .where('userId', '==', userId)
    .where('isActive', '==', true)
    .get();
  if (snap.empty) return [];

  return snap.docs.map(doc => {
    const d = doc.data();
    return {
      accountId: String(d['accountId'] ?? doc.id),
      accountType: String(d['accountType'] ?? ''),
      accountSubtype: String(d['accountSubtype'] ?? ''),
      mask: String(d['mask'] ?? ''),
      institutionName: String(d['institutionName'] ?? ''),
    };
  });
}

export async function getTransactions(
  userId: string,
  db: Firestore,
  days = 30
): Promise<TransactionInfo[]> {
  const since = new Date();
  since.setDate(since.getDate() - days);
  const sinceStr = since.toISOString().slice(0, 10);

  const snap = await db
    .collection('plaid_transactions')
    .where('userId', '==', userId)
    .where('date', '>=', sinceStr)
    .orderBy('date', 'desc')
    .get();

  if (snap.empty) return [];

  return snap.docs.map(doc => {
    const d = doc.data();
    const cats: unknown = d['category'];
    const category = Array.isArray(cats) && cats.length > 0 ? String(cats[0]) : null;
    return {
      id: String(d['transactionId'] ?? doc.id),
      date: String(d['date'] ?? ''),
      amount: Number(d['amount'] ?? 0),
      currency: String(d['isoCurrencyCode'] ?? 'USD'),
      category,
      accountId: String(d['accountId'] ?? ''),
      pending: Boolean(d['pending'] ?? false),
    };
  });
}

export async function getAnomalies(
  userId: string,
  db: Firestore,
  _days = 30
): Promise<AnomalyInfo[]> {
  // Anomalies are not persisted to their own collection; they are logged to
  // action_log by executeIfAllowed when runAnomalyScan() fires surfaceAnomaly().
  const snap = await db
    .collection('action_log')
    .where('user_id', '==', userId)
    .where('domain', '==', 'financial')
    .where('action_type', '==', 'flag_anomaly')
    .orderBy('ts_created', 'desc')
    .limit(20)
    .get();

  if (snap.empty) return [];

  return snap.docs.map(doc => {
    const d = doc.data();
    const payload = (d['payload'] as Record<string, unknown>) ?? {};
    return {
      id: String(d['action_id'] ?? doc.id),
      transactionId: String(payload['transaction_id'] ?? ''),
      description: String(d['description'] ?? ''),
      score: 0,
      deviation: 0,
    };
  });
}

// Keyword → category lookup. First match wins; longer keyword lists = higher confidence.
const CATEGORY_RULES: Array<{ keywords: string[]; category: string }> = [
  { keywords: ['starbucks', 'dunkin', 'coffee', 'espresso', 'cafe', 'mcdonald', 'burger', 'pizza', 'chipotle', 'subway', 'restaurant', 'grubhub', 'doordash', 'ubereats', 'postmates', 'seamless'], category: 'Food & Drink' },
  { keywords: ['uber', 'lyft', 'taxi', 'metro', 'transit', 'amtrak', 'airlines', 'delta', 'united', 'jetblue', 'southwest', 'parking', 'toll'], category: 'Transportation' },
  { keywords: ['amazon', 'target', 'walmart', 'costco', 'bestbuy', 'etsy', 'ebay', 'shop', 'store', 'mall'], category: 'Shopping' },
  { keywords: ['netflix', 'spotify', 'hulu', 'disney', 'apple', 'google play', 'playstation', 'xbox', 'steam', 'cinema', 'theater'], category: 'Entertainment' },
  { keywords: ['cvs', 'walgreens', 'pharmacy', 'doctor', 'hospital', 'clinic', 'dental', 'vision', 'health', 'gym', 'fitness'], category: 'Health & Medical' },
  { keywords: ['rent', 'mortgage', 'electric', 'water', 'gas', 'internet', 'cable', 'utility', 'comcast', 'verizon', 'at&t', 'tmobile'], category: 'Bills & Utilities' },
  { keywords: ['tuition', 'coursera', 'udemy', 'textbook', 'school', 'university', 'college'], category: 'Education' },
  { keywords: ['venmo', 'zelle', 'paypal', 'cashapp', 'transfer', 'wire'], category: 'Transfers' },
  { keywords: ['salary', 'payroll', 'direct deposit', 'income'], category: 'Income' },
];

export async function categorizeTransaction(
  description: string,
  _amount: number
): Promise<CategoryResult> {
  const lower = description.toLowerCase();

  for (const rule of CATEGORY_RULES) {
    for (const kw of rule.keywords) {
      if (lower.includes(kw)) {
        const confidence = lower === kw || lower.startsWith(kw) ? 1.0 : 0.8;
        return { category: rule.category, confidence };
      }
    }
  }

  return { category: 'Uncategorized', confidence: 0.5 };
}
