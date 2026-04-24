import crypto from 'crypto';
import { Router, Request, Response, RequestHandler } from 'express';
import { z } from 'zod';
import { Firestore } from '@google-cloud/firestore';
import { orchestrate } from './orchestrate';
import { OrchestratorRequest } from './types';
import { authMiddleware } from '../users/middleware/auth';
import { getLogger } from '../bot/utils/logger';
import { JwtPayload } from '../users/types';

type AuthedRequest = Request & { user?: JwtPayload };

const RequestSchema = z.object({
  userId: z.string().min(1),
  inputText: z.string().min(1).max(4000),
  channel: z.enum(['telegram', 'voice', 'ios', 'alexa']),
  sessionId: z.string().optional(),
});

const DEFAULT_TIMEOUT_MS = 30_000;

function hashUserId(userId: string): string {
  return crypto.createHash('sha256').update(userId).digest('hex').slice(0, 12);
}

function makeRequestId(): string {
  return `orch-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

export function createOrchestratorRouter(
  db?: Firestore,
  authFn: RequestHandler = authMiddleware,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Router {
  const router = Router();
  const logger = getLogger();

  router.post('/', authFn, async (req: AuthedRequest, res: Response): Promise<void> => {
    const requestId = makeRequestId();
    const startMs = Date.now();

    const parsed = RequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid request', details: parsed.error.issues });
      return;
    }

    const { userId, inputText, channel, sessionId } = parsed.data as OrchestratorRequest;
    const userIdHash = hashUserId(userId);

    logger.info('Orchestrator request received', {
      requestId,
      userIdHash,
      channel,
      inputLength: inputText.length,
      sessionId,
    });

    try {
      const response = await orchestrate(
        { userId, inputText, channel, sessionId } as OrchestratorRequest,
        db,
        timeoutMs
      );
      logger.info('Orchestrator route responded', { requestId, userIdHash, latencyMs: Date.now() - startMs });
      res.json(response);
    } catch (err) {
      const isTimeout = err instanceof Error && err.message === 'TIMEOUT';
      logger.error('Orchestrator request failed', {
        requestId,
        userIdHash,
        isTimeout,
        error: err instanceof Error ? err.message : String(err),
        latencyMs: Date.now() - startMs,
      });

      if (isTimeout) {
        res.status(504).json({ error: 'Request timed out. Please try again.' });
      } else {
        res.status(500).json({ error: 'Something went wrong. Please try again.' });
      }
    }
  });

  return router;
}

export default createOrchestratorRouter;
