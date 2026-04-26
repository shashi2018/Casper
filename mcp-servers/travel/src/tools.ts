import { Firestore, Timestamp } from '@google-cloud/firestore';
import { TravelAlertInfo, PendingProposalInfo } from './types';

// Firestore layout:
//   action_log — flat collection, travel disruptions have domain='travel', action_type='push_disruption_alert'
//   action_log — pending supervised proposals have status='proposed', urgency='brief'

function toIso(val: Timestamp | Date | undefined): string {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString();
  if (typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return '';
}

export async function getTravelAlerts(
  userId: string,
  db: Firestore,
  days = 7
): Promise<TravelAlertInfo[]> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  // action_log is a subcollection at users/${userId}/action_log
  const snap = await db
    .collection(`users/${userId}/action_log`)
    .where('domain', '==', 'travel')
    .where('action_type', '==', 'push_disruption_alert')
    .where('ts_created', '>=', since)
    .orderBy('ts_created', 'desc')
    .limit(20)
    .get();

  if (snap.empty) return [];

  return snap.docs.map(doc => {
    const d = doc.data();
    const payload = (d['payload'] as Record<string, unknown>) ?? {};
    return {
      id: String(d['action_id'] ?? doc.id),
      description: String(d['description'] ?? ''),
      subject: String(payload['subject'] ?? ''),
      snippet: String(payload['snippet'] ?? ''),
      matchedKeyword: String(payload['matched_keyword'] ?? ''),
      ts: toIso(d['ts_created'] as Timestamp | Date | undefined),
      status: String(d['status'] ?? ''),
    };
  });
}

export async function getPendingProposals(
  userId: string,
  db: Firestore
): Promise<PendingProposalInfo[]> {
  // action_log is a subcollection at users/${userId}/action_log
  const snap = await db
    .collection(`users/${userId}/action_log`)
    .where('status', '==', 'proposed')
    .where('urgency', '==', 'brief')
    .orderBy('ts_created', 'asc')
    .limit(10)
    .get();

  if (snap.empty) return [];

  return snap.docs.map(doc => {
    const d = doc.data();
    return {
      id: String(d['action_id'] ?? doc.id),
      domain: String(d['domain'] ?? ''),
      description: String(d['description'] ?? ''),
      urgency: String(d['urgency'] ?? ''),
      ts: toIso(d['ts_created'] as Timestamp | Date | undefined),
    };
  });
}
