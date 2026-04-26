import { Firestore } from '@google-cloud/firestore';
import { MemoryEntry, MemorySlice } from './types';
import { retrieveMemory } from './retrieval';
import { getLogger } from '../bot/utils/logger';

export async function loadMemorySlice(
  userId: string,
  db: Firestore
): Promise<MemorySlice> {
  const logger = getLogger();

  let entries: MemoryEntry[] = [];
  try {
    entries = await retrieveMemory(userId, db);
  } catch (err) {
    logger.error('loadMemorySlice failed, returning empty slice', {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  const compiled = compileMemory(entries);
  return { facts: [], people: [], decisions: [], compiled };
}

function compileMemory(entries: MemoryEntry[]): string {
  if (entries.length === 0) return '';

  const lines = ['## Memory'];
  for (const e of entries) {
    lines.push(`- [${e.topic}]: ${e.references.join(', ')}`);
  }
  return lines.join('\n');
}
