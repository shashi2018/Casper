import { resolvePolicy } from '../../../src/autonomy/resolvePolicy';

function makeDb(data: Record<string, unknown> | null) {
  return {
    doc: () => ({
      get: async () => ({
        exists: data !== null,
        data: () => data,
      }),
    }),
  } as unknown as import('@google-cloud/firestore').Firestore;
}

describe('resolvePolicy', () => {
  it('returns default supervised/brief when doc is missing', async () => {
    const policy = await resolvePolicy('financial', 'flag_anomaly', 'user-missing', makeDb(null));
    expect(policy.level).toBe('supervised');
    expect(policy.default_urgency).toBe('brief');
  });

  it('returns the stored policy when doc exists', async () => {
    const db = makeDb({ level: 'auto', default_urgency: 'push', updated_at: { toMillis: () => 0 } });
    const policy = await resolvePolicy('financial', 'flag_anomaly', 'user-stored', db);
    expect(policy.level).toBe('auto');
    expect(policy.default_urgency).toBe('push');
  });

  it('NEVER returns auto as default on malformed level', async () => {
    const db = makeDb({ level: 'INVALID', default_urgency: 'push', updated_at: {} });
    const policy = await resolvePolicy('financial', 'flag_anomaly', 'user-malformed', db);
    expect(policy.level).toBe('supervised');
  });

  it('falls back to default on Firestore error', async () => {
    const db = {
      doc: () => ({ get: async () => { throw new Error('network'); } }),
    } as unknown as import('@google-cloud/firestore').Firestore;
    const policy = await resolvePolicy('financial', 'flag_anomaly', 'user-error', db);
    expect(policy.level).toBe('supervised');
  });

  it('uses in-memory cache for repeated calls', async () => {
    let callCount = 0;
    const db = {
      doc: () => ({
        get: async () => {
          callCount++;
          return { exists: false, data: () => null };
        },
      }),
    } as unknown as import('@google-cloud/firestore').Firestore;

    await resolvePolicy('news', 'summarise', 'user-cache-check', db);
    await resolvePolicy('news', 'summarise', 'user-cache-check', db);
    expect(callCount).toBe(1);
  });
});
