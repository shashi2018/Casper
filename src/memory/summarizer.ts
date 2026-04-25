import { Firestore, Timestamp } from '@google-cloud/firestore';
import { callLLM } from '../orchestrator/llm/client';
import { MemoryFact } from './types';
import { getLogger } from '../bot/utils/logger';

// Facts with confidence below this threshold are candidates for 90-day pruning
const LOW_CONFIDENCE_THRESHOLD = 0.5;
const DECAY_DAYS = 90;

const SUMMARY_SYSTEM_PROMPT = `You are a memory summarizer. Given a list of facts, people, and decisions from a user's day, write a concise paragraph (2–4 sentences) that captures the key points worth remembering. Focus on durable information — preferences, goals, commitments, relationships — not ephemeral details. Be direct and specific.`;

/**
 * Generate and persist a rolling daily memory summary, then prune stale
 * low-confidence facts. Called by Cloud Scheduler at 23:00 ET each day.
 */
export async function runMemorySummary(userId: string, db: Firestore): Promise<void> {
  const logger = getLogger();
  logger.info('Memory summary started', { user_id: userId.slice(0, 8) });

  await Promise.all([
    writeDailySummary(userId, db, logger),
    pruneDecayedFacts(userId, db, logger),
  ]);

  logger.info('Memory summary complete', { user_id: userId.slice(0, 8) });
}

async function writeDailySummary(
  userId: string,
  db: Firestore,
  logger: ReturnType<typeof import('../bot/utils/logger').getLogger>
): Promise<void> {
  // Load all facts, people, decisions written in the past 24 h
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const sinceTs = Timestamp.fromDate(since);

  const [factsSnap, peopleSnap, decisionsSnap] = await Promise.all([
    db.collection(`users/${userId}/memory/facts/items`)
      .where('ts_created', '>=', sinceTs)
      .limit(50)
      .get(),
    db.collection(`users/${userId}/memory/people/items`)
      .where('ts_created', '>=', sinceTs)
      .limit(20)
      .get(),
    db.collection(`users/${userId}/memory/decisions/items`)
      .where('ts_decided', '>=', sinceTs)
      .limit(10)
      .get(),
  ]);

  const totalItems = factsSnap.size + peopleSnap.size + decisionsSnap.size;
  if (totalItems === 0) {
    logger.debug('Memory summary: nothing new today, skipping', { user_id: userId.slice(0, 8) });
    return;
  }

  const lines: string[] = [];
  factsSnap.docs.forEach(d => {
    const f = d.data();
    lines.push(`FACT [${f['category']}]: ${f['content']}`);
  });
  peopleSnap.docs.forEach(d => {
    const p = d.data();
    lines.push(`PERSON: ${p['name']} — ${p['context']}`);
  });
  decisionsSnap.docs.forEach(d => {
    const dec = d.data();
    lines.push(`DECISION: ${dec['summary']}`);
  });

  let summaryText: string;
  try {
    const result = await callLLM({
      systemPrompt: SUMMARY_SYSTEM_PROMPT,
      userMessage: lines.join('\n'),
      taskType: 'extract',
      cacheSystemPrompt: false,
    });
    summaryText = result.text.trim();
  } catch (err) {
    logger.warn('Memory summary: LLM call failed, skipping summary write', {
      error: err instanceof Error ? err.message : String(err),
      user_id: userId.slice(0, 8),
    });
    return;
  }

  const today = new Date().toISOString().split('T')[0]!;
  await db.doc(`users/${userId}/memory/daily_summaries/${today}`).set({
    date: today,
    summary: summaryText,
    item_count: totalItems,
    ts_created: Timestamp.now(),
  });

  logger.info('Memory daily summary written', {
    date: today,
    item_count: totalItems,
    user_id: userId.slice(0, 8),
  });
}

async function pruneDecayedFacts(
  userId: string,
  db: Firestore,
  logger: ReturnType<typeof import('../bot/utils/logger').getLogger>
): Promise<void> {
  const cutoff = new Date(Date.now() - DECAY_DAYS * 24 * 60 * 60 * 1000);
  const cutoffTs = Timestamp.fromDate(cutoff);

  const snap = await db
    .collection(`users/${userId}/memory/facts/items`)
    .where('confidence', '<', LOW_CONFIDENCE_THRESHOLD)
    .where('ts_created', '<', cutoffTs)
    .limit(100)
    .get();

  if (snap.empty) return;

  const batch = db.batch();
  snap.docs.forEach(d => {
    const f = d.data() as MemoryFact;
    // Never prune user-stated facts regardless of confidence
    if (f.source === 'user_stated') return;
    batch.delete(d.ref);
  });
  await batch.commit();

  logger.info('Memory pruning complete', {
    pruned: snap.size,
    user_id: userId.slice(0, 8),
  });
}
