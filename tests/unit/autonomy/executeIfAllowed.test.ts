import { executeIfAllowed } from '../../../src/autonomy/executeIfAllowed';
import { Firestore, Timestamp } from '@google-cloud/firestore';

// Minimal Firestore mock
function makeDb(policyData: Record<string, unknown> | null = null) {
  const docs: Record<string, Record<string, unknown>> = {};

  return {
    doc: (path: string) => ({
      get: async () => ({ exists: policyData !== null, data: () => policyData }),
    }),
    collection: (path: string) => ({
      doc: (id: string) => ({
        set: async (data: Record<string, unknown>) => { docs[`${path}/${id}`] = data; },
        update: async (data: Record<string, unknown>) => {
          docs[`${path}/${id}`] = { ...docs[`${path}/${id}`], ...data };
        },
      }),
    }),
    _docs: docs,
  } as unknown as Firestore & { _docs: Record<string, Record<string, unknown>> };
}

jest.mock('../../../src/autonomy/proposeAction', () => ({
  proposeAction: jest.fn().mockResolvedValue(undefined),
}));

const PROPOSAL = {
  domain: 'financial',
  actionType: 'flag_anomaly',
  description: 'Netflix charged $22.99 instead of $15.49',
};

describe('executeIfAllowed', () => {
  beforeEach(() => jest.clearAllMocks());

  it('observe: logs with status=observed, does not call executor', async () => {
    const db = makeDb({ level: 'observe', default_urgency: 'brief', updated_at: Timestamp.now() });
    const executor = jest.fn().mockResolvedValue({ ok: true });

    const result = await executeIfAllowed(
      'financial', 'flag_anomaly', 'user-observe', '12345', PROPOSAL, executor, db
    );

    expect(result.status).toBe('observed');
    expect(executor).not.toHaveBeenCalled();
  });

  it('supervised: logs with status=proposed, does not call executor', async () => {
    const db = makeDb({ level: 'supervised', default_urgency: 'push', updated_at: Timestamp.now() });
    const executor = jest.fn();

    const result = await executeIfAllowed(
      'financial', 'flag_anomaly', 'user-supervised', '12345', PROPOSAL, executor, db
    );

    expect(result.status).toBe('proposed');
    expect(executor).not.toHaveBeenCalled();
  });

  it('auto: calls executor, logs status=executed', async () => {
    const db = makeDb({ level: 'auto', default_urgency: 'brief', updated_at: Timestamp.now() });
    const executor = jest.fn().mockResolvedValue({ sent: true });

    const result = await executeIfAllowed(
      'financial', 'flag_anomaly', 'user-auto', '12345', PROPOSAL, executor, db
    );

    expect(result.status).toBe('executed');
    expect(executor).toHaveBeenCalledTimes(1);
    if (result.status === 'executed') expect(result.outcome).toEqual({ sent: true });
  });

  it('auto + executor throws: logs status=failed', async () => {
    const db = makeDb({ level: 'auto', default_urgency: 'brief', updated_at: Timestamp.now() });
    const executor = jest.fn().mockRejectedValue(new Error('timeout'));

    const result = await executeIfAllowed(
      'financial', 'flag_anomaly', 'user-auto-fail', '12345', PROPOSAL, executor, db
    );

    expect(result.status).toBe('failed');
    if (result.status === 'failed') expect(result.error).toMatch('timeout');
  });

  it('defaults to supervised when no policy doc exists', async () => {
    const db = makeDb(null);
    const executor = jest.fn();

    const result = await executeIfAllowed(
      'financial', 'flag_anomaly', 'user-no-policy', '12345', PROPOSAL, executor, db
    );

    expect(result.status).toBe('proposed');
    expect(executor).not.toHaveBeenCalled();
  });
});
