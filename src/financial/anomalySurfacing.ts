import { Firestore } from '@google-cloud/firestore';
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
