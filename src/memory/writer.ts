import crypto from 'crypto';
import { Firestore, Timestamp } from '@google-cloud/firestore';
import { MemoryFact, MemoryPerson, MemoryDecision } from './types';
import { executeIfAllowed } from '../autonomy/executeIfAllowed';
import { getLogger } from '../bot/utils/logger';

export async function writeFact(
  userId: string,
  chatId: string,
  fact: Omit<MemoryFact, 'fact_id' | 'user_id' | 'ts_created' | 'ts_updated'>,
  db: Firestore
): Promise<void> {
  const fact_id = `fact-${crypto.randomBytes(6).toString('hex')}`;
  const now = Timestamp.now();

  await executeIfAllowed(
    'memory',
    'write_fact',
    userId,
    chatId,
    {
      domain: 'memory',
      actionType: 'write_fact',
      description: `Remember: ${fact.content}`,
      payload: { fact_id, ...fact },
    },
    async () => {
      const doc: MemoryFact = {
        ...fact,
        fact_id,
        user_id: userId,
        ts_created: now,
        ts_updated: now,
      };
      await db.doc(`users/${userId}/memory/facts/items/${fact_id}`).set(doc);
      return { fact_id };
    },
    db
  );
}

export async function writePerson(
  userId: string,
  chatId: string,
  person: Omit<MemoryPerson, 'person_id' | 'user_id' | 'ts_created' | 'ts_updated'>,
  db: Firestore
): Promise<void> {
  const logger = getLogger();
  const person_id = `person-${crypto.randomBytes(6).toString('hex')}`;
  const now = Timestamp.now();

  const doc: MemoryPerson = {
    ...person,
    person_id,
    user_id: userId,
    ts_created: now,
    ts_updated: now,
  };

  await db.doc(`users/${userId}/memory/people/items/${person_id}`).set(doc);
  logger.info('Memory person written', { person_id, user_id: userId.slice(0, 8) });
}

export async function writeDecision(
  userId: string,
  decision: Omit<MemoryDecision, 'decision_id' | 'user_id' | 'ts_created'>,
  db: Firestore
): Promise<void> {
  const logger = getLogger();
  const decision_id = `dec-${crypto.randomBytes(6).toString('hex')}`;
  const now = Timestamp.now();

  const doc: MemoryDecision = {
    ...decision,
    decision_id,
    user_id: userId,
    ts_created: now,
  };

  await db.doc(`users/${userId}/memory/decisions/items/${decision_id}`).set(doc);
  logger.info('Memory decision written', { decision_id, user_id: userId.slice(0, 8) });
}
