import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { Firestore } from '@google-cloud/firestore';
import { orchestrate } from '../../orchestrator/orchestrate';
import { adaptForShortcut } from '../../orchestrator/adapters/shortcut';
import { loadSecret } from '../../utils/secrets/load-secret';
import { getLogger } from '../../bot/utils/logger';

const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const RATE_LIMIT_MAX = 60;

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitEntry>();

// Only exported outside production for test/dev use.
export const resetRateLimitForTesting: (() => void) | undefined =
  process.env.NODE_ENV !== 'production' ? () => { rateLimitStore.clear(); } : undefined;

function checkRateLimit(userId: string): { allowed: boolean; retryAfterSecs: number } {
  const now = Date.now();
  const entry = rateLimitStore.get(userId);

  if (!entry || now >= entry.resetAt) {
    rateLimitStore.set(userId, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true, retryAfterSecs: 0 };
  }

  if (entry.count >= RATE_LIMIT_MAX) {
    const retryAfterSecs = Math.ceil((entry.resetAt - now) / 1000);
    return { allowed: false, retryAfterSecs };
  }

  entry.count++;
  return { allowed: true, retryAfterSecs: 0 };
}

const RequestSchema = z.object({
  input: z.string().min(1).max(4000),
  context: z.string().optional(),
});

export function createShortcutRouter(db?: Firestore): Router {
  const router = Router();
  const logger = getLogger();

  router.post('/', async (req: Request, res: Response): Promise<void> => {
    const clientSecret = req.headers['x-casper-secret'];
    if (!clientSecret || typeof clientSecret !== 'string') {
      res.status(401).json({ error: 'Missing X-Casper-Secret header' });
      return;
    }

    let serverSecret: string;
    try {
      serverSecret = await loadSecret('CASPER_SHORTCUT_SECRET');
    } catch (err) {
      logger.error('Failed to load CASPER_SHORTCUT_SECRET', {
        error: err instanceof Error ? err.message : String(err),
      });
      res.status(500).json({ error: 'Server configuration error' });
      return;
    }

    const clientBuf = Buffer.from(clientSecret);
    const serverBuf = Buffer.from(serverSecret);
    // Check length first so timingSafeEqual receives same-size buffers.
    // The secret is a fixed-length hex string, so unequal length always means wrong secret.
    if (clientBuf.length !== serverBuf.length ||
        !crypto.timingSafeEqual(clientBuf, serverBuf)) {
      res.status(401).json({ error: 'Invalid secret' });
      return;
    }

    const userId = process.env.CASPER_USER_ID || 'shashi';

    const { allowed, retryAfterSecs } = checkRateLimit(userId);
    if (!allowed) {
      res.setHeader('Retry-After', String(retryAfterSecs));
      res.status(429).json({ error: 'Rate limit exceeded', retryAfterSecs });
      return;
    }

    const parsed = RequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid request', details: parsed.error.issues });
      return;
    }

    const { input, context } = parsed.data;

    try {
      const result = await orchestrate(
        { userId, inputText: input, channel: 'ios', sessionId: context },
        db
      );
      const output = adaptForShortcut(result.text);
      res.json(output);
    } catch (err) {
      const isTimeout = err instanceof Error && err.message === 'TIMEOUT';
      logger.error('Shortcut request failed', {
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
