/**
 * Casper - Google Fit Service
 *
 * Google OAuth 2.0 + Fitness REST API integration.
 * Uses the existing Google OAuth credentials (GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET).
 *
 * Scopes requested:
 *   - fitness.activity.read
 *   - fitness.heart_rate.read
 *   - fitness.sleep.read
 *   - fitness.body.read
 *
 * @module @casper/bot/services/googlefit
 */

import crypto from 'crypto';
import { Firestore } from '@google-cloud/firestore';
import { getLogger } from '../utils/logger';
import { loadSecret } from '../utils/load-secret';

const logger = getLogger();

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_FIT_BASE = 'https://www.googleapis.com/fitness/v1/users/me';

const FITNESS_SCOPES = [
  'https://www.googleapis.com/auth/fitness.activity.read',
  'https://www.googleapis.com/auth/fitness.heart_rate.read',
  'https://www.googleapis.com/auth/fitness.sleep.read',
  'https://www.googleapis.com/auth/fitness.body.read'
];

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface GoogleFitConnection {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  email: string;
  connectedAt: Date;
}

export interface FitDailySummary {
  date: string;
  steps: number;
  calories: number;
  activeMinutes: number;
  distance: number;     // meters
  heartRate: number | null;
  sleepMinutes: number | null;
}

// ---------------------------------------------------------------------------
// Credentials
// ---------------------------------------------------------------------------

async function getCredentials(): Promise<{ clientId: string; clientSecret: string }> {
  const [clientId, clientSecret] = await Promise.all([
    loadSecret('GOOGLE_OAUTH_CLIENT_ID'),
    loadSecret('GOOGLE_OAUTH_CLIENT_SECRET')
  ]);
  return { clientId, clientSecret };
}

// ---------------------------------------------------------------------------
// OAuth
// ---------------------------------------------------------------------------

/**
 * Build the Google OAuth authorization URL with Fitness scopes.
 */
export async function buildAuthorizationUrl(redirectUri: string, state: string): Promise<string> {
  const { clientId } = await getCredentials();
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    scope: FITNESS_SCOPES.join(' '),
    redirect_uri: redirectUri,
    access_type: 'offline',
    prompt: 'consent',  // force refresh_token on every grant
    state
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

/**
 * Exchange authorization code for access + refresh tokens.
 */
export async function exchangeCode(
  code: string,
  redirectUri: string
): Promise<{ accessToken: string; refreshToken: string; expiresIn: number; email: string }> {
  const { clientId, clientSecret } = await getCredentials();

  const resp = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code'
    }).toString()
  });

  const data = await resp.json() as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!resp.ok || !data.access_token) {
    throw new Error(`Google token exchange failed: ${data.error_description || data.error || resp.statusText}`);
  }

  // Get user email from token info
  let email = 'Google User';
  try {
    const tokenInfo = await fetch(
      `https://www.googleapis.com/oauth2/v3/userinfo`,
      { headers: { 'Authorization': `Bearer ${data.access_token}` } }
    );
    const info = await tokenInfo.json() as { email?: string; name?: string };
    email = info.email || info.name || email;
  } catch (_) {}

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    expiresIn: data.expires_in || 3600,
    email
  };
}

/**
 * Refresh an expired Google access token.
 */
export async function refreshAccessToken(
  refreshToken: string
): Promise<{ accessToken: string; expiresIn: number }> {
  const { clientId, clientSecret } = await getCredentials();

  const resp = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token'
    }).toString()
  });

  const data = await resp.json() as {
    access_token?: string;
    expires_in?: number;
    error?: string;
  };

  if (!resp.ok || !data.access_token) {
    throw new Error(`Google token refresh failed: ${data.error || resp.statusText}`);
  }

  return { accessToken: data.access_token, expiresIn: data.expires_in || 3600 };
}

// ---------------------------------------------------------------------------
// Firestore — connection storage
// ---------------------------------------------------------------------------

export async function storeConnection(
  telegramUserId: string,
  accessToken: string,
  refreshToken: string,
  expiresIn: number,
  email: string,
  db: Firestore
): Promise<void> {
  const expiresAt = new Date(Date.now() + expiresIn * 1000);
  await db.collection('googlefit_connections').doc(telegramUserId).set({
    accessToken,
    refreshToken,
    email,
    expiresAt,
    connectedAt: new Date(),
    updatedAt: new Date()
  }, { merge: true });
  logger.info('Google Fit connection stored', { telegramUserId, email });
}

export async function getConnection(
  telegramUserId: string,
  db: Firestore
): Promise<GoogleFitConnection | null> {
  const doc = await db.collection('googlefit_connections').doc(telegramUserId).get();
  if (!doc.exists) return null;
  const d = doc.data()!;
  if (!d.accessToken) return null;

  let connection: GoogleFitConnection = {
    accessToken: d.accessToken as string,
    refreshToken: d.refreshToken as string,
    expiresAt: d.expiresAt?.toDate?.() || new Date(),
    email: (d.email as string) || 'Google User',
    connectedAt: d.connectedAt?.toDate?.() || new Date()
  };

  // Auto-refresh if expires within 5 minutes
  if (connection.expiresAt.getTime() - Date.now() < 5 * 60 * 1000) {
    try {
      const refreshed = await refreshAccessToken(connection.refreshToken);
      const newExpiresAt = new Date(Date.now() + refreshed.expiresIn * 1000);
      await db.collection('googlefit_connections').doc(telegramUserId).update({
        accessToken: refreshed.accessToken,
        expiresAt: newExpiresAt,
        updatedAt: new Date()
      });
      connection = { ...connection, accessToken: refreshed.accessToken, expiresAt: newExpiresAt };
    } catch (err) {
      logger.warn('Google token refresh failed', { error: (err as Error).message });
    }
  }

  return connection;
}

export async function removeConnection(telegramUserId: string, db: Firestore): Promise<void> {
  await db.collection('googlefit_connections').doc(telegramUserId).delete();
}

// ---------------------------------------------------------------------------
// OAuth state sessions
// ---------------------------------------------------------------------------

export async function createOAuthSession(
  sessionId: string,
  telegramUserId: string,
  db: Firestore
): Promise<void> {
  await db.collection('googlefit_oauth_sessions').doc(sessionId).set({
    telegramUserId,
    expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    createdAt: new Date(),
    used: false
  });
}

export async function getOAuthSession(
  sessionId: string,
  db: Firestore
): Promise<{ telegramUserId: string } | null> {
  const doc = await db.collection('googlefit_oauth_sessions').doc(sessionId).get();
  if (!doc.exists) return null;
  const d = doc.data()!;
  if (d.used || d.expiresAt.toDate() < new Date()) return null;
  return { telegramUserId: d.telegramUserId as string };
}

export async function consumeOAuthSession(sessionId: string, db: Firestore): Promise<void> {
  await db.collection('googlefit_oauth_sessions').doc(sessionId).update({ used: true });
}

// ---------------------------------------------------------------------------
// Fitness API
// ---------------------------------------------------------------------------

/**
 * Fetch daily summary for the past N days (aggregated).
 * Returns today's aggregated data.
 */
export async function getDailySummary(
  accessToken: string,
  daysBack: number = 1
): Promise<FitDailySummary> {
  const now = Date.now();
  const startTime = now - daysBack * 24 * 60 * 60 * 1000;

  const body = {
    aggregateBy: [
      { dataTypeName: 'com.google.step_count.delta' },
      { dataTypeName: 'com.google.calories.expended' },
      { dataTypeName: 'com.google.active_minutes' },
      { dataTypeName: 'com.google.distance.delta' },
      { dataTypeName: 'com.google.heart_rate.bpm' }
    ],
    bucketByTime: { durationMillis: daysBack * 24 * 60 * 60 * 1000 },
    startTimeMillis: startTime,
    endTimeMillis: now
  };

  const resp = await fetch(`${GOOGLE_FIT_BASE}/dataset:aggregate`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`Google Fit aggregate failed: ${err}`);
  }

  const data = await resp.json() as {
    bucket?: Array<{
      dataset?: Array<{
        dataSourceId: string;
        point?: Array<{
          value?: Array<{ intVal?: number; fpVal?: number }>;
        }>;
      }>;
    }>;
  };

  const bucket = data.bucket?.[0]?.dataset || [];

  function getInt(sourcePattern: string): number {
    const ds = bucket.find(d => d.dataSourceId.includes(sourcePattern));
    return ds?.point?.reduce((sum, p) => sum + (p.value?.[0]?.intVal || 0), 0) || 0;
  }

  function getFp(sourcePattern: string): number {
    const ds = bucket.find(d => d.dataSourceId.includes(sourcePattern));
    const vals = ds?.point?.map(p => p.value?.[0]?.fpVal || 0) || [];
    return vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : 0;
  }

  function getSum(sourcePattern: string): number {
    const ds = bucket.find(d => d.dataSourceId.includes(sourcePattern));
    return ds?.point?.reduce((sum, p) => sum + (p.value?.[0]?.fpVal || p.value?.[0]?.intVal || 0), 0) || 0;
  }

  const steps = getInt('step_count');
  const calories = Math.round(getSum('calories'));
  const activeMinutes = getInt('active_minutes');
  const distance = Math.round(getSum('distance'));
  const heartRate = getFp('heart_rate');

  const today = new Date().toISOString().split('T')[0];

  return {
    date: today,
    steps,
    calories,
    activeMinutes,
    distance,
    heartRate: heartRate > 0 ? Math.round(heartRate) : null,
    sleepMinutes: null   // sleep requires separate endpoint; omit for now
  };
}
