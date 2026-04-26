import crypto from 'crypto';
import { Firestore, Timestamp } from '@google-cloud/firestore';
import { Session, SessionTurn } from './types';
import { logAction } from '../../autonomy/logAction';
import { getLogger } from '../../bot/utils/logger';

const MAX_TURNS = 10;
const CONFLICT_WINDOW_MS = 5000;
const SESSION_DOC = (userId: string) => `users/${userId}/sessions/current`;

export async function loadSession(userId: string, db: Firestore): Promise<Session | null> {
  const snap = await db.doc(SESSION_DOC(userId)).get();
  if (!snap.exists) return null;
  const data = snap.data();
  if (!data || typeof data['sessionId'] !== 'string' || !Array.isArray(data['turns'])) return null;
  return data as Session;
}

export async function saveSessionTurn(
  userId: string,
  turn: Omit<SessionTurn, 'ts'>,
  db: Firestore
): Promise<void> {
  const logger = getLogger();
  const ref = db.doc(SESSION_DOC(userId));

  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const existing = snap.exists ? (snap.data() as Session) : null;

    const now = Timestamp.now();
    const sessionId = existing?.sessionId ?? `sess-${crypto.randomBytes(6).toString('hex')}`;

    // Detect conflict: another surface wrote a turn within the conflict window
    let conflictDetected = false;
    if (
      existing &&
      existing.lastSurface !== turn.surface &&
      now.toMillis() - existing.lastTurnTs.toMillis() < CONFLICT_WINDOW_MS
    ) {
      conflictDetected = true;
    }

    const newTurn: SessionTurn = { ...turn, ts: now };
    const prevTurns: SessionTurn[] = existing?.turns ?? [];
    const updatedTurns = [...prevTurns, newTurn].slice(-MAX_TURNS);

    tx.set(ref, {
      sessionId,
      turns: updatedTurns,
      lastSurface: turn.surface,
      lastTurnTs: now,
    });

    if (conflictDetected) {
      void logAction(
        {
          user_id: userId,
          domain: 'orchestrator',
          action_type: 'session_conflict',
          description: `Concurrent turns from ${existing!.lastSurface} and ${turn.surface} within ${CONFLICT_WINDOW_MS}ms — last-write-wins`,
          status: 'observed',
          autonomy_level: 'observe',
          urgency: 'brief',
          payload: {
            session_id: sessionId,
            prev_surface: existing!.lastSurface,
            new_surface: turn.surface,
            gap_ms: now.toMillis() - existing!.lastTurnTs.toMillis(),
          },
        },
        db
      ).catch((err: Error) =>
        logger.warn('Session conflict log failed', { error: err.message })
      );
    }
  });
}

/**
 * Format the last N turns as a compact context block for the LLM system suffix.
 * This is appended after the memory slice so recent conversation is visible
 * regardless of which device the current turn comes from.
 */
export function buildTurnsContext(session: Session | null): string {
  if (!session || session.turns.length === 0) return '';

  const lines = session.turns.map(t => {
    const when = new Date(t.ts.toMillis());
    const hoursAgo = Math.floor((Date.now() - when.getTime()) / 3600000);
    const timeLabel = hoursAgo < 1 ? 'just now' : `${hoursAgo}h ago`;
    return `[${t.surface}, ${timeLabel}] User: ${t.userMessage.slice(0, 200)}\nCasper: ${t.assistantResponse.slice(0, 300)}`;
  });

  const n = session.turns.length;
  return `## Recent conversation (last ${n} ${n === 1 ? 'turn' : 'turns'} across all surfaces)\n${lines.join('\n\n')}`;
}
