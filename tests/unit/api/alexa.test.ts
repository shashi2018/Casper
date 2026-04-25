import http from 'http';
import express, { Request } from 'express';

// ---------------------------------------------------------------------------
// Mocks — set up BEFORE importing the module under test
// ---------------------------------------------------------------------------

jest.mock('../../../src/orchestrator/orchestrate', () => ({
  orchestrate: jest.fn().mockResolvedValue({ text: 'Hello from Casper!' }),
}));

jest.mock('../../../src/utils/secrets/load-secret', () => ({
  loadSecret: jest.fn().mockRejectedValue(new Error('not configured in test')),
}));

// ---------------------------------------------------------------------------
// Deferred import (after mocks are registered)
// ---------------------------------------------------------------------------

import { createAlexaRouter } from '../../../src/api/routes/alexa';
import { Firestore } from '@google-cloud/firestore';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// Keep a reference to Node's native fetch so test-to-server requests work
// even after we intercept global.fetch for tokeninfo calls.
const nativeFetch = global.fetch;

const VALID_SKILL_ID = 'amzn1.ask.skill.test-skill-id';
const ALEXA_USER_ID = 'amzn1.ask.account.test-user';
const VALID_TOKEN = 'valid-google-token';

interface RequestOverrides {
  intentName?: string;
  requestType?: string;
  accessToken?: string;
  slots?: Record<string, { name: string; value?: string }>;
  timestamp?: string;
  noAccessToken?: boolean;
}

function makeRequest(overrides: RequestOverrides = {}) {
  const {
    intentName = 'AskCasper',
    requestType = 'IntentRequest',
    accessToken = VALID_TOKEN,
    slots = { query: { name: 'query', value: 'what time is it' } },
    timestamp = new Date().toISOString(),
    noAccessToken = false,
  } = overrides;

  const user: { userId: string; accessToken?: string } = { userId: ALEXA_USER_ID };
  if (!noAccessToken) user.accessToken = accessToken;

  return {
    version: '1.0',
    session: {
      application: { applicationId: VALID_SKILL_ID },
      user,
    },
    request: {
      type: requestType,
      requestId: 'test-req-id',
      timestamp,
      intent:
        requestType === 'IntentRequest' ? { name: intentName, slots } : undefined,
    },
  };
}

// Mock Firestore
const mockSet = jest.fn().mockResolvedValue(undefined);
const mockDoc = jest.fn().mockReturnValue({ set: mockSet });
const mockCollection = jest.fn().mockReturnValue({ doc: mockDoc });
const mockFirestore = { collection: mockCollection } as unknown as Firestore;

// Signature verifier injected into the router so tests control pass/fail
// without needing to reach Amazon's cert endpoint.
const mockVerify = jest.fn().mockResolvedValue(undefined);

// Google tokeninfo mock — only intercepts calls to the tokeninfo URL.
// All other fetch calls (test → server) use the real fetch.
const tokeninfoMock = jest.fn();

function buildApp() {
  const app = express();
  app.use('/alexa', createAlexaRouter(mockFirestore, mockVerify));
  return app;
}

let server: http.Server;
let baseUrl: string;

beforeAll((done) => {
  process.env.CASPER_USER_ID = 'shashi-test';
  process.env.NODE_ENV = 'test';

  // Intercept fetch: route tokeninfo calls to the mock, everything else to native.
  global.fetch = ((url: string | URL | Request, init?: RequestInit) => {
    const urlStr = typeof url === 'string' ? url : url instanceof URL ? url.toString() : (url as Request).url;
    if (urlStr.includes('oauth2.googleapis.com/tokeninfo')) {
      return tokeninfoMock(urlStr, init);
    }
    return nativeFetch(url, init);
  }) as typeof fetch;

  server = http.createServer(buildApp()).listen(0, () => {
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
    done();
  });
});

afterAll((done) => {
  global.fetch = nativeFetch;
  type ServerWithClose = http.Server & { closeAllConnections?: () => void };
  const s = server as ServerWithClose;
  if (typeof s.closeAllConnections === 'function') s.closeAllConnections();
  server.close(done);
});

beforeEach(() => {
  jest.clearAllMocks();
  mockVerify.mockResolvedValue(undefined);
  mockCollection.mockReturnValue({ doc: mockDoc });
  mockDoc.mockReturnValue({ set: mockSet });
  mockSet.mockResolvedValue(undefined);

  // Default: Google tokeninfo returns valid owner identity
  tokeninfoMock.mockResolvedValue({
    ok: true,
    json: async () => ({
      email: 'shashivardhanreddy.t@gmail.com',
      sub: 'google-sub-123',
    }),
  });

  const { orchestrate } = jest.requireMock('../../../src/orchestrator/orchestrate');
  (orchestrate as jest.Mock).mockResolvedValue({ text: 'Hello from Casper!' });
});

async function post(body: unknown, headers: Record<string, string> = {}) {
  const res = await nativeFetch(`${baseUrl}/alexa`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      signaturecertchainurl:
        'https://s3.amazonaws.com/echo.api/echo-api-cert.pem',
      signature: 'base64sighere',
      ...headers,
    },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

// ---------------------------------------------------------------------------
// Account linking
// ---------------------------------------------------------------------------

describe('Alexa — account linking', () => {
  it('returns LinkAccount card when no accessToken', async () => {
    const body = makeRequest({ noAccessToken: true });
    const { status, json } = await post(body);
    expect(status).toBe(200);
    const resp = json as { response: { card: { type: string } } };
    expect(resp.response.card.type).toBe('LinkAccount');
  });

  it('returns LinkAccount when Google token is invalid', async () => {
    tokeninfoMock.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: 'invalid_token' }),
    });
    const { status, json } = await post(makeRequest());
    expect(status).toBe(200);
    const resp = json as { response: { card: { type: string } } };
    expect(resp.response.card.type).toBe('LinkAccount');
  });

  it('stores Firestore mapping on successful account link', async () => {
    await post(makeRequest());
    expect(mockCollection).toHaveBeenCalledWith('alexa_accounts');
    expect(mockSet).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'shashivardhanreddy.t@gmail.com' })
    );
  });
});

// ---------------------------------------------------------------------------
// Intent routing
// ---------------------------------------------------------------------------

describe('Alexa — intent routing', () => {
  it('routes AskCasper intent to orchestrate', async () => {
    const { orchestrate } = jest.requireMock('../../../src/orchestrator/orchestrate');
    await post(
      makeRequest({
        intentName: 'AskCasper',
        slots: { query: { name: 'query', value: 'what time is it' } },
      })
    );
    expect(orchestrate).toHaveBeenCalledWith(
      expect.objectContaining({ inputText: 'what time is it', channel: 'alexa' }),
      mockFirestore
    );
  });

  it('routes MorningBrief intent with correct input text', async () => {
    const { orchestrate } = jest.requireMock('../../../src/orchestrator/orchestrate');
    await post(makeRequest({ intentName: 'MorningBrief', slots: {} }));
    expect(orchestrate).toHaveBeenCalledWith(
      expect.objectContaining({
        inputText: 'Give me my morning brief',
        channel: 'alexa',
      }),
      mockFirestore
    );
  });

  it('routes WhatsNext intent with correct input text', async () => {
    const { orchestrate } = jest.requireMock('../../../src/orchestrator/orchestrate');
    await post(makeRequest({ intentName: 'WhatsNext', slots: {} }));
    expect(orchestrate).toHaveBeenCalledWith(
      expect.objectContaining({
        inputText: "What's next on my agenda?",
        channel: 'alexa',
      }),
      mockFirestore
    );
  });
});

// ---------------------------------------------------------------------------
// SSML adapter
// ---------------------------------------------------------------------------

describe('Alexa — SSML adapter', () => {
  it('wraps orchestrator output in SSML speak tags', async () => {
    const { orchestrate } = jest.requireMock('../../../src/orchestrator/orchestrate');
    (orchestrate as jest.Mock).mockResolvedValueOnce({ text: 'Hello world' });
    const { status, json } = await post(makeRequest());
    expect(status).toBe(200);
    const resp = json as { response: { outputSpeech: { ssml: string } } };
    expect(resp.response.outputSpeech.ssml).toBe('<speak>Hello world</speak>');
  });

  it('strips markdown before wrapping in SSML', async () => {
    const { orchestrate } = jest.requireMock('../../../src/orchestrator/orchestrate');
    (orchestrate as jest.Mock).mockResolvedValueOnce({ text: '**bold** and _italic_' });
    const { json } = await post(makeRequest());
    const resp = json as { response: { outputSpeech: { ssml: string } } };
    expect(resp.response.outputSpeech.ssml).toBe('<speak>bold and italic</speak>');
  });

  it('escapes XML special chars in SSML', async () => {
    const { orchestrate } = jest.requireMock('../../../src/orchestrator/orchestrate');
    (orchestrate as jest.Mock).mockResolvedValueOnce({ text: 'A&B <test> value' });
    const { json } = await post(makeRequest());
    const resp = json as { response: { outputSpeech: { ssml: string } } };
    expect(resp.response.outputSpeech.ssml).toBe(
      '<speak>A&amp;B &lt;test&gt; value</speak>'
    );
  });

  it('truncates SSML to 8000 chars total', async () => {
    const { orchestrate } = jest.requireMock('../../../src/orchestrator/orchestrate');
    const longText = 'a'.repeat(10000);
    (orchestrate as jest.Mock).mockResolvedValueOnce({ text: longText });
    const { json } = await post(makeRequest());
    const resp = json as { response: { outputSpeech: { ssml: string } } };
    expect(resp.response.outputSpeech.ssml.length).toBeLessThanOrEqual(8000);
    expect(resp.response.outputSpeech.ssml.startsWith('<speak>')).toBe(true);
    expect(resp.response.outputSpeech.ssml.endsWith('</speak>')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Signature verification (route-level behaviour when verifyFn throws)
// ---------------------------------------------------------------------------

describe('Alexa — signature verification', () => {
  it('returns 400 when verifyFn throws', async () => {
    mockVerify.mockRejectedValueOnce(new Error('Signature verification failed'));
    const { status } = await post(makeRequest());
    expect(status).toBe(400);
  });

  it('returns 400 when verifyFn rejects on bad cert URL', async () => {
    mockVerify.mockRejectedValueOnce(new Error('Invalid Alexa cert chain URL'));
    const { status } = await post(makeRequest(), {
      signaturecertchainurl: 'https://evil.com/cert.pem',
    });
    expect(status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// Special request types
// ---------------------------------------------------------------------------

describe('Alexa — LaunchRequest / SessionEndedRequest', () => {
  it('responds to LaunchRequest without account check', async () => {
    const body = makeRequest({ requestType: 'LaunchRequest', noAccessToken: true });
    const { status, json } = await post(body);
    expect(status).toBe(200);
    const resp = json as { response: { shouldEndSession: boolean } };
    expect(resp.response.shouldEndSession).toBe(false);
  });

  it('responds to SessionEndedRequest with empty response body', async () => {
    const body = makeRequest({ requestType: 'SessionEndedRequest' });
    const { status, json } = await post(body);
    expect(status).toBe(200);
    expect((json as { response: unknown }).response).toEqual({});
  });
});

// ---------------------------------------------------------------------------
// Orchestrator errors
// ---------------------------------------------------------------------------

describe('Alexa — orchestrator errors', () => {
  it('returns 504 on TIMEOUT', async () => {
    const { orchestrate } = jest.requireMock('../../../src/orchestrator/orchestrate');
    (orchestrate as jest.Mock).mockRejectedValueOnce(new Error('TIMEOUT'));
    const { status } = await post(makeRequest());
    expect(status).toBe(504);
  });

  it('returns 500 on generic error', async () => {
    const { orchestrate } = jest.requireMock('../../../src/orchestrator/orchestrate');
    (orchestrate as jest.Mock).mockRejectedValueOnce(new Error('LLM down'));
    const { status } = await post(makeRequest());
    expect(status).toBe(500);
  });
});
