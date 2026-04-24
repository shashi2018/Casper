import { Firestore } from '@google-cloud/firestore';
import { updateActionLog } from './logAction';
import { ActionLogEntry } from './types';
import { getLogger } from '../bot/utils/logger';

export type CallbackSender = (chatId: number, text: string) => Promise<void>;

/**
 * Returns true if `data` is an autonomy callback (confirm/reject/details).
 * Call this before routeAutonomyCallback to avoid unnecessary Firestore reads.
 */
export function isAutonomyCallback(data: string): boolean {
  return /^(confirm|reject|details):act-/.test(data);
}

export async function routeAutonomyCallback(
  callbackData: string,
  fromUserId: number,
  chatId: number,
  sendMessage: CallbackSender,
  db: Firestore
): Promise<void> {
  const logger = getLogger();
  const [action, actionId] = callbackData.split(':') as [string, string];

  // Derive userId from Telegram numeric id (stored as string in Firestore)
  const userId = String(fromUserId);

  const docRef = db.collection(`users/${userId}/action_log`).doc(actionId);

  let entry: ActionLogEntry;
  try {
    const snap = await docRef.get();
    if (!snap.exists) {
      await sendMessage(chatId, '⚠️ Action not found or already resolved.');
      return;
    }
    entry = snap.data() as ActionLogEntry;
  } catch (err) {
    logger.error('callbackHandler: Firestore read failed', err as Error);
    await sendMessage(chatId, '⚠️ Could not retrieve action. Please try again.');
    return;
  }

  // Idempotency — ignore duplicate taps on already-resolved actions
  if (entry.status !== 'proposed') {
    await sendMessage(chatId, `ℹ️ This action is already *${entry.status}*.`);
    return;
  }

  if (action === 'details') {
    const payload = entry.payload ? JSON.stringify(entry.payload, null, 2) : 'No additional details.';
    await sendMessage(
      chatId,
      `*Action details*\nID: \`${actionId}\`\n${entry.description}\n\`\`\`\n${payload}\n\`\`\``
    );
    return;
  }

  if (action === 'confirm') {
    // Mark confirmed — executor is stored via the action_log payload
    // The originating service must poll for 'confirmed' status and invoke the executor.
    // (In 6.3.5 the anomaly service does this; full executor wiring comes then.)
    await updateActionLog(userId, actionId, { status: 'confirmed' }, db);
    logger.info('Action confirmed via Telegram', { action_id: actionId });
    await sendMessage(chatId, `✅ Confirmed. Casper will proceed with: _${entry.description}_`);
    return;
  }

  if (action === 'reject') {
    await updateActionLog(userId, actionId, { status: 'rejected' }, db);
    logger.info('Action rejected via Telegram', { action_id: actionId });
    await sendMessage(chatId, `❌ Rejected. Casper will not proceed.`);
    return;
  }

  logger.warn('callbackHandler: unrecognised action prefix', { callbackData });
}
