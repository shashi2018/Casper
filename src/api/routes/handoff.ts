import { Router, Request, Response } from 'express';
import { Firestore } from '@google-cloud/firestore';
import { loadSession, buildTurnsContext } from '../../orchestrator/sessions/service';
import { authMiddleware } from '../../users/middleware/auth';
import { JwtPayload } from '../../users/types';

type AuthedRequest = Request & { user?: JwtPayload };

export function createHandoffRouter(db: Firestore): Router {
  const router = Router();

  router.get('/', authMiddleware, async (req: AuthedRequest, res: Response): Promise<void> => {
    const userId = req.user?.sub;
    if (!userId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const session = await loadSession(userId, db);
    if (!session) {
      res.json({ sessionId: null, lastSurface: null, lastTurnTs: null, recentContext: null });
      return;
    }

    const lastTurn = session.turns[session.turns.length - 1];
    res.json({
      sessionId: session.sessionId,
      lastSurface: session.lastSurface,
      lastTurnTs: session.lastTurnTs,
      recentContext: lastTurn
        ? `${lastTurn.userMessage.slice(0, 200)}\n---\n${lastTurn.assistantResponse.slice(0, 400)}`
        : null,
      turnsContext: buildTurnsContext(session),
    });
  });

  return router;
}
