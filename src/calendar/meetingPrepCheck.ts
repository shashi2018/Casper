import { Firestore, Timestamp } from '@google-cloud/firestore';
import { executeIfAllowed } from '../autonomy/executeIfAllowed';
import { getLogger } from '../bot/utils/logger';

export interface MeetingPrepCheckContext {
  userId: string;
  telegramChatId: string;
  db: Firestore;
}

// Only alert for meetings starting within this window
const WINDOW_MINUTES = 30;
// Don't re-alert for the same event within this window
const DEDUP_COLLECTION = 'meeting_prep_alerts';

interface CalendarEventDoc {
  summary?: string;
  description?: string;
  start: Timestamp | Date;
  end: Timestamp | Date;
  event_id?: string;
}

function toDate(val: Timestamp | Date): Date {
  return val instanceof Date ? val : (val as Timestamp).toDate();
}

/**
 * Scan upcoming calendar events for meetings that start within 30 min and
 * have no description or agenda. Surfaces one alert per un-prepped meeting
 * via the autonomy framework.
 *
 * Runs every 15 min via Cloud Scheduler. The dedup layer ensures each event
 * is only alerted once per occurrence.
 */
export async function runMeetingPrepCheck(ctx: MeetingPrepCheckContext): Promise<number> {
  const logger = getLogger();
  const { userId, telegramChatId, db } = ctx;

  logger.info('Meeting prep check started', { user_id: userId.slice(0, 8) });

  const now = new Date();
  const windowEnd = new Date(now.getTime() + WINDOW_MINUTES * 60 * 1000);

  let docs: FirebaseFirestore.QueryDocumentSnapshot[] = [];
  try {
    const snap = await db
      .collection(`users/${userId}/calendar_events`)
      .where('start', '>=', now)
      .where('start', '<=', windowEnd)
      .limit(5)
      .get();
    docs = snap.docs;
  } catch (err) {
    logger.error('Meeting prep check: failed to query calendar_events', err as Error);
    return 0;
  }

  if (docs.length === 0) {
    logger.debug('Meeting prep check: no upcoming meetings', { user_id: userId.slice(0, 8) });
    return 0;
  }

  let firedCount = 0;
  for (const doc of docs) {
    const event = doc.data() as CalendarEventDoc;
    const eventId: string = event.event_id ?? doc.id;

    // Only alert for events that have no agenda/notes
    const hasDescription = typeof event.description === 'string' && event.description.trim().length > 0;
    if (hasDescription) continue;

    // Dedup: skip if already alerted for this event
    const dedupRef = db.doc(`users/${userId}/${DEDUP_COLLECTION}/${eventId}`);
    const dedupDoc = await dedupRef.get();
    if (dedupDoc.exists) continue;

    const startDate = toDate(event.start);
    const minutesUntil = Math.round((startDate.getTime() - now.getTime()) / 60_000);
    const title = event.summary || 'Untitled meeting';
    const description = `Meeting "${title}" starts in ${minutesUntil} min and has no agenda or notes`;

    await executeIfAllowed(
      'calendar',
      'meeting_no_prep',
      userId,
      telegramChatId,
      {
        domain: 'calendar',
        actionType: 'meeting_no_prep',
        description,
        payload: {
          event_id: eventId,
          title,
          starts_at: startDate.toISOString(),
          minutes_until: minutesUntil,
        },
      },
      async () => {
        await dedupRef.set({ alerted_at: Timestamp.now(), title });
        return { event_id: eventId };
      },
      db
    );
    firedCount++;
  }

  logger.info('Meeting prep check complete', { user_id: userId.slice(0, 8), fired: firedCount });
  return firedCount;
}

const CALENDAR_RATE_LIMIT_MINUTES = 30;

/**
 * Rate-limited variant of runMeetingPrepCheck. Checks
 * users/${userId}/alert_rate_limits/calendar before running; skips if last
 * alert was < 30 minutes ago. Writes the rate limit timestamp after firing.
 */
export async function checkMeetingPrep(
  userId: string,
  telegramChatId: string,
  db: Firestore
): Promise<void> {
  const logger = getLogger();

  const rateLimitRef = db.doc(`users/${userId}/alert_rate_limits/calendar`);
  const rateLimitDoc = await rateLimitRef.get();
  if (rateLimitDoc.exists) {
    const lastMs = (rateLimitDoc.data()!['last_alert_at'] as Timestamp).toMillis();
    const elapsed = Date.now() - lastMs;
    if (elapsed < CALENDAR_RATE_LIMIT_MINUTES * 60 * 1000) {
      logger.info('checkMeetingPrep: rate-limited, skipping', {
        user_id: userId.slice(0, 8),
      });
      return;
    }
  }

  const firedCount = await runMeetingPrepCheck({ userId, telegramChatId, db });

  if (firedCount > 0) {
    await rateLimitRef.set({ last_alert_at: Timestamp.now() });
  }
}
