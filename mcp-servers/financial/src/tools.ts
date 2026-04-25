import { Firestore } from '@google-cloud/firestore';
import { AccountInfo, TransactionInfo, AnomalyInfo, CategoryResult } from './types';

// Firestore collection layout (written by main service's Plaid webhook handler):
//   users/{userId}/plaid_accounts/{accountId}  — account snapshot
//   users/{userId}/transactions/{txId}          — transaction record
//   users/{userId}/anomalies/{anomalyId}        — anomaly record (written by anomaly-detection job)

export async function getAccounts(userId: string, db: Firestore): Promise<AccountInfo[]> {
  const snap = await db.collection(`users/${userId}/plaid_accounts`).get();
  if (snap.empty) return [];

  return snap.docs.map(doc => {
    const d = doc.data();
    return {
      accountId: doc.id,
      name: String(d['name'] ?? ''),
      type: String(d['type'] ?? ''),
      balanceCurrent: d['balanceCurrent'] != null ? Number(d['balanceCurrent']) : null,
      balanceAvailable: d['balanceAvailable'] != null ? Number(d['balanceAvailable']) : null,
      currency: String(d['currency'] ?? 'USD'),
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

  const snap = await db
    .collection(`users/${userId}/transactions`)
    .where('date', '>=', since.toISOString().slice(0, 10))
    .orderBy('date', 'desc')
    .get();

  if (snap.empty) return [];

  return snap.docs.map(doc => {
    const d = doc.data();
    return {
      id: doc.id,
      date: String(d['date'] ?? ''),
      amount: Number(d['amount'] ?? 0),
      description: String(d['description'] ?? d['name'] ?? ''),
      category: d['category'] != null ? String(d['category']) : null,
      accountId: String(d['accountId'] ?? ''),
    };
  });
}

export async function getAnomalies(
  userId: string,
  db: Firestore,
  // days param reserved for future filtering; current impl returns latest 20
  _days = 30
): Promise<AnomalyInfo[]> {
  const snap = await db
    .collection(`users/${userId}/anomalies`)
    .orderBy('ts', 'desc')
    .limit(20)
    .get();

  if (snap.empty) return [];

  return snap.docs.map(doc => {
    const d = doc.data();
    return {
      id: doc.id,
      transactionId: String(d['transactionId'] ?? ''),
      description: String(d['description'] ?? ''),
      score: Number(d['score'] ?? 0),
      deviation: Number(d['deviation'] ?? 0),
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
        // Confidence: 1.0 for exact match, 0.8 for partial word match
        const confidence = lower === kw || lower.startsWith(kw) ? 1.0 : 0.8;
        return { category: rule.category, confidence };
      }
    }
  }

  return { category: 'Uncategorized', confidence: 0.5 };
}
