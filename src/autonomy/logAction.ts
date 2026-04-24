import crypto from 'crypto';
import { Firestore, Timestamp } from '@google-cloud/firestore';
import { ActionLogEntry, ActionStatus, AutonomyLevel, Urgency } from './types';
import { getLogger } from '../bot/utils/logger';

export type PartialActionLog = Omit<ActionLogEntry, 'action_id' | 'ts_created' | 'ts_updated'>;

export async function logAction(
  entry: PartialActionLog,
  db: Firestore
): Promise<string> {
  const logger = getLogger();
  const action_id = `act-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const now = Timestamp.now();

  const doc: ActionLogEntry = {
    ...entry,
    action_id,
    ts_created: now,
    ts_updated: now,
  };

  await db
    .collection(`users/${entry.user_id}/action_log`)
    .doc(action_id)
    .set(doc);

  logger.info('Action logged', {
    action_id,
    domain: entry.domain,
    action_type: entry.action_type,
    status: entry.status,
    autonomy_level: entry.autonomy_level,
  });

  return action_id;
}

export async function updateActionLog(
  userId: string,
  actionId: string,
  updates: Partial<Pick<ActionLogEntry, 'status' | 'outcome'>>,
  db: Firestore
): Promise<void> {
  await db
    .collection(`users/${userId}/action_log`)
    .doc(actionId)
    .update({ ...updates, ts_updated: Timestamp.now() });
}

export { ActionStatus, AutonomyLevel, Urgency };
