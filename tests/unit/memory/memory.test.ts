import { Timestamp } from '@google-cloud/firestore';
import { retrieveMemory } from '../../../src/memory/retrieval';
import { loadMemorySlice } from '../../../src/memory/loader';
import { summarizeMemory } from '../../../src/memory/summarizer';
import { MemoryEntry } from '../../../src/memory/types';

jest.mock('../../../src/bot/utils/logger', () => ({
  getLogger: () => ({
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  }),
}));

function makeTimestamp(daysAgo: number): Timestamp {
  const d = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  return Timestamp.fromDate(d);
}

function makeEntry(
  overrides: Partial<MemoryEntry> & Pick<MemoryEntry, 'topic' | 'salience'>
): MemoryEntry {
  return {
    entry_id: `mem-${Math.random().toString(36).slice(2, 8)}`,
    user_id: 'user-test',
    references: ['test reference'],
    ts: makeTimestamp(1),
    ...overrides,
  };
}

function isTimestampLike(v: unknown): v is { toMillis: () => number } {
  return typeof v === 'object' && v !== null && typeof (v as Record<string, unknown>)['toMillis'] === 'function';
}

type SortSpec = { field: string; dir: 'asc' | 'desc' };
type FilterSpec = { field: string; op: string; value: unknown };

function buildQueryChain(docs: MemoryEntry[], filters: FilterSpec[] = [], sorts: SortSpec[] = [], limitN?: number) {
  const applyFilters = (entries: MemoryEntry[]) =>
    entries.filter((d) => {
      for (const { field, op, value } of filters) {
        const dVal = (d as Record<string, unknown>)[field];
        if (op === '<') {
          if (isTimestampLike(dVal) && isTimestampLike(value)) {
            if (!(dVal.toMillis() < value.toMillis())) return false;
          } else if (typeof dVal === 'number' && typeof value === 'number') {
            if (!(dVal < value)) return false;
          }
        } else if (op === '<=') {
          if (isTimestampLike(dVal) && isTimestampLike(value)) {
            if (!(dVal.toMillis() <= value.toMillis())) return false;
          } else if (typeof dVal === 'number' && typeof value === 'number') {
            if (!(dVal <= value)) return false;
          }
        } else if (op === '>=') {
          if (isTimestampLike(dVal) && isTimestampLike(value)) {
            if (!(dVal.toMillis() >= value.toMillis())) return false;
          }
        }
      }
      return true;
    });

  const applySort = (entries: MemoryEntry[]) => {
    if (sorts.length === 0) return entries;
    return [...entries].sort((a, b) => {
      for (const { field, dir } of sorts) {
        const sign = dir === 'desc' ? -1 : 1;
        const av = (a as Record<string, unknown>)[field];
        const bv = (b as Record<string, unknown>)[field];
        let cmp = 0;
        if (isTimestampLike(av) && isTimestampLike(bv)) {
          cmp = av.toMillis() - bv.toMillis();
        } else if (typeof av === 'number' && typeof bv === 'number') {
          cmp = av - bv;
        }
        if (cmp !== 0) return sign * cmp;
      }
      return 0;
    });
  };

  const chain = {
    where(field: string, op: string, value: unknown) {
      return buildQueryChain(docs, [...filters, { field, op, value }], sorts, limitN);
    },
    orderBy(field: string, direction = 'asc') {
      return buildQueryChain(docs, filters, [...sorts, { field, dir: direction as 'asc' | 'desc' }], limitN);
    },
    limit(n: number) {
      return buildQueryChain(docs, filters, sorts, n);
    },
    async get() {
      let result = applyFilters(docs);
      result = applySort(result);
      if (limitN !== undefined) result = result.slice(0, limitN);
      return {
        docs: result.map((d: MemoryEntry) => ({
          data: () => d,
          ref: { id: d.entry_id, delete: jest.fn().mockResolvedValue(undefined) },
        })),
        size: result.length,
        empty: result.length === 0,
      };
    },
  };
  return chain;
}

function makeDb(docs: MemoryEntry[]) {
  const batchedDeletes: string[] = [];
  const batchedSets: MemoryEntry[] = [];

  return {
    collection: (_path: string) => buildQueryChain(docs),
    doc: (_path: string) => ({
      set: jest.fn(async (data: MemoryEntry) => {
        docs.push(data);
      }),
    }),
    batch: () => ({
      delete: (ref: { id: string }) => { batchedDeletes.push(ref.id); },
      set: (_ref: unknown, data: MemoryEntry) => { batchedSets.push(data); },
      commit: jest.fn(async () => {}),
    }),
    _batchedDeletes: batchedDeletes,
    _batchedSets: batchedSets,
  };
}

describe('retrieveMemory', () => {
  it('returns entries ordered salience DESC then ts DESC', async () => {
    const entries: MemoryEntry[] = [
      makeEntry({ topic: 'low-old', salience: 1, ts: makeTimestamp(10) }),
      makeEntry({ topic: 'high-new', salience: 5, ts: makeTimestamp(1) }),
      makeEntry({ topic: 'high-old', salience: 5, ts: makeTimestamp(5) }),
      makeEntry({ topic: 'mid', salience: 3, ts: makeTimestamp(2) }),
    ];

    const db = makeDb(entries) as unknown as import('@google-cloud/firestore').Firestore;
    const results = await retrieveMemory('user-test', db, 10);

    expect(results[0].topic).toBe('high-new');
    expect(results[1].topic).toBe('high-old');
    expect(results[2].topic).toBe('mid');
    expect(results[3].topic).toBe('low-old');
  });

  it('salience ordering takes priority over recency', async () => {
    const entries: MemoryEntry[] = [
      makeEntry({ topic: 'salience-3-newest', salience: 3, ts: makeTimestamp(0) }),
      makeEntry({ topic: 'salience-5-oldest', salience: 5, ts: makeTimestamp(30) }),
    ];

    const db = makeDb(entries) as unknown as import('@google-cloud/firestore').Firestore;
    const results = await retrieveMemory('user-test', db, 10);

    expect(results[0].topic).toBe('salience-5-oldest');
    expect(results[1].topic).toBe('salience-3-newest');
  });

  it('respects the limit parameter', async () => {
    const entries = Array.from({ length: 15 }, (_, i) =>
      makeEntry({ topic: `entry-${i}`, salience: 3 })
    );
    const db = makeDb(entries) as unknown as import('@google-cloud/firestore').Firestore;
    const results = await retrieveMemory('user-test', db, 5);
    expect(results).toHaveLength(5);
  });

  it('returns empty array when no entries exist', async () => {
    const db = makeDb([]) as unknown as import('@google-cloud/firestore').Firestore;
    const results = await retrieveMemory('user-test', db);
    expect(results).toEqual([]);
  });
});

describe('loadMemorySlice', () => {
  it('formats compiled output as ## Memory block', async () => {
    const entries: MemoryEntry[] = [
      makeEntry({ topic: 'fitness goal', salience: 4, references: ['training for a marathon'] }),
      makeEntry({ topic: 'preference', salience: 3, references: ['prefers dark mode', 'uses vim'] }),
    ];
    const db = makeDb(entries) as unknown as import('@google-cloud/firestore').Firestore;
    const slice = await loadMemorySlice('user-test', db);

    expect(slice.compiled).toMatch(/^## Memory/);
    expect(slice.compiled).toContain('- [fitness goal]: training for a marathon');
    expect(slice.compiled).toContain('- [preference]: prefers dark mode, uses vim');
  });

  it('each line follows [topic]: references format', async () => {
    const entries: MemoryEntry[] = [
      makeEntry({ topic: 'diet', salience: 3, references: ['vegan', 'no gluten'] }),
    ];
    const db = makeDb(entries) as unknown as import('@google-cloud/firestore').Firestore;
    const slice = await loadMemorySlice('user-test', db);
    const lines = slice.compiled.split('\n');
    const entryLine = lines.find((l) => l.startsWith('- [diet]'));
    expect(entryLine).toBe('- [diet]: vegan, no gluten');
  });

  it('returns empty compiled string when no entries', async () => {
    const db = makeDb([]) as unknown as import('@google-cloud/firestore').Firestore;
    const slice = await loadMemorySlice('user-test', db);
    expect(slice.compiled).toBe('');
  });

  it('returns empty slice on Firestore error', async () => {
    const badDb = {
      collection: () => { throw new Error('Firestore unavailable'); },
    } as unknown as import('@google-cloud/firestore').Firestore;

    const slice = await loadMemorySlice('user-test', badDb);
    expect(slice.compiled).toBe('');
    expect(slice.facts).toEqual([]);
  });
});

describe('summarizeMemory — roll-up', () => {
  it('rolls yesterday entries into a salience-5 daily summary', async () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(12, 0, 0, 0);

    const entry1 = makeEntry({ topic: 'goal', salience: 3, ts: Timestamp.fromDate(yesterday), references: ['run a marathon'] });
    const entry2 = makeEntry({ topic: 'pref', salience: 2, ts: Timestamp.fromDate(yesterday), references: ['no coffee'] });

    const db = makeDb([entry1, entry2]) as unknown as import('@google-cloud/firestore').Firestore;
    const typed = db as unknown as ReturnType<typeof makeDb>;

    await summarizeMemory('user-test', db);

    expect(typed._batchedSets).toHaveLength(1);
    const summary = typed._batchedSets[0]!;
    expect(summary.salience).toBe(5);
    expect(summary.topic).toMatch(/^Daily summary \d{4}-\d{2}-\d{2}$/);
    expect(summary.references).toContain('run a marathon');
    expect(summary.references).toContain('no coffee');
    // originals queued for deletion
    expect(typed._batchedDeletes).toContain(entry1.entry_id);
    expect(typed._batchedDeletes).toContain(entry2.entry_id);
  });

  it('skips roll-up when no entries exist for yesterday', async () => {
    const db = makeDb([]) as unknown as import('@google-cloud/firestore').Firestore;
    const typed = db as unknown as ReturnType<typeof makeDb>;
    await summarizeMemory('user-test', db);
    expect(typed._batchedSets).toHaveLength(0);
  });
});

describe('summarizeMemory — prune logic', () => {
  it('prunes entries with salience <= 2 older than 90 days', async () => {
    const oldLow = makeEntry({ topic: 'stale-low', salience: 2, ts: makeTimestamp(100) });
    const oldHigh = makeEntry({ topic: 'stale-high', salience: 4, ts: makeTimestamp(100) });
    const recentLow = makeEntry({ topic: 'recent-low', salience: 1, ts: makeTimestamp(5) });

    const allEntries = [oldLow, oldHigh, recentLow];
    const db = makeDb(allEntries) as unknown as import('@google-cloud/firestore').Firestore;
    const typed = db as unknown as ReturnType<typeof makeDb>;

    await summarizeMemory('user-test', db);

    expect(typed._batchedDeletes).toContain(oldLow.entry_id);
    expect(typed._batchedDeletes).not.toContain(oldHigh.entry_id);
    expect(typed._batchedDeletes).not.toContain(recentLow.entry_id);
  });

  it('does not prune when no stale low-salience entries exist', async () => {
    const recentHigh = makeEntry({ topic: 'recent-high', salience: 5, ts: makeTimestamp(2) });
    const db = makeDb([recentHigh]) as unknown as import('@google-cloud/firestore').Firestore;
    const typed = db as unknown as ReturnType<typeof makeDb>;

    await summarizeMemory('user-test', db);
    expect(typed._batchedDeletes).toHaveLength(0);
  });

  it('does not prune high-salience old entries', async () => {
    const oldHigh = makeEntry({ topic: 'old-critical', salience: 5, ts: makeTimestamp(120) });
    const db = makeDb([oldHigh]) as unknown as import('@google-cloud/firestore').Firestore;
    const typed = db as unknown as ReturnType<typeof makeDb>;

    await summarizeMemory('user-test', db);
    expect(typed._batchedDeletes).not.toContain(oldHigh.entry_id);
  });
});
