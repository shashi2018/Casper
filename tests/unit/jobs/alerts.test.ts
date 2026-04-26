import { Firestore, Timestamp } from '@google-cloud/firestore';

jest.mock('../../../src/autonomy/executeIfAllowed', () => ({
  executeIfAllowed: jest.fn().mockResolvedValue({ status: 'observed', action_id: 'act-test' }),
}));

jest.mock('../../../src/bot/utils/logger', () => ({
  getLogger: () => ({
    info: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
  }),
}));

import { surfaceFinancialAnomalies } from '../../../src/financial/anomalySurfacing';
import { checkMeetingPrep } from '../../../src/calendar/meetingPrepCheck';
import { watchTravelDisruptions } from '../../../src/travel/disruptionWatcher';
import { executeIfAllowed } from '../../../src/autonomy/executeIfAllowed';

const mockExecute = executeIfAllowed as jest.MockedFunction<typeof executeIfAllowed>;

// ---------------------------------------------------------------------------
// Firestore mock helpers
// ---------------------------------------------------------------------------

type DocData = Record<string, unknown>;

interface MockDocRef {
  get: () => Promise<{ exists: boolean; data: () => DocData | undefined }>;
  set: jest.Mock;
  update: jest.Mock;
}

function makeDocRef(exists: boolean, data: DocData = {}): MockDocRef {
  return {
    get: async () => ({ exists, data: () => (exists ? data : undefined) }),
    set: jest.fn().mockResolvedValue(undefined),
    update: jest.fn().mockResolvedValue(undefined),
  };
}

/**
 * Build a minimal Firestore double.
 * docs: path → { exists, data } — used for `db.doc(path)` calls.
 * collections: path → array of docs — used for `db.collection(path).where(...).get()`.
 */
function makeDb(
  docs: Record<string, { exists: boolean; data: DocData }>,
  collections: Record<string, DocData[]> = {}
): Firestore {
  const docRefs: Record<string, MockDocRef> = {};

  return {
    doc: (path: string) => {
      if (!docRefs[path]) {
        const entry = docs[path] ?? { exists: false, data: {} };
        docRefs[path] = makeDocRef(entry.exists, entry.data);
      }
      return docRefs[path];
    },
    collection: (path: string) => {
      const rows = collections[path] ?? [];
      // Chainable query builder that always returns the same snapshot
      const snap = {
        docs: rows.map((data, i) => ({
          id: data['_id'] ?? `doc-${i}`,
          data: () => data,
        })),
      };
      const chain: Record<string, unknown> = {
        where: () => chain,
        orderBy: () => chain,
        limit: () => chain,
        get: async () => snap,
        doc: (id: string) => {
          const fullPath = `${path}/${id}`;
          if (!docRefs[fullPath]) {
            const entry = docs[fullPath] ?? { exists: false, data: {} };
            docRefs[fullPath] = makeDocRef(entry.exists, entry.data);
          }
          return docRefs[fullPath];
        },
      };
      return chain;
    },
    _docRefs: docRefs,
  } as unknown as Firestore;
}

// ---------------------------------------------------------------------------
// surfaceFinancialAnomalies
// ---------------------------------------------------------------------------

describe('surfaceFinancialAnomalies', () => {
  beforeEach(() => jest.clearAllMocks());

  it('skips when rate-limited (< 30 min, normal severity)', async () => {
    const recentMs = Date.now() - 5 * 60 * 1000; // 5 min ago
    const db = makeDb({
      'users/u1/alert_rate_limits/financial': {
        exists: true,
        data: { last_alert_at: Timestamp.fromMillis(recentMs), severity: 'normal' },
      },
    });

    await surfaceFinancialAnomalies('u1', 'chat1', db);

    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('bypasses rate limit when severity = high', async () => {
    const recentMs = Date.now() - 5 * 60 * 1000;
    const txDate = new Date().toISOString().split('T')[0]!;
    const db = makeDb(
      {
        'users/u1/alert_rate_limits/financial': {
          exists: true,
          data: { last_alert_at: Timestamp.fromMillis(recentMs), severity: 'high' },
        },
      },
      {
        plaid_transactions: [
          {
            _id: 'tx1',
            userId: 'u1',
            transaction_id: 'tx1',
            date: txDate,
            amount: 999,
            category: ['Electronics'],
            merchant_name: 'SuperShop',
            name: 'SuperShop',
          },
        ],
      }
    );

    await surfaceFinancialAnomalies('u1', 'chat1', db);
    // With only one transaction the median === amount, so no 3× anomaly.
    // New-merchant check fires if it wasn't in allTime (allTime is empty here).
    expect(mockExecute).toHaveBeenCalled();
  });

  it('fires for amount anomaly (> 3× category median)', async () => {
    const today = new Date().toISOString().split('T')[0]!;
    // Two historical transactions to establish median of 10, then one spike at 50
    const db = makeDb(
      {},
      {
        plaid_transactions: [
          {
            _id: 'tx-low1',
            userId: 'u1',
            transaction_id: 'tx-low1',
            date: today,
            amount: 10,
            category: ['Food'],
            merchant_name: 'CafeA',
            name: 'CafeA',
          },
          {
            _id: 'tx-low2',
            userId: 'u1',
            transaction_id: 'tx-low2',
            date: today,
            amount: 10,
            category: ['Food'],
            merchant_name: 'CafeB',
            name: 'CafeB',
          },
          {
            _id: 'tx-spike',
            userId: 'u1',
            transaction_id: 'tx-spike',
            date: today,
            amount: 50,
            category: ['Food'],
            merchant_name: 'CafeC',
            name: 'CafeC',
          },
        ],
      }
    );

    await surfaceFinancialAnomalies('u1', 'chat1', db);

    const calls = mockExecute.mock.calls;
    const anomalyCall = calls.find(
      (c) =>
        c[1] === 'flag_anomaly' &&
        (c[4].payload as Record<string, unknown>)['reason'] === 'amount_anomaly'
    );
    expect(anomalyCall).toBeDefined();
  });

  it('fires for new merchant not seen in 30 days', async () => {
    const today = new Date().toISOString().split('T')[0]!;
    const db = makeDb(
      {},
      {
        plaid_transactions: [
          {
            _id: 'tx-new',
            userId: 'u1',
            transaction_id: 'tx-new',
            date: today,
            amount: 20,
            category: ['Shopping'],
            merchant_name: 'BrandNewStore',
            name: 'BrandNewStore',
          },
        ],
      }
    );

    await surfaceFinancialAnomalies('u1', 'chat1', db);

    const newMerchantCall = mockExecute.mock.calls.find(
      (c) =>
        (c[4].payload as Record<string, unknown>)['reason'] === 'new_merchant'
    );
    expect(newMerchantCall).toBeDefined();
  });

  it('does not fire for known merchant seen in 30-day window', async () => {
    const today = new Date().toISOString().split('T')[0]!;
    // Date older than 30 days so getMerchantsSeenBefore registers it as known
    const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0]!;
    // The mock ignores .where() filters, so both recent and allTime queries
    // return all rows. getMerchantsSeenBefore(allTime, 30) marks a merchant as
    // known only when tx.date < (now - 30 days), so the historical record must
    // be > 30 days old to land in knownMerchants.
    const db = makeDb(
      {},
      {
        plaid_transactions: [
          {
            _id: 'tx-recent',
            userId: 'u1',
            transaction_id: 'tx-recent',
            date: today,
            amount: 20,
            category: ['Shopping'],
            merchant_name: 'FamiliarStore',
            name: 'FamiliarStore',
          },
          {
            _id: 'tx-hist',
            userId: 'u1',
            transaction_id: 'tx-hist',
            date: fortyDaysAgo,
            amount: 18,
            category: ['Shopping'],
            merchant_name: 'FamiliarStore',
            name: 'FamiliarStore',
          },
        ],
      }
    );

    await surfaceFinancialAnomalies('u1', 'chat1', db);

    const newMerchantCall = mockExecute.mock.calls.find(
      (c) =>
        (c[4].payload as Record<string, unknown>)['reason'] === 'new_merchant'
    );
    expect(newMerchantCall).toBeUndefined();
  });

  it('writes rate limit timestamp after firing', async () => {
    const today = new Date().toISOString().split('T')[0]!;
    const docRefs: Record<string, MockDocRef> = {};

    const db = {
      doc: (path: string) => {
        if (!docRefs[path]) {
          docRefs[path] = makeDocRef(false);
        }
        return docRefs[path];
      },
      collection: () => {
        const snap = {
          docs: [
            {
              id: 'tx1',
              data: () => ({
                userId: 'u1',
                transaction_id: 'tx1',
                date: today,
                amount: 20,
                category: ['General'],
                merchant_name: 'AcmeCorp',
                name: 'AcmeCorp',
              }),
            },
          ],
        };
        const chain: Record<string, unknown> = {
          where: () => chain,
          orderBy: () => chain,
          limit: () => chain,
          get: async () => snap,
          doc: (id: string) => makeDocRef(false),
        };
        return chain;
      },
    } as unknown as Firestore;

    await surfaceFinancialAnomalies('u1', 'chat1', db);

    const rateRef = docRefs['users/u1/alert_rate_limits/financial'];
    expect(rateRef?.set).toHaveBeenCalled();
  });

  it('does nothing when there are no transactions', async () => {
    const db = makeDb({}, { plaid_transactions: [] });
    await surfaceFinancialAnomalies('u1', 'chat1', db);
    expect(mockExecute).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// checkMeetingPrep
// ---------------------------------------------------------------------------

describe('checkMeetingPrep', () => {
  beforeEach(() => jest.clearAllMocks());

  it('skips when rate-limited (< 30 min ago)', async () => {
    const recentMs = Date.now() - 10 * 60 * 1000;
    const db = makeDb({
      'users/u2/alert_rate_limits/calendar': {
        exists: true,
        data: { last_alert_at: Timestamp.fromMillis(recentMs) },
      },
    });

    await checkMeetingPrep('u2', 'chat2', db);

    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('proceeds when rate limit expired (> 30 min ago)', async () => {
    const oldMs = Date.now() - 45 * 60 * 1000;
    const now = new Date();
    const eventStart = new Date(now.getTime() + 10 * 60 * 1000); // 10 min from now

    const db = makeDb(
      {
        'users/u2/alert_rate_limits/calendar': {
          exists: true,
          data: { last_alert_at: Timestamp.fromMillis(oldMs) },
        },
      },
      {
        'users/u2/calendar_events': [
          {
            _id: 'ev1',
            event_id: 'ev1',
            summary: 'Stand-up',
            start: Timestamp.fromDate(eventStart),
            end: Timestamp.fromDate(new Date(eventStart.getTime() + 30 * 60 * 1000)),
          },
        ],
        'users/u2/meeting_prep_alerts': [],
      }
    );

    await checkMeetingPrep('u2', 'chat2', db);

    expect(mockExecute).toHaveBeenCalled();
    const call = mockExecute.mock.calls[0]!;
    expect(call[0]).toBe('calendar');
    expect(call[1]).toBe('meeting_no_prep');
  });

  it('writes rate limit after run', async () => {
    const docRefs: Record<string, MockDocRef> = {};

    const now = new Date();
    const eventStart = new Date(now.getTime() + 15 * 60 * 1000);

    const db = {
      doc: (path: string) => {
        if (!docRefs[path]) docRefs[path] = makeDocRef(false);
        return docRefs[path];
      },
      collection: (path: string) => {
        const rows: DocData[] =
          path.endsWith('calendar_events')
            ? [
                {
                  _id: 'ev2',
                  event_id: 'ev2',
                  summary: 'Review',
                  start: Timestamp.fromDate(eventStart),
                  end: Timestamp.fromDate(new Date(eventStart.getTime() + 30 * 60 * 1000)),
                },
              ]
            : [];
        const snap = { docs: rows.map((d) => ({ id: d['_id'] ?? 'x', data: () => d })) };
        const chain: Record<string, unknown> = {
          where: () => chain,
          orderBy: () => chain,
          limit: () => chain,
          get: async () => snap,
          doc: (id: string) => {
            const k = `${path}/${id}`;
            if (!docRefs[k]) docRefs[k] = makeDocRef(false);
            return docRefs[k];
          },
        };
        return chain;
      },
    } as unknown as Firestore;

    await checkMeetingPrep('u2', 'chat2', db);

    const rateRef = docRefs['users/u2/alert_rate_limits/calendar'];
    expect(rateRef?.set).toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// watchTravelDisruptions
// ---------------------------------------------------------------------------

describe('watchTravelDisruptions', () => {
  beforeEach(() => jest.clearAllMocks());

  it('does nothing when no upcoming trips', async () => {
    const db = makeDb({}, { 'users/u3/trips': [] });
    await watchTravelDisruptions('u3', 'chat3', db);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('does nothing when no unsurfaced disruptions in action_log', async () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0]!;
    const db = makeDb(
      {},
      {
        'users/u3/trips': [
          { _id: 'trip1', destination: 'Tokyo', departure_date: tomorrow },
        ],
        'users/u3/action_log': [],
      }
    );

    await watchTravelDisruptions('u3', 'chat3', db);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('calls proposeAction for each unsurfaced disruption', async () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0]!;
    const db = makeDb(
      {},
      {
        'users/u3/trips': [
          { _id: 'trip1', destination: 'Tokyo', departure_date: tomorrow },
        ],
        'users/u3/action_log': [
          {
            _id: 'act-dis-1',
            domain: 'travel',
            action_type: 'disruption_detected',
            surfaced: false,
            ts_created: Timestamp.now(),
          },
        ],
      }
    );

    await watchTravelDisruptions('u3', 'chat3', db);

    expect(mockExecute).toHaveBeenCalledTimes(1);
    const call = mockExecute.mock.calls[0]!;
    expect(call[0]).toBe('travel');
    expect(call[1]).toBe('disruption_detected');
    expect(call[4].domain).toBe('travel');
    expect(call[4].actionType).toBe('disruption_detected');
  });

  it('skips already-surfaced entries', async () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0]!;
    const db = makeDb(
      {},
      {
        'users/u3/trips': [
          { _id: 'trip1', destination: 'NYC', departure_date: tomorrow },
        ],
        'users/u3/action_log': [
          {
            _id: 'act-already',
            domain: 'travel',
            action_type: 'disruption_detected',
            surfaced: true,
            ts_created: Timestamp.now(),
          },
        ],
      }
    );

    await watchTravelDisruptions('u3', 'chat3', db);
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('uses urgency=high (supervised autonomy) — action type passed correctly', async () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0]!;
    const db = makeDb(
      {},
      {
        'users/u3/trips': [
          { _id: 'trip2', destination: 'Paris', departure_date: tomorrow },
        ],
        'users/u3/action_log': [
          {
            _id: 'act-dis-2',
            domain: 'travel',
            action_type: 'disruption_detected',
            surfaced: false,
            ts_created: Timestamp.now(),
          },
        ],
      }
    );

    await watchTravelDisruptions('u3', 'chat3', db);

    expect(mockExecute).toHaveBeenCalled();
    // The actual autonomy level/urgency resolution is left to resolvePolicy;
    // we just verify the call site passes the right domain + action_type.
    expect(mockExecute.mock.calls[0]![0]).toBe('travel');
    expect(mockExecute.mock.calls[0]![1]).toBe('disruption_detected');
  });
});
