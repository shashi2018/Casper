import { Firestore, Timestamp } from '@google-cloud/firestore';
import { AnomalyDetectionResult } from './categorization/types';
import { executeIfAllowed } from '../autonomy/executeIfAllowed';
import { getLogger } from '../bot/utils/logger';

/**
 * Surface a detected anomaly through the autonomy framework.
 *
 * Policy for 'financial'/'flag_anomaly' defaults to supervised+push, so the
 * first run will send a Telegram inline-button proposal to the user.
 *
 * @param anomaly   - The result from detectAnomalies()
 * @param userId    - Firestore/Firebase uid
 * @param chatId    - Telegram chat id (string) for proposal push
 * @param db        - Firestore instance
 */
export async function surfaceAnomaly(
  anomaly: AnomalyDetectionResult,
  userId: string,
  chatId: string,
  db: Firestore
): Promise<void> {
  const logger = getLogger();

  const description =
    `Anomaly detected: ${anomaly.description} ` +
    `(score ${(anomaly.score * 100).toFixed(0)}%, deviation ${anomaly.deviation.toFixed(2)})`;

  const result = await executeIfAllowed(
    'financial',
    'flag_anomaly',
    userId,
    chatId,
    {
      domain: 'financial',
      actionType: 'flag_anomaly',
      description,
      payload: {
        anomaly_id:      anomaly.id,
        transaction_id:  anomaly.transactionId,
        category_id:     anomaly.categoryId,
        type:            anomaly.type,
        expected_value:  anomaly.expectedValue,
        actual_value:    anomaly.actualValue,
      },
    },
    // Executor: mark the anomaly as surfaced in Firestore (read-only effect)
    async () => {
      await db
        .collection(`users/${userId}/anomalies`)
        .doc(anomaly.id)
        .set({ surfaced_at: new Date(), anomaly_id: anomaly.id }, { merge: true });
      return { surfaced: true, anomaly_id: anomaly.id };
    },
    db
  );

  logger.info('surfaceAnomaly result', {
    anomaly_id: anomaly.id,
    autonomy_status: result.status,
    action_id: result.action_id,
  });
}

const LOOKBACK_DAYS = 7;
const RATE_LIMIT_MINUTES = 30;

interface PlaidTransactionDoc {
  transaction_id: string;
  name: string;
  date: string;
  merchant_name?: string;
  amount: number;
  category?: string[];
  [key: string]: unknown;
}

function computeCategoryMedians(
  transactions: PlaidTransactionDoc[]
): Map<string, number> {
  const byCategory = new Map<string, number[]>();

  for (const tx of transactions) {
    const cat = tx.category?.[0] ?? 'uncategorized';
    const bucket = byCategory.get(cat) ?? [];
    bucket.push(Math.abs(tx.amount));
    byCategory.set(cat, bucket);
  }

  const medians = new Map<string, number>();
  for (const [cat, amounts] of byCategory) {
    const sorted = amounts.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 === 0
      ? ((sorted[mid - 1]! + sorted[mid]!) / 2)
      : sorted[mid]!;
    medians.set(cat, median);
  }
  return medians;
}

function getMerchantsSeenBefore(
  allTime: PlaidTransactionDoc[],
  cutoffDays: number
): Set<string> {
  const cutoff = new Date(Date.now() - cutoffDays * 24 * 60 * 60 * 1000)
    .toISOString()
    .split('T')[0]!;
  const seen = new Set<string>();
  for (const tx of allTime) {
    if (tx.date < cutoff && tx.merchant_name) {
      seen.add(tx.merchant_name.toLowerCase());
    }
  }
  return seen;
}

/**
 * Scan the last 7 days of transactions for financial anomalies and surface
 * each finding via the autonomy framework. Rate-limited to 30 min between
 * non-high-severity alerts per user via Firestore.
 */
export async function surfaceFinancialAnomalies(
  userId: string,
  telegramChatId: string,
  db: Firestore
): Promise<void> {
  const logger = getLogger();

  logger.info('surfaceFinancialAnomalies started', { user_id: userId.slice(0, 8) });

  const rateLimitRef = db.doc(`users/${userId}/alert_rate_limits/financial`);
  const rateLimitDoc = await rateLimitRef.get();
  if (rateLimitDoc.exists) {
    const lastAlertMs = (rateLimitDoc.data()!['last_alert_at'] as Timestamp).toMillis();
    const severity: string = rateLimitDoc.data()!['severity'] as string ?? 'normal';
    const elapsed = Date.now() - lastAlertMs;
    if (elapsed < RATE_LIMIT_MINUTES * 60 * 1000 && severity !== 'high') {
      logger.info('surfaceFinancialAnomalies: rate-limited, skipping', {
        user_id: userId.slice(0, 8),
        next_eligible_in_ms: RATE_LIMIT_MINUTES * 60 * 1000 - elapsed,
      });
      return;
    }
  }

  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
  const startStr = startDate.toISOString().split('T')[0]!;

  let recent: PlaidTransactionDoc[] = [];
  try {
    const snap = await db
      .collection('plaid_transactions')
      .where('userId', '==', userId)
      .where('date', '>=', startStr)
      .orderBy('date', 'desc')
      .limit(200)
      .get();
    recent = snap.docs.map((d) => d.data() as PlaidTransactionDoc);
  } catch (err) {
    logger.error('surfaceFinancialAnomalies: failed to fetch transactions', err as Error);
    return;
  }

  if (recent.length === 0) {
    logger.info('surfaceFinancialAnomalies: no transactions', { user_id: userId.slice(0, 8) });
    return;
  }

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split('T')[0]!;
  let allTime: PlaidTransactionDoc[] = [];
  try {
    const snap = await db
      .collection('plaid_transactions')
      .where('userId', '==', userId)
      .where('date', '<', startStr)
      .where('date', '>=', thirtyDaysAgo)
      .orderBy('date', 'desc')
      .limit(500)
      .get();
    allTime = snap.docs.map((d) => d.data() as PlaidTransactionDoc);
  } catch {
    // Non-fatal: new-merchant detection degrades gracefully
  }

  const medians = computeCategoryMedians([...recent, ...allTime]);
  const knownMerchants = getMerchantsSeenBefore(allTime, 30);

  let firedCount = 0;
  for (const tx of recent) {
    const cat = tx.category?.[0] ?? 'uncategorized';
    const amount = Math.abs(tx.amount);
    const median = medians.get(cat) ?? 0;
    const isAmountAnomaly = median > 0 && amount > 3 * median;
    const isNewMerchant =
      tx.merchant_name != null &&
      !knownMerchants.has(tx.merchant_name.toLowerCase());

    if (!isAmountAnomaly && !isNewMerchant) continue;

    const reason = isAmountAnomaly
      ? `amount $${amount.toFixed(2)} is >3× the $${median.toFixed(2)} ${cat} median`
      : `new merchant not seen in 30 days`;

    const description =
      `Financial anomaly: "${tx.merchant_name ?? tx.name}" — ${reason}`;

    await executeIfAllowed(
      'financial',
      'flag_anomaly',
      userId,
      telegramChatId,
      {
        domain: 'financial',
        actionType: 'flag_anomaly',
        description,
        payload: {
          transaction_id: tx.transaction_id,
          merchant: tx.merchant_name ?? tx.name,
          amount,
          category: cat,
          reason: isAmountAnomaly ? 'amount_anomaly' : 'new_merchant',
          median,
        },
      },
      async () => ({ flagged: true, transaction_id: tx.transaction_id }),
      db
    );
    firedCount++;
  }

  if (firedCount > 0) {
    await rateLimitRef.set({
      last_alert_at: Timestamp.now(),
      severity: 'normal',
    });
  }

  logger.info('surfaceFinancialAnomalies complete', {
    user_id: userId.slice(0, 8),
    anomalies_found: firedCount,
  });
}
