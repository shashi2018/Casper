import { Firestore } from '@google-cloud/firestore';
import { MemoryEntry } from './types';

export async function retrieveMemory(
  userId: string,
  db: Firestore,
  limit = 10
): Promise<MemoryEntry[]> {
  const snap = await db
    .collection(`users/${userId}/memory`)
    .orderBy('salience', 'desc')
    .orderBy('ts', 'desc')
    .limit(limit)
    .get();

  return snap.docs.map((d) => d.data() as MemoryEntry);
}
