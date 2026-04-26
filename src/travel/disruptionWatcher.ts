import { Firestore, Timestamp } from '@google-cloud/firestore';
import { executeIfAllowed } from '../autonomy/executeIfAllowed';
import { getLogger } from '../bot/utils/logger';

const TRIP_LOOKAHEAD_DAYS = 7;

interface TripDoc {
  trip_id?: string;
  destination?: string;
  departure_date?: string;
}

interface ActionLogDoc {
  domain: string;
  action_type: string;
  surfaced?: boolean;
  ts_created: Timestamp;
}

/**
 * Watch for travel disruptions on upcoming trips by checking the action_log
 * for unsurfaced domain:'travel' / action_type:'disruption_detected' entries.
 * Urgency is always 'high', so rate limiting is bypassed per spec.
 */
export async function watchTravelDisruptions(
  userId: string,
  telegramChatId: string,
  db: Firestore
): Promise<void> {
  const logger = getLogger();

  logger.info('watchTravelDisruptions started', { user_id: userId.slice(0, 8) });

  const now = new Date();
  const windowEnd = new Date(now.getTime() + TRIP_LOOKAHEAD_DAYS * 24 * 60 * 60 * 1000);
  const windowEndStr = windowEnd.toISOString().split('T')[0]!;
  const nowStr = now.toISOString().split('T')[0]!;

  let trips: TripDoc[] = [];
  try {
    const snap = await db
      .collection(`users/${userId}/trips`)
      .where('departure_date', '>=', nowStr)
      .where('departure_date', '<=', windowEndStr)
      .limit(10)
      .get();
    trips = snap.docs.map((d) => ({ trip_id: d.id, ...d.data() } as TripDoc));
  } catch (err) {
    logger.error('watchTravelDisruptions: failed to query trips', err as Error);
    return;
  }

  if (trips.length === 0) {
    logger.info('watchTravelDisruptions: no upcoming trips', { user_id: userId.slice(0, 8) });
    return;
  }

  let unsurfacedEntries: (ActionLogDoc & { action_id: string })[] = [];
  try {
    const snap = await db
      .collection(`users/${userId}/action_log`)
      .where('domain', '==', 'travel')
      .where('action_type', '==', 'disruption_detected')
      .limit(20)
      .get();
    unsurfacedEntries = snap.docs
      .map((d) => ({ action_id: d.id, ...d.data() } as ActionLogDoc & { action_id: string }))
      .filter((e) => !e.surfaced);
  } catch (err) {
    logger.error('watchTravelDisruptions: failed to query action_log', err as Error);
    return;
  }

  if (unsurfacedEntries.length === 0) {
    logger.info('watchTravelDisruptions: no unsurfaced disruptions', {
      user_id: userId.slice(0, 8),
    });
    return;
  }

  for (const trip of trips) {
    for (const entry of unsurfacedEntries) {
      const destination = trip.destination ?? 'upcoming trip';
      const description =
        `Travel disruption detected for ${destination} (departure ${trip.departure_date ?? 'soon'})`;

      await executeIfAllowed(
        'travel',
        'disruption_detected',
        userId,
        telegramChatId,
        {
          domain: 'travel',
          actionType: 'disruption_detected',
          description,
          payload: {
            trip_id: trip.trip_id,
            destination,
            departure_date: trip.departure_date,
            source_action_id: entry.action_id,
          },
        },
        async () => {
          await db
            .collection(`users/${userId}/action_log`)
            .doc(entry.action_id)
            .update({ surfaced: true, surfaced_at: Timestamp.now() });
          return { surfaced: true, action_id: entry.action_id };
        },
        db
      );
    }
  }

  logger.info('watchTravelDisruptions complete', { user_id: userId.slice(0, 8) });
}
