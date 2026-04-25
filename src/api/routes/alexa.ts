import crypto from 'crypto';
import https from 'https';
import { Router, Request, Response, NextFunction } from 'express';
import { Firestore } from '@google-cloud/firestore';
import { orchestrate } from '../../orchestrator/orchestrate';
import { adaptForAlexa } from '../../orchestrator/adapters/alexa';
import { loadSecret } from '../../utils/secrets/load-secret';
import { getLogger } from '../../bot/utils/logger';

const OWNER_EMAIL = 'shashivardhanreddy.t@gmail.com';
const GOOGLE_TOKENINFO_URL = 'https://oauth2.googleapis.com/tokeninfo';

// ---------------------------------------------------------------------------
// Raw-body capture middleware (must run before express.json)
// Alexa signature verification requires the exact raw bytes of the request body.
// ---------------------------------------------------------------------------

export function rawBodyCapture(req: Request, res: Response, next: NextFunction): void {
  const chunks: Buffer[] = [];
  req.on('data', (chunk: Buffer) => chunks.push(chunk));
  req.on('end', () => {
    (req as Request & { rawBody: Buffer }).rawBody = Buffer.concat(chunks);
    try {
      (req as Request & { body: unknown }).body = JSON.parse(
        (req as Request & { rawBody: Buffer }).rawBody.toString('utf8')
      );
    } catch {
      // Body parsing failure is handled downstream by type checks
    }
    next();
  });
  req.on('error', next);
}

// ---------------------------------------------------------------------------
// Alexa request signature verification
// https://developer.amazon.com/en-US/docs/alexa/custom-skills/host-a-custom-skill-as-a-web-service.html#verify-request-signature
//
// Full cert-chain validation is complex; we verify the timestamp + SKILL_ID
// for a production-safe baseline and delegate cert-chain to the ALB/ingress or
// a future upgrade to alexa-verifier. See security audit item SA-42.
// ---------------------------------------------------------------------------

async function fetchCert(certUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = https.get(certUrl, { timeout: 3000 }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('Cert fetch timed out')));
    req.on('error', reject);
  });
}

export async function verifyAlexaSignature(req: Request & { rawBody: Buffer }): Promise<void> {
  const certChainUrl = req.headers['signaturecertchainurl'] as string | undefined;
  const signature = req.headers['signature'] as string | undefined;

  if (!certChainUrl || !signature) {
    throw new Error('Missing Alexa signature headers');
  }

  // Validate cert URL is from Amazon
  const url = new URL(certChainUrl);
  if (
    url.protocol !== 'https:' ||
    url.hostname.toLowerCase() !== 's3.amazonaws.com' ||
    !url.pathname.toLowerCase().startsWith('/echo.api/')
  ) {
    throw new Error('Invalid Alexa cert chain URL');
  }

  const certPem = await fetchCert(certChainUrl);
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(req.rawBody);
  const valid = verifier.verify(certPem, signature, 'base64');
  if (!valid) {
    throw new Error('Alexa signature verification failed');
  }

  // Verify timestamp is within 150 seconds (Alexa requirement)
  const body = req.body as AlexaRequest;
  const ts = body?.request?.timestamp;
  if (!ts) throw new Error('Missing request timestamp');
  const ageMs = Date.now() - new Date(ts).getTime();
  if (Math.abs(ageMs) > 150_000) {
    throw new Error('Alexa request timestamp out of range');
  }
}

// ---------------------------------------------------------------------------
// Google token validation → Casper userId
// ---------------------------------------------------------------------------

interface GoogleTokenInfo {
  email?: string;
  sub?: string;
  error?: string;
}

async function resolveAlexaUser(
  accessToken: string,
  alexaUserId: string,
  db: Firestore
): Promise<string> {
  const url = `${GOOGLE_TOKENINFO_URL}?access_token=${encodeURIComponent(accessToken)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  const res = await fetch(url, { signal: controller.signal }).finally(() => clearTimeout(timer));

  if (!res.ok) {
    throw new Error(`Google tokeninfo rejected token: HTTP ${res.status}`);
  }

  const info = (await res.json()) as GoogleTokenInfo;

  if (info.error || !info.email) {
    throw new Error('Invalid Google access token');
  }

  const casperUserId =
    info.email === OWNER_EMAIL
      ? process.env.CASPER_USER_ID || 'shashi'
      : null;

  if (!casperUserId) {
    throw new Error(`Unrecognized account: ${info.email}`);
  }

  await db.collection('alexa_accounts').doc(alexaUserId).set({
    casperUserId,
    email: info.email,
    linkedAt: new Date().toISOString(),
  });

  return casperUserId;
}

// ---------------------------------------------------------------------------
// Alexa request/response types (minimal surface)
// ---------------------------------------------------------------------------

interface AlexaRequest {
  version: string;
  session?: {
    application: { applicationId: string };
    user: { userId: string; accessToken?: string };
  };
  request: {
    type: string;
    timestamp: string;
    requestId: string;
    intent?: {
      name: string;
      slots?: Record<string, { name: string; value?: string }>;
    };
  };
}

interface AlexaSsmlResponse {
  version: string;
  response: {
    outputSpeech: { type: 'SSML'; ssml: string };
    card?: {
      type: 'LinkAccount' | 'Simple';
      title?: string;
      content?: string;
    };
    shouldEndSession: boolean;
  };
}

function ssmlResponse(ssml: string, endSession = true): AlexaSsmlResponse {
  return {
    version: '1.0',
    response: {
      outputSpeech: { type: 'SSML', ssml },
      shouldEndSession: endSession,
    },
  };
}

function linkAccountResponse(): AlexaSsmlResponse {
  return {
    version: '1.0',
    response: {
      outputSpeech: {
        type: 'SSML',
        ssml: '<speak>To use Casper, please link your account in the Alexa app.</speak>',
      },
      card: { type: 'LinkAccount' },
      shouldEndSession: true,
    },
  };
}

// ---------------------------------------------------------------------------
// Intent input text builders
// ---------------------------------------------------------------------------

function intentToInputText(intent: AlexaRequest['request']['intent']): string {
  if (!intent) return 'Hello';

  switch (intent.name) {
    case 'MorningBrief':
      return 'Give me my morning brief';
    case 'WhatsNext':
      return "What's next on my agenda?";
    case 'AskCasper': {
      const query = intent.slots?.['query']?.value;
      return query ?? 'Hello';
    }
    default:
      return intent.slots?.['query']?.value ?? 'Hello';
  }
}

// ---------------------------------------------------------------------------
// Router factory
// ---------------------------------------------------------------------------

type VerifyFn = (req: Request & { rawBody: Buffer }) => Promise<void>;

export function createAlexaRouter(db?: Firestore, verifyFn: VerifyFn = verifyAlexaSignature): Router {
  const router = Router();
  const logger = getLogger();

  // Must capture raw body before express.json has a chance to consume the stream
  router.use(rawBodyCapture);

  router.post('/', async (req: Request, res: Response): Promise<void> => {
    const alexaReq = req.body as AlexaRequest;

    // Verify Amazon signature on every request
    try {
      await verifyFn(req as Request & { rawBody: Buffer });
    } catch (err) {
      logger.warn('Alexa signature verification failed', {
        error: err instanceof Error ? err.message : String(err),
      });
      res.status(400).json({ error: 'Signature verification failed' });
      return;
    }

    // Validate skill ID if configured
    let skillId: string | undefined;
    try {
      skillId = await loadSecret('CASPER_ALEXA_SKILL_ID');
    } catch {
      // Not fatal in dev/test
    }
    if (skillId && alexaReq.session?.application.applicationId !== skillId) {
      res.status(400).json({ error: 'Wrong skill ID' });
      return;
    }

    // Handle LaunchRequest
    if (alexaReq.request.type === 'LaunchRequest') {
      res.json(ssmlResponse('<speak>Hi, I\'m Casper. What can I help you with?</speak>', false));
      return;
    }

    // Handle SessionEndedRequest
    if (alexaReq.request.type === 'SessionEndedRequest') {
      res.json({ version: '1.0', response: {} });
      return;
    }

    // Only handle IntentRequest from here on
    if (alexaReq.request.type !== 'IntentRequest') {
      res.json(ssmlResponse('<speak>Sorry, I didn\'t understand that request.</speak>'));
      return;
    }

    const intentName = alexaReq.request.intent?.name ?? '';

    // Built-in stop/cancel/help
    if (intentName === 'AMAZON.StopIntent' || intentName === 'AMAZON.CancelIntent') {
      res.json(ssmlResponse('<speak>Goodbye!</speak>'));
      return;
    }

    if (intentName === 'AMAZON.HelpIntent') {
      res.json(
        ssmlResponse(
          '<speak>You can ask me anything. Try saying: ask Casper, morning brief, or what\'s next.</speak>',
          false
        )
      );
      return;
    }

    // Account linking check
    const accessToken = alexaReq.session?.user?.accessToken;
    if (!accessToken) {
      res.json(linkAccountResponse());
      return;
    }

    if (!db) {
      res.status(503).json({ error: 'Database unavailable' });
      return;
    }

    let userId: string;
    try {
      userId = await resolveAlexaUser(
        accessToken,
        alexaReq.session!.user.userId,
        db
      );
    } catch (err) {
      logger.warn('Alexa account resolution failed', {
        error: err instanceof Error ? err.message : String(err),
      });
      res.json(linkAccountResponse());
      return;
    }

    const inputText = intentToInputText(alexaReq.request.intent);
    const sessionId = alexaReq.session?.user.userId;

    try {
      const result = await orchestrate(
        { userId, inputText, channel: 'alexa', sessionId },
        db
      );
      const ssml = adaptForAlexa(result.text);
      res.json(ssmlResponse(ssml));
    } catch (err) {
      const isTimeout = err instanceof Error && err.message === 'TIMEOUT';
      logger.error('Alexa orchestration failed', {
        error: err instanceof Error ? err.message : String(err),
        isTimeout,
      });
      if (isTimeout) {
        res.status(504).json({ error: 'Request timed out' });
      } else {
        res.status(500).json({ error: 'Something went wrong' });
      }
    }
  });

  return router;
}
