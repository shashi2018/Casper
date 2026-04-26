/**
 * Voice shell smoke tests — "shell doesn't crash", not full E2E.
 *
 * Mocks: firebase-admin (token verification), createSttStream, createTtsStream,
 * orchestrate. No real GCP speech endpoints or audio hardware required.
 */

import http from 'http';
import { EventEmitter, Readable } from 'stream';
import { WebSocket } from 'ws';

// ── Mocks (must be hoisted before any import of the module under test) ─────────

const mockVerifyIdToken = jest.fn().mockResolvedValue({ uid: 'test-uid-123' });
const mockApp = { auth: () => ({ verifyIdToken: mockVerifyIdToken }) };

jest.mock('firebase-admin', () => ({
  apps: [mockApp],
  initializeApp: jest.fn(() => mockApp),
}));

// Controllable SttStream: emits 'transcript' and 'error' on demand.
class MockSttStream extends EventEmitter {
  written: Buffer[] = [];
  destroyed = false;
  write(chunk: Buffer) { this.written.push(chunk); return true; }
  destroy() { this.destroyed = true; }
}

let currentStt: MockSttStream;
const mockCreateSttStream = jest.fn(() => {
  currentStt = new MockSttStream();
  return currentStt;
});

jest.mock('../../../src/bot/voice/stt-service', () => ({
  createSttStream: (...args: unknown[]) => mockCreateSttStream(...args),
}));

// TTS: a readable that ends immediately (we only care it doesn't throw).
const mockCreateTtsStream = jest.fn(() => {
  const r = new Readable({ read() { this.push(null); } });
  return r;
});

jest.mock('../../../src/bot/voice/tts-service', () => ({
  createTtsStream: (...args: unknown[]) => mockCreateTtsStream(...args),
}));

const mockOrchestrate = jest.fn().mockResolvedValue({ text: 'Hello from Casper!' });
const mockOrchestrateStream = jest.fn().mockImplementation(async function* () {
  yield 'Hello from Casper!';
});
jest.mock('../../../src/orchestrator/orchestrate', () => ({
  orchestrate: (...args: unknown[]) => mockOrchestrate(...args),
  orchestrateStream: (...args: unknown[]) => mockOrchestrateStream(...args),
}));

// ── Helpers ───────────────────────────────────────────────────────────────────

import { attachVoiceWebSocket } from '../../../src/bot/voice/websocket';

function buildServer(): { server: http.Server; port: number; url: string } {
  const server = http.createServer();
  attachVoiceWebSocket(server);
  return new Promise<{ server: http.Server; port: number; url: string }>(
    (resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const port = (server.address() as { port: number }).port;
        resolve({ server, port, url: `ws://127.0.0.1:${port}` });
      });
    }
  ) as unknown as { server: http.Server; port: number; url: string };
}

function connect(
  url: string,
  path = '/voice',
  token = 'valid-test-token'
): Promise<{ ws: WebSocket; messages: object[] }> {
  return new Promise((resolve, reject) => {
    const fullUrl = `${url}${path}?auth_token=${token}`;
    const ws = new WebSocket(fullUrl);
    const messages: object[] = [];

    ws.on('message', (data) => {
      try { messages.push(JSON.parse(data.toString())); } catch { /* binary */ }
    });
    ws.on('open', () => resolve({ ws, messages }));
    ws.on('error', reject);
  });
}

function nextMessage(messages: object[]): Promise<object> {
  return new Promise((resolve) => {
    const poll = setInterval(() => {
      if (messages.length > 0) {
        clearInterval(poll);
        resolve(messages.shift()!);
      }
    }, 5);
  });
}

// ── Test suite ────────────────────────────────────────────────────────────────

let server: http.Server;
let baseUrl: string;

beforeAll(async () => {
  const result = await (async () => {
    return new Promise<{ server: http.Server; port: number }>((resolve) => {
      const s = http.createServer();
      attachVoiceWebSocket(s);
      s.listen(0, '127.0.0.1', () => {
        resolve({ server: s, port: (s.address() as { port: number }).port });
      });
    });
  })();
  server = result.server;
  baseUrl = `ws://127.0.0.1:${result.port}`;
});

afterAll((done) => {
  if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
  server.close(done);
});

beforeEach(() => {
  mockCreateSttStream.mockClear();
  mockOrchestrate.mockClear();
  mockOrchestrateStream.mockClear();
  mockCreateTtsStream.mockClear();
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Voice WebSocket shell', () => {
  it('rejects upgrade on wrong path — socket destroyed, no crash', (done) => {
    const ws = new WebSocket(`${baseUrl}/not-voice?auth_token=valid-test-token`);
    const finish = jest.fn(() => { if (finish.mock.calls.length === 1) done(); });
    ws.on('error', finish);
    ws.on('close', finish);
  });

  it('rejects upgrade with no auth_token — 401', (done) => {
    const ws = new WebSocket(`${baseUrl}/voice`);
    const finish = jest.fn((code?: number) => {
      if (finish.mock.calls.length === 1) {
        if (code !== undefined) expect(code).not.toBe(1000);
        done();
      }
    });
    ws.on('error', finish);
    ws.on('close', finish);
  });

  it('accepts upgrade with valid token — connection established', async () => {
    const { ws } = await connect(baseUrl);
    expect(ws.readyState).toBe(WebSocket.OPEN);
    ws.close();
  });

  it('sends { status: listening } on first binary frame', async () => {
    const { ws, messages } = await connect(baseUrl);
    ws.send(Buffer.from([0x00, 0x01, 0x02]));
    const msg = await nextMessage(messages);
    expect(msg).toEqual({ type: 'status', status: 'listening' });
    expect(mockCreateSttStream).toHaveBeenCalledTimes(1);
    ws.close();
  });

  it('forwards interim transcript to client', async () => {
    const { ws, messages } = await connect(baseUrl);
    ws.send(Buffer.from([0x00])); // triggers SttStream creation
    await nextMessage(messages); // consume 'listening'

    currentStt.emit('transcript', { isFinal: false, text: 'hel' });
    const msg = await nextMessage(messages);
    expect(msg).toMatchObject({ type: 'transcript', text: 'hel', isFinal: false });
    ws.close();
  });

  it('on final transcript: calls orchestrateStream and sends speaking status', async () => {
    const { ws, messages } = await connect(baseUrl);
    ws.send(Buffer.from([0x00]));
    await nextMessage(messages); // 'listening'

    currentStt.emit('transcript', { isFinal: true, text: 'what is my balance?' });

    // thinking status comes first
    const thinking = await nextMessage(messages);
    expect(thinking).toMatchObject({ type: 'status', status: 'thinking' });

    // streaming path sends speaking when first TTS sentence is ready
    const speaking = await nextMessage(messages);
    expect(speaking).toMatchObject({ type: 'status', status: 'speaking' });

    expect(mockOrchestrateStream).toHaveBeenCalledWith(
      expect.objectContaining({ inputText: 'what is my balance?', channel: 'voice' }),
      undefined
    );
    ws.close();
  });

  it('on STT error: sends error message and idle status', async () => {
    const { ws, messages } = await connect(baseUrl);
    ws.send(Buffer.from([0x00]));
    await nextMessage(messages); // 'listening'

    currentStt.emit('error', new Error('STT network failure'));

    const errorMsg = await nextMessage(messages);
    expect(errorMsg).toMatchObject({ type: 'error' });

    const idle = await nextMessage(messages);
    expect(idle).toMatchObject({ type: 'status', status: 'idle' });
    ws.close();
  });

  it('clean disconnect — no unhandled rejection', (done) => {
    connect(baseUrl).then(({ ws, messages }) => {
      ws.send(Buffer.from([0x00]));
      // Wait briefly for STT creation, then disconnect mid-session
      setTimeout(() => {
        ws.close();
        // Give Node a tick to process close handler — if it throws, test fails
        setTimeout(done, 50);
      }, 30);
    });
  });

  it('two simultaneous connections get isolated sessions', async () => {
    const conn1 = await connect(baseUrl);
    const conn2 = await connect(baseUrl);

    // Send binary only on conn1
    conn1.ws.send(Buffer.from([0x01]));
    const msg1 = await nextMessage(conn1.messages);
    expect(msg1).toMatchObject({ type: 'status', status: 'listening' });

    // conn2 should receive nothing — its session is untouched
    await new Promise((r) => setTimeout(r, 60));
    expect(conn2.messages.length).toBe(0);

    conn1.ws.close();
    conn2.ws.close();
  });
});
