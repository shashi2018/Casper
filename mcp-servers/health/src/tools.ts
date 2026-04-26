import { Firestore, Timestamp } from '@google-cloud/firestore';
import { HealthGoalInfo, CalendarEventInfo } from './types';

// Firestore layout:
//   users/${userId}/health_goals — SmartGoal documents (status, title, category, targetDate, progress)
//   users/${userId}/calendar_events — synced Google Calendar events (summary, start, end, attendees, location)

function toIso(val: Timestamp | Date | undefined): string {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString();
  if (typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return '';
}

export async function getHealthGoals(userId: string, db: Firestore): Promise<HealthGoalInfo[]> {
  const snap = await db
    .collection(`users/${userId}/health_goals`)
    .where('status', '==', 'active')
    .limit(20)
    .get();

  if (snap.empty) return [];

  return snap.docs.map(doc => {
    const d = doc.data();
    const progress = (d['progress'] as Record<string, unknown>) ?? {};
    const targetDateRaw = d['targetDate'] as Timestamp | Date | undefined;
    return {
      id: String(d['id'] ?? doc.id),
      title: String(d['title'] ?? ''),
      category: String(d['category'] ?? ''),
      targetDate: targetDateRaw ? toIso(targetDateRaw).slice(0, 10) : null,
      progressPercent: Number(progress['percentage'] ?? 0),
      onTrack: Boolean(progress['onTrack'] ?? false),
    };
  });
}

export async function getUpcomingEvents(
  userId: string,
  db: Firestore,
  hoursAhead = 24
): Promise<CalendarEventInfo[]> {
  const now = new Date();
  const windowEnd = new Date(now.getTime() + hoursAhead * 60 * 60 * 1000);

  const snap = await db
    .collection(`users/${userId}/calendar_events`)
    .where('start', '>=', now)
    .where('start', '<=', windowEnd)
    .orderBy('start', 'asc')
    .limit(10)
    .get();

  if (snap.empty) return [];

  return snap.docs.map(doc => {
    const d = doc.data();
    const attendees = Array.isArray(d['attendees'])
      ? (d['attendees'] as unknown[]).map(String)
      : [];
    return {
      id: doc.id,
      summary: String(d['summary'] ?? ''),
      start: toIso(d['start'] as Timestamp | Date | undefined),
      end: toIso(d['end'] as Timestamp | Date | undefined),
      attendees,
      location: d['location'] != null ? String(d['location']) : null,
    };
  });
}
