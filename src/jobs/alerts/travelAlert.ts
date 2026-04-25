import { Firestore, Timestamp } from '@google-cloud/firestore';
import { executeIfAllowed } from '../../autonomy/executeIfAllowed';
import { getLogger } from '../../bot/utils/logger';

export interface TravelAlertContext {
  userId: string;
  telegramChatId: string;
  db: Firestore;
}

const DISRUPTION_KEYWORDS = [
  'flight cancel',
  'flight delay',
  'flight reschedule',
  'flight diversion',
  'hotel cancel',
  'reservation cancel',
  'booking cancel',
  'travel advisory',
  'gate change',
  'departure delayed',
  'arrival delayed',
  'train cancel',
  'train delay',
];

const DEDUP_COLLECTION = 'alerted_gmail_messages';
const LOOKBACK_HOURS = 25; // slightly over 24h to avoid missing messages at boundary

/**
 * Scan recently-synced Gmail messages for travel disruption keywords and
 * surface any new findings via the autonomy framework.
 */
export async function runTravelAlert(ctx: TravelAlertContext): Promise<void> {
  const logger = getLogger();
  const { userId, telegramChatId, db } = ctx;

  logger.info('Travel alert scan started', { user_id: userId.slice(0, 8) });

  const cutoff = new Date(Date.now() - LOOKBACK_HOURS * 60 * 60 * 1000);
  const cutoffIso = cutoff.toISOString();

  // Gmail sync stores messages in sync_metadata with userId + internalDate fields
  let docs: FirebaseFirestore.QueryDocumentSnapshot[] = [];
  try {
    const snap = await db
      .collection('sync_metadata')
      .where('userId', '==', userId)
      .where('internalDate', '>=', cutoffIso)
      .limit(50)
      .get();
    docs = snap.docs;
  } catch (err) {
    logger.error('Travel alert: failed to query sync_metadata', err as Error);
    return;
  }

  logger.info('Travel alert: scanned recent emails', {
    count: docs.length,
    user_id: userId.slice(0, 8),
  });

  for (const doc of docs) {
    const data = doc.data();
    const messageId: string = data['id'] ?? doc.id;
    const subject: string = (data['headers'] as { subject?: string })?.subject ?? '';
    const snippet: string = data['snippet'] ?? '';
    const searchText = `${subject} ${snippet}`.toLowerCase();

    const matchedKeyword = DISRUPTION_KEYWORDS.find((kw) => searchText.includes(kw));
    if (!matchedKeyword) continue;

    // Check dedup: skip if already alerted for this message
    const dedupRef = db
      .collection(`users/${userId}/${DEDUP_COLLECTION}`)
      .doc(messageId);
    const dedupDoc = await dedupRef.get();
    if (dedupDoc.exists) continue;

    const description = `Travel disruption detected: "${subject || snippet.slice(0, 80)}"`;

    await executeIfAllowed(
      'travel',
      'push_disruption_alert',
      userId,
      telegramChatId,
      {
        domain: 'travel',
        actionType: 'push_disruption_alert',
        description,
        payload: {
          message_id: messageId,
          subject,
          snippet: snippet.slice(0, 200),
          matched_keyword: matchedKeyword,
        },
      },
      async () => {
        await dedupRef.set({ alerted_at: Timestamp.now(), subject });
        return { message_id: messageId };
      },
      db
    );
  }

  logger.info('Travel alert scan complete', { user_id: userId.slice(0, 8) });
}
