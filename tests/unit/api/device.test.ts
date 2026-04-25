import http from 'http';
import express from 'express';
import * as jwt from 'jsonwebtoken';

// ---------------------------------------------------------------------------
// Mocks — registered before importing the module under test
// ---------------------------------------------------------------------------

jest.mock('../../../src/utils/secrets/load-secret', () => ({
  loadSecret: jest.fn(),
}));

// ---------------------------------------------------------------------------
// Deferred import (after mocks are registered)
// ---------------------------------------------------------------------------

import { createDeviceRouter } from '../../../src/api/routes/device';
import { Firestore } from '@google-cloud/firestore';
import { loadSecret } from '../../../src/utils/secrets/load-secret';

// ---------------------------------------------------------------------------
// Firestore mock
// ---------------------------------------------------------------------------

const mockDelete = jest.fn().mockResolvedValue(undefined);
const mockSet = jest.fn().mockResolvedValue(undefined);

const mockPairingDoc = jest.fn();
const mockDeviceDoc = jest.fn().mockReturnValue({ set: mockSet });

const mockPairingCollection = jest.fn().mockReturnValue({ doc: mockPairingDoc });
const mockDeviceCollection = jest.fn().mockReturnValue({ doc: mockDeviceDoc });

const mockFirestore = {
  collection: jest.fn((name: string) => {
    if (name === 'pairing_codes') return { doc: mockPairingDoc };
    if (name === 'pi_devices') return { doc: mockDeviceDoc };
    return { doc: jest.fn() };
  }),
} as unknown as Firestore;

// ---------------------------------------------------------------------------
// Secrets mock values
// ---------------------------------------------------------------------------

const VALID_SHORTCUT_SECRET = 'test-shortcut-secret';
const DEVICE_JWT_SECRET = 'test-device-jwt-secret-minimum-32-chars!!';

// ---------------------------------------------------------------------------
// App setup
// ---------------------------------------------------------------------------

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/device', createDeviceRouter(mockFirestore));
  return app;
}

let server: http.Server;
let baseUrl: string;

beforeAll((done) => {
  process.env.NODE_ENV = 'test';
  server = http.createServer(buildApp()).listen(0, () => {
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
    done();
  });
});

afterAll((done) => {
  type ServerWithClose = http.Server & { closeAllConnections?: () => void };
  const s = server as ServerWithClose;
  if (typeof s.closeAllConnections === 'function') s.closeAllConnections();
  server.close(done);
});

beforeEach(() => {
  jest.clearAllMocks();

  (loadSecret as jest.Mock).mockImplementation((name: string) => {
    if (name === 'CASPER_SHORTCUT_SECRET') return Promise.resolve(VALID_SHORTCUT_SECRET);
    if (name === 'CASPER_DEVICE_JWT_SECRET') return Promise.resolve(DEVICE_JWT_SECRET);
    return Promise.reject(new Error(`Unknown secret: ${name}`));
  });

  mockDelete.mockResolvedValue(undefined);
  mockSet.mockResolvedValue(undefined);
  mockDeviceDoc.mockReturnValue({ set: mockSet });
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function postGenerateCode(
  body: unknown,
  secret?: string
): Promise<{ status: number; json: unknown }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (secret !== undefined) headers['X-Casper-Secret'] = secret;
  const res = await fetch(`${baseUrl}/device/generate-code`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json() };
}

async function postPair(body: unknown): Promise<{ status: number; json: unknown }> {
  const res = await fetch(`${baseUrl}/device/pair`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json() };
}

// ---------------------------------------------------------------------------
// POST /device/generate-code
// ---------------------------------------------------------------------------

describe('POST /device/generate-code — auth', () => {
  it('returns 401 when X-Casper-Secret header is missing', async () => {
    const { status } = await postGenerateCode({ userId: 'user-1' });
    expect(status).toBe(401);
  });

  it('returns 401 when the secret is wrong', async () => {
    const { status } = await postGenerateCode({ userId: 'user-1' }, 'wrong-secret');
    expect(status).toBe(401);
  });
});

describe('POST /device/generate-code — success', () => {
  beforeEach(() => {
    mockPairingDoc.mockReturnValue({ set: mockSet });
  });

  it('returns code and expiresAt with valid secret', async () => {
    const { status, json } = await postGenerateCode({ userId: 'user-1' }, VALID_SHORTCUT_SECRET);
    expect(status).toBe(200);
    const out = json as { code: string; expiresAt: string };
    expect(typeof out.code).toBe('string');
    expect(out.code).toHaveLength(6);
    expect(/^[0-9a-f]{6}$/.test(out.code)).toBe(true);
    expect(typeof out.expiresAt).toBe('string');
    expect(new Date(out.expiresAt).getTime()).toBeGreaterThan(Date.now());
  });

  it('writes pairing_codes doc to Firestore', async () => {
    await postGenerateCode({ userId: 'user-1' }, VALID_SHORTCUT_SECRET);
    expect(mockSet).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'user-1' })
    );
  });
});

// ---------------------------------------------------------------------------
// POST /device/pair
// ---------------------------------------------------------------------------

describe('POST /device/pair — valid code', () => {
  const DEVICE_ID = 'pi-device-001';
  const CODE = 'abc123';
  const USER_ID = 'user-1';

  beforeEach(() => {
    const futureDate = new Date(Date.now() + 5 * 60 * 1000);
    mockPairingDoc.mockReturnValue({
      get: jest.fn().mockResolvedValue({
        exists: true,
        data: () => ({ userId: USER_ID, expiresAt: futureDate }),
      }),
      delete: mockDelete,
    });
    mockDeviceDoc.mockReturnValue({ set: mockSet });
  });

  it('returns token and endpoint', async () => {
    const { status, json } = await postPair({ deviceId: DEVICE_ID, code: CODE });
    expect(status).toBe(200);
    const out = json as { token: string; endpoint: string };
    expect(typeof out.token).toBe('string');
    expect(typeof out.endpoint).toBe('string');
  });

  it('token is a valid HS256 JWT with correct payload', async () => {
    const { json } = await postPair({ deviceId: DEVICE_ID, code: CODE });
    const { token } = json as { token: string };
    const payload = jwt.verify(token, DEVICE_JWT_SECRET, { algorithms: ['HS256'] }) as {
      sub: string;
      userId: string;
    };
    expect(payload.sub).toBe(DEVICE_ID);
    expect(payload.userId).toBe(USER_ID);
  });

  it('deletes the pairing_codes doc and writes pi_devices', async () => {
    await postPair({ deviceId: DEVICE_ID, code: CODE });
    expect(mockDelete).toHaveBeenCalled();
    expect(mockSet).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER_ID })
    );
  });
});

describe('POST /device/pair — expired code', () => {
  beforeEach(() => {
    const pastDate = new Date(Date.now() - 1000);
    mockPairingDoc.mockReturnValue({
      get: jest.fn().mockResolvedValue({
        exists: true,
        data: () => ({ userId: 'user-1', expiresAt: pastDate }),
      }),
      delete: mockDelete,
    });
  });

  it('returns 400', async () => {
    const { status } = await postPair({ deviceId: 'pi-001', code: 'abc123' });
    expect(status).toBe(400);
  });
});

describe('POST /device/pair — unknown code', () => {
  beforeEach(() => {
    mockPairingDoc.mockReturnValue({
      get: jest.fn().mockResolvedValue({ exists: false }),
      delete: mockDelete,
    });
  });

  it('returns 400', async () => {
    const { status } = await postPair({ deviceId: 'pi-001', code: 'zzzzzz' });
    expect(status).toBe(400);
  });
});
