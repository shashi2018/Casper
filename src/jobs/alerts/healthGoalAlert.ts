import { Firestore, Timestamp } from '@google-cloud/firestore';
import { executeIfAllowed } from '../../autonomy/executeIfAllowed';
import { getLogger } from '../../bot/utils/logger';
import { SmartGoal, GoalStatus } from '../../health/goals/types';

export interface HealthGoalAlertContext {
  userId: string;
  telegramChatId: string;
  db: Firestore;
}

// Nudge window: goals with a deadline within this many days that are off-track
const DEADLINE_WINDOW_DAYS = 7;
// Rate-limit: don't re-nudge the same goal more often than this
const NUDGE_COOLDOWN_HOURS = 20;

/**
 * Check active health goals for behind-schedule progress and send end-of-day
 * nudges via the autonomy framework for any that are off track and approaching
 * their deadline.
 */
export async function runHealthGoalAlert(ctx: HealthGoalAlertContext): Promise<void> {
  const logger = getLogger();
  const { userId, telegramChatId, db } = ctx;

  logger.info('Health goal alert scan started', { user_id: userId.slice(0, 8) });

  let goals: SmartGoal[] = [];
  try {
    const snap = await db
      .collection(`users/${userId}/health_goals`)
      .where('status', '==', GoalStatus.ACTIVE)
      .limit(20)
      .get();
    goals = snap.docs.map((d) => d.data() as SmartGoal);
  } catch (err) {
    logger.error('Health goal alert: failed to query health_goals', err as Error);
    return;
  }

  if (goals.length === 0) {
    logger.info('Health goal alert: no active goals', { user_id: userId.slice(0, 8) });
    return;
  }

  const now = Date.now();
  const windowMs = DEADLINE_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const cooldownMs = NUDGE_COOLDOWN_HOURS * 60 * 60 * 1000;

  for (const goal of goals) {
    if (goal.progress.onTrack) continue;

    const targetDate = goal.targetDate instanceof Date
      ? goal.targetDate
      : new Date((goal.targetDate as unknown as Timestamp).toMillis());

    const daysRemaining = Math.ceil((targetDate.getTime() - now) / (24 * 60 * 60 * 1000));

    // Only nudge if deadline is approaching (1–7 days) and goal is behind
    if (daysRemaining < 1 || daysRemaining > DEADLINE_WINDOW_DAYS) continue;

    // Rate-limit: check when we last nudged for this goal
    const nudgeRef = db.doc(`users/${userId}/health_goal_nudges/${goal.id}`);
    const nudgeDoc = await nudgeRef.get();
    if (nudgeDoc.exists) {
      const lastNudge = (nudgeDoc.data()!['nudged_at'] as Timestamp).toMillis();
      if (now - lastNudge < cooldownMs) continue;
    }

    const progressPct = Math.round(goal.progress.percentage);
    const description =
      `Health goal "${goal.title}" is ${progressPct}% complete with ${daysRemaining} day(s) remaining — currently off track`;

    await executeIfAllowed(
      'health',
      'nudge_goal',
      userId,
      telegramChatId,
      {
        domain: 'health',
        actionType: 'nudge_goal',
        description,
        payload: {
          goal_id: goal.id,
          title: goal.title,
          progress_pct: progressPct,
          days_remaining: daysRemaining,
          required_rate: goal.progress.requiredRate,
        },
      },
      async () => {
        await nudgeRef.set({ nudged_at: Timestamp.now(), goal_id: goal.id });
        return { goal_id: goal.id };
      },
      db
    );
  }

  logger.info('Health goal alert scan complete', { user_id: userId.slice(0, 8) });
}
