import { Firestore, Timestamp } from '@google-cloud/firestore';
import { Policy } from './types';
import { getLogger } from '../bot/utils/logger';

const CACHE_TTL_MS = 60_000;

const DEFAULT_POLICY: Policy = {
  level: 'supervised',
  default_urgency: 'brief',
  updated_at: Timestamp.now(),
};

interface CacheEntry {
  policy: Policy;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

function cacheKey(userId: string, domain: string, actionType: string): string {
  return `${userId}::${domain}::${actionType}`;
}

function safePolicy(raw: unknown): Policy {
  const logger = getLogger();
  try {
    const d = raw as Record<string, unknown>;
    const level = d['level'];
    const urgency = d['default_urgency'];

    // NEVER return auto as default — validate explicitly
    if (level !== 'observe' && level !== 'supervised' && level !== 'auto') {
      logger.warn('Malformed policy level, using default', { level });
      return DEFAULT_POLICY;
    }
    if (urgency !== 'push' && urgency !== 'brief') {
      logger.warn('Malformed policy urgency, using default', { urgency });
      return DEFAULT_POLICY;
    }

    return {
      level,
      default_urgency: urgency,
      updated_at: (d['updated_at'] as Timestamp) ?? Timestamp.now(),
      notes: typeof d['notes'] === 'string' ? d['notes'] : undefined,
    };
  } catch {
    logger.warn('Failed to parse policy doc, using default');
    return DEFAULT_POLICY;
  }
}

export async function resolvePolicy(
  domain: string,
  actionType: string,
  userId: string,
  db: Firestore
): Promise<Policy> {
  const logger = getLogger();
  const key = cacheKey(userId, domain, actionType);
  const now = Date.now();

  const cached = cache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.policy;
  }

  const docPath = `users/${userId}/policies/${domain}_${actionType}`;

  try {
    const snap = await db.doc(docPath).get();

    const policy = snap.exists ? safePolicy(snap.data()) : DEFAULT_POLICY;

    cache.set(key, { policy, expiresAt: now + CACHE_TTL_MS });
    return policy;
  } catch (err) {
    logger.error('resolvePolicy Firestore read failed, using default', {
      domain,
      actionType,
      userId: userId.slice(0, 8),
      error: err instanceof Error ? err.message : String(err),
    });
    return DEFAULT_POLICY;
  }
}
