import http from 'http';
import express from 'express';
import { createShortcutRouter, resetRateLimitForTesting } from '../../../src/api/routes/shortcut';

jest.mock('../../../src/orchestrator/orchestrate', () => ({
  orchestrate: jest.fn().mockResolvedValue({ text: 'Hello from Casper!' }),
}));

jest.mock('../../../src/utils/secrets/load-secret', () => ({
  loadSecret: jest.fn().mockResolvedValue('test-shortcut-secret'),
}));

const VALID_SECRET = 'test-shortcut-secret';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/shortcut', createShortcutRouter(undefined));
  return app;
}

let server: http.Server;
let baseUrl: string;

beforeAll((done) => {
  process.env.CASPER_USER_ID = 'shashi-test';
  server = http.createServer(buildApp()).listen(0, () => {
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
    done();
  });
});

beforeEach(() => {
  resetRateLimitForTesting?.();
});

afterAll((done) => {
  if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
  server.close(done);
});

async function post(
  body: unknown,
  secret?: string
): Promise<{ status: number; headers: Headers; json: unknown }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (secret !== undefined) headers['X-Casper-Secret'] = secret;

  const res = await fetch(`${baseUrl}/shortcut`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers, json: await res.json() };
}

describe('POST /shortcut — auth', () => {
  it('returns 401 when X-Casper-Secret header is missing', async () => {
    const { status } = await post({ input: 'hello' });
    expect(status).toBe(401);
  });

  it('returns 401 when the secret is wrong', async () => {
    const { status } = await post({ input: 'hello' }, 'wrong-secret');
    expect(status).toBe(401);
  });

  it('returns 200 with the correct secret', async () => {
    const { status } = await post({ input: 'hello' }, VALID_SECRET);
    expect(status).toBe(200);
  });
});

describe('POST /shortcut — validation', () => {
  it('returns 400 when input is missing', async () => {
    const { status } = await post({}, VALID_SECRET);
    expect(status).toBe(400);
  });

  it('returns 400 when input is an empty string', async () => {
    const { status } = await post({ input: '' }, VALID_SECRET);
    expect(status).toBe(400);
  });
});

describe('POST /shortcut — successful response shape', () => {
  it('returns speak and show; actions absent when empty', async () => {
    const { status, json } = await post({ input: 'How are my finances?' }, VALID_SECRET);
    expect(status).toBe(200);
    const out = json as { speak: string; show: string; actions?: unknown[] };
    expect(typeof out.speak).toBe('string');
    expect(typeof out.show).toBe('string');
    expect(out.actions).toBeUndefined();
  });

  it('passes channel: ios to orchestrate', async () => {
    const { orchestrate } = jest.requireMock('../../../src/orchestrator/orchestrate');
    orchestrate.mockClear();
    await post({ input: 'balance?' }, VALID_SECRET);
    expect(orchestrate).toHaveBeenCalledWith(
      expect.objectContaining({ channel: 'ios' }),
      undefined
    );
  });

  it('forwards optional context as sessionId', async () => {
    const { orchestrate } = jest.requireMock('../../../src/orchestrator/orchestrate');
    orchestrate.mockClear();
    await post({ input: 'weather?', context: 'sess-123' }, VALID_SECRET);
    expect(orchestrate).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: 'sess-123' }),
      undefined
    );
  });
});

describe('POST /shortcut — markdown stripping', () => {
  const cases: Array<{ raw: string; expectedSpeak: string }> = [
    { raw: '**bold text**', expectedSpeak: 'bold text' },
    { raw: '*italic*', expectedSpeak: 'italic' },
    { raw: '_underline_', expectedSpeak: 'underline' },
    { raw: '## Header', expectedSpeak: 'Header' },
    { raw: '[link text](https://example.com)', expectedSpeak: 'link text' },
    { raw: '`inline code`', expectedSpeak: 'inline code' },
    { raw: '```\ncode block\n```', expectedSpeak: 'code block' },
  ];

  for (const { raw, expectedSpeak } of cases) {
    it(`strips markdown: ${raw.slice(0, 30)}`, async () => {
      const { orchestrate } = jest.requireMock('../../../src/orchestrator/orchestrate');
      orchestrate.mockResolvedValueOnce({ text: raw });
      const { json } = await post({ input: 'test' }, VALID_SECRET);
      const out = json as { speak: string };
      expect(out.speak).toBe(expectedSpeak);
    });
  }
});

describe('POST /shortcut — rate limiting', () => {
  it('allows exactly 60 requests then returns 429 on the 61st', async () => {
    // beforeEach already reset the bucket — we start from zero.
    const doPost = () =>
      fetch(`${baseUrl}/shortcut`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Casper-Secret': VALID_SECRET,
        },
        body: JSON.stringify({ input: 'hi' }),
      });

    for (let i = 1; i <= 60; i++) {
      const r = await doPost();
      expect(r.status).toBe(200);
    }

    const r61 = await doPost();
    expect(r61.status).toBe(429);
    expect(r61.headers.get('Retry-After')).not.toBeNull();
  });
});

describe('POST /shortcut — orchestrator errors', () => {

  it('returns 504 on TIMEOUT', async () => {
    const { orchestrate } = jest.requireMock('../../../src/orchestrator/orchestrate');
    orchestrate.mockRejectedValueOnce(new Error('TIMEOUT'));
    const { status } = await post({ input: 'hi' }, VALID_SECRET);
    expect(status).toBe(504);
  });

  it('returns 500 on generic error', async () => {
    const { orchestrate } = jest.requireMock('../../../src/orchestrator/orchestrate');
    orchestrate.mockRejectedValueOnce(new Error('LLM down'));
    const { status } = await post({ input: 'hi' }, VALID_SECRET);
    expect(status).toBe(500);
  });
});
