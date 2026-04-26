import { Firestore, Timestamp } from '@google-cloud/firestore';
import { NewsArticleInfo } from './types';

// Firestore layout:
//   news_articles — global collection, written by news ingestion pipeline
//   Fields: headline (string), source (string), url (string),
//           summary? (string), published_at (Timestamp|Date)

function toIso(val: Timestamp | Date | undefined): string {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString();
  if (typeof (val as Timestamp).toDate === 'function') {
    return (val as Timestamp).toDate().toISOString();
  }
  return '';
}

export async function getNewsArticles(
  db: Firestore,
  hours = 12
): Promise<NewsArticleInfo[]> {
  const since = new Date(Date.now() - hours * 60 * 60 * 1000);

  const snap = await db
    .collection('news_articles')
    .where('published_at', '>=', since)
    .orderBy('published_at', 'desc')
    .limit(20)
    .get();

  if (snap.empty) return [];

  return snap.docs.map(doc => {
    const d = doc.data();
    return {
      id: doc.id,
      headline: String(d['headline'] ?? ''),
      source: String(d['source'] ?? ''),
      url: String(d['url'] ?? ''),
      summary: d['summary'] != null ? String(d['summary']) : null,
      publishedAt: toIso(d['published_at'] as Timestamp | Date | undefined),
    };
  });
}
