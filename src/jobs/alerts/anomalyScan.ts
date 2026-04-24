import { Firestore } from '@google-cloud/firestore';
import { detectAnomalies } from '../../financial/categorization/algorithms/anomaly-detection';
import { surfaceAnomaly } from '../../financial/anomalySurfacing';
import { getLogger } from '../../bot/utils/logger';
import { PlaidTransaction } from '../../integrations/plaid/types';

interface AnomalyScanContext {
  userId: string;
  telegramChatId: string;
  db: Firestore;
}

const MIN_ANOMALY_SCORE = 0.6;

export async function runAnomalyScan(ctx: AnomalyScanContext): Promise<void> {
  const logger = getLogger();
  const { userId, telegramChatId, db } = ctx;

  logger.info('Anomaly scan started', { user_id: userId.slice(0, 8) });

  const endDate = new Date();
  const startDate = new Date(endDate.getTime() - 7 * 24 * 60 * 60 * 1000);
  const startStr = startDate.toISOString().split('T')[0]!;

  let transactions: PlaidTransaction[] = [];
  try {
    const snap = await db
      .collection('plaid_transactions')
      .where('userId', '==', userId)
      .where('date', '>=', startStr)
      .orderBy('date', 'desc')
      .limit(200)
      .get();

    transactions = snap.docs.map((d) => d.data() as PlaidTransaction);
  } catch (err) {
    logger.error('Anomaly scan: failed to fetch transactions', err as Error);
    return;
  }

  if (transactions.length < 10) {
    logger.info('Anomaly scan: too few transactions for analysis', {
      count: transactions.length,
    });
    return;
  }

  const categoryMap = new Map<string, { name: string }>(
    transactions
      .flatMap((t) => t.category ?? [])
      .filter(Boolean)
      .map((c) => [c, { name: c }] as [string, { name: string }])
  );

  const anomalies = detectAnomalies(transactions, categoryMap);
  const significant = anomalies.filter((a) => a.score >= MIN_ANOMALY_SCORE);

  logger.info('Anomaly scan complete', {
    total: anomalies.length,
    significant: significant.length,
  });

  for (const anomaly of significant) {
    await surfaceAnomaly(anomaly, userId, telegramChatId, db);
  }
}
