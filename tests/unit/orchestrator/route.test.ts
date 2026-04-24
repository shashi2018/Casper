import http from 'http';
import express from 'express';
import { createOrchestratorRouter } from '../../../src/orchestrator/route';

// ---- Mock orchestrate so route tests don't hit real LLM ----
jest.mock('../../../src/orchestrator/orchestrate', () => ({
  orchestrate: jest.fn().mockResolvedValue({ text: 'Hello from Casper!' }),
}));

// Bypass auth middleware for unit tests
const noopAuth: RequestHandler = (_req, _res, next) => next();

function buildApp(timeoutMs = 5000) {
  const app = express();
  app.use(express.json());
  app.use('/orchestrator', createOrchestratorRouter(undefined, noopAuth, timeoutMs));
  return app;
}

// Spin up server on a random port for each test suite
let server: http.Server;
let baseUrl: string;

beforeAll(done => {
  server = http.createServer(buildApp()).listen(0, () => {
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
    done();
  });
});

afterAll(done => {
  // closeAllConnections (Node 18.2+) drops keep-alive connections so close() resolves
  if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
  server.close(done);
});

async function post(body: unknown): Promise<{ status: number; json: unknown }> {
  const res = await fetch(`${baseUrl}/orchestrator`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json() };
}

describe('POST /orchestrator', () => {
  it('returns 200 with text response for a valid request', async () => {
    const { status, json } = await post({
      userId: 'user-123',
      inputText: 'What is my net worth?',
      channel: 'telegram',
    });
    expect(status).toBe(200);
    expect((json as { text: string }).text).toBe('Hello from Casper!');
  });

  it('returns 400 when userId is missing', async () => {
    const { status } = await post({ inputText: 'hello', channel: 'telegram' });
    expect(status).toBe(400);
  });

  it('returns 400 when inputText is empty string', async () => {
    const { status } = await post({ userId: 'u1', inputText: '', channel: 'telegram' });
    expect(status).toBe(400);
  });

  it('returns 400 when channel is invalid', async () => {
    const { status } = await post({ userId: 'u1', inputText: 'hi', channel: 'fax' });
    expect(status).toBe(400);
  });

  it('accepts optional sessionId', async () => {
    const { status } = await post({
      userId: 'u1',
      inputText: 'hi',
      channel: 'voice',
      sessionId: 'sess-abc',
    });
    expect(status).toBe(200);
  });

  it('returns 500 when orchestrate throws', async () => {
    const { orchestrate } = jest.requireMock('../../../src/orchestrator/orchestrate');
    orchestrate.mockRejectedValueOnce(new Error('LLM unavailable'));
    const { status } = await post({ userId: 'u1', inputText: 'hi', channel: 'telegram' });
    expect(status).toBe(500);
  });

  it('returns 504 when orchestrate signals timeout', async () => {
    const { orchestrate } = jest.requireMock('../../../src/orchestrator/orchestrate');
    orchestrate.mockRejectedValueOnce(new Error('TIMEOUT'));
    const { status } = await post({ userId: 'u1', inputText: 'hi', channel: 'telegram' });
    expect(status).toBe(504);
  });
});
