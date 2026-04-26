import crypto from 'crypto';
import { Firestore, Timestamp } from '@google-cloud/firestore';
import { MemoryEntry } from './types';
import { getLogger } from '../bot/utils/logger';

const PRUNE_SALIENCE_MAX = 2;
const PRUNE_AGE_DAYS = 90;

export async function summarizeMemory(userId: string, db: Firestore): Promise<void> {
  const logger = getLogger();
  logger.info('Memory summarizer started', { user_id: userId.slice(0, 8) });

  await Promise.all([
    rollYesterdayEntries(userId, db, logger),
    pruneStaleEntries(userId, db, logger),
  ]);

  logger.info('Memory summarizer complete', { user_id: userId.slice(0, 8) });
}

async function rollYesterdayEntries(
  userId: string,
  db: Firestore,
  logger: ReturnType<typeof import('../bot/utils/logger').getLogger>
): Promise<void> {
  const now = new Date();
  const yesterdayStart = new Date(now);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);
  yesterdayStart.setHours(0, 0, 0, 0);

  const yesterdayEnd = new Date(yesterdayStart);
  yesterdayEnd.setHours(23, 59, 59, 999);

  const snap = await db
    .collection(`users/${userId}/memory`)
    .where('ts', '>=', Timestamp.fromDate(yesterdayStart))
    .where('ts', '<=', Timestamp.fromDate(yesterdayEnd))
    .get();

  if (snap.empty) {
    logger.debug('Memory summarizer: no entries from yesterday', { user_id: userId.slice(0, 8) });
    return;
  }

  const dateLabel = yesterdayStart.toISOString().split('T')[0]!;
  const allRefs: string[] = [];
  const batch = db.batch();

  snap.docs.forEach((d) => {
    const e = d.data() as MemoryEntry;
    allRefs.push(...e.references);
    batch.delete(d.ref);
  });

  const summaryId = `mem-${crypto.randomBytes(6).toString('hex')}`;
  const summary: MemoryEntry = {
    entry_id: summaryId,
    user_id: userId,
    topic: `Daily summary ${dateLabel}`,
    salience: 5,
    references: allRefs,
    ts: Timestamp.fromDate(yesterdayEnd),
  };

  batch.set(db.doc(`users/${userId}/memory/${summaryId}`), summary);
  await batch.commit();

  logger.info('Memory daily summary written', {
    date: dateLabel,
    rolled: snap.size,
    user_id: userId.slice(0, 8),
  });
}

async function pruneStaleEntries(
  userId: string,
  db: Firestore,
  logger: ReturnType<typeof import('../bot/utils/logger').getLogger>
): Promise<void> {
  const cutoff = new Date(Date.now() - PRUNE_AGE_DAYS * 24 * 60 * 60 * 1000);
  const cutoffTs = Timestamp.fromDate(cutoff);

  const snap = await db
    .collection(`users/${userId}/memory`)
    .where('salience', '<=', PRUNE_SALIENCE_MAX)
    .where('ts', '<', cutoffTs)
    .limit(100)
    .get();

  if (snap.empty) return;

  const batch = db.batch();
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();

  logger.info('Memory pruning complete', {
    pruned: snap.size,
    user_id: userId.slice(0, 8),
  });
}

export async function runMemorySummary(userId: string, db: Firestore): Promise<void> {
  return summarizeMemory(userId, db);
}
