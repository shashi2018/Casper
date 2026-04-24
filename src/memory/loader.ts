import { Firestore } from '@google-cloud/firestore';
import { MemoryFact, MemoryPerson, MemoryDecision, MemorySlice } from './types';
import { getLogger } from '../bot/utils/logger';

const MAX_FACTS = 10;
const MAX_PEOPLE = 5;
const MAX_DECISIONS = 3;

export async function loadMemorySlice(
  userId: string,
  db: Firestore,
  tags?: string[]
): Promise<MemorySlice> {
  const logger = getLogger();

  const [facts, people, decisions] = await Promise.all([
    loadFacts(userId, db, tags),
    loadPeople(userId, db),
    loadDecisions(userId, db),
  ]).catch((err) => {
    logger.error('loadMemorySlice failed, returning empty slice', {
      error: err instanceof Error ? err.message : String(err),
    });
    return [[], [], []] as [MemoryFact[], MemoryPerson[], MemoryDecision[]];
  });

  const compiled = compileMemory(facts, people, decisions);
  return { facts, people, decisions, compiled };
}

async function loadFacts(userId: string, db: Firestore, tags?: string[]): Promise<MemoryFact[]> {
  let q = db
    .collection(`users/${userId}/memory/facts/items`)
    .orderBy('ts_updated', 'desc')
    .limit(MAX_FACTS);

  if (tags && tags.length > 0) {
    q = q.where('tags', 'array-contains-any', tags.slice(0, 10)) as typeof q;
  }

  const snap = await q.get();
  return snap.docs.map((d) => d.data() as MemoryFact);
}

async function loadPeople(userId: string, db: Firestore): Promise<MemoryPerson[]> {
  const snap = await db
    .collection(`users/${userId}/memory/people/items`)
    .orderBy('last_interaction', 'desc')
    .limit(MAX_PEOPLE)
    .get();
  return snap.docs.map((d) => d.data() as MemoryPerson);
}

async function loadDecisions(userId: string, db: Firestore): Promise<MemoryDecision[]> {
  const snap = await db
    .collection(`users/${userId}/memory/decisions/items`)
    .orderBy('ts_decided', 'desc')
    .limit(MAX_DECISIONS)
    .get();
  return snap.docs.map((d) => d.data() as MemoryDecision);
}

function compileMemory(
  facts: MemoryFact[],
  people: MemoryPerson[],
  decisions: MemoryDecision[]
): string {
  if (facts.length === 0 && people.length === 0 && decisions.length === 0) return '';

  const lines: string[] = ['## Memory\n'];

  if (facts.length > 0) {
    lines.push('**What I know about you:**');
    facts.forEach((f) => lines.push(`- [${f.category}] ${f.content}`));
    lines.push('');
  }

  if (people.length > 0) {
    lines.push('**People:**');
    people.forEach((p) => lines.push(`- ${p.name}${p.relationship ? ` (${p.relationship})` : ''}: ${p.context}`));
    lines.push('');
  }

  if (decisions.length > 0) {
    lines.push('**Recent decisions:**');
    decisions.forEach((d) => lines.push(`- ${d.summary}`));
    lines.push('');
  }

  return lines.join('\n');
}
