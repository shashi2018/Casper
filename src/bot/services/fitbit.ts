/**
 * Casper - Fitbit Service
 *
 * OAuth 2.0 + Fitbit Web API integration.
 * Fetches steps, heart rate, sleep, and activity data.
 *
 * Credentials needed (GCP secrets):
 *   casper-fitbit-client-id     → FITBIT_CLIENT_ID env var
 *   casper-fitbit-client-secret → FITBIT_CLIENT_SECRET env var
 *
 * @module @casper/bot/services/fitbit
 */

import { Firestore } from '@google-cloud/firestore';
import { getLogger } from '../utils/logger';

const logger = getLogger();

const FITBIT_AUTH_URL = 'https://www.fitbit.com/oauth2/authorize';
const FITBIT_TOKEN_URL = 'https://api.fitbit.com/oauth2/token';
const FITBIT_API_BASE = 'https://api.fitbit.com';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface FitbitConnection {
  accessToken: string;
  refreshToken: string;
  userId: string;         // Fitbit user ID
  displayName: string;
  expiresAt: Date;
  connectedAt: Date;
}

export interface FitbitDailySummary {
  date: string;
  steps: number;
  caloriesOut: number;
  distance: number;        // km
  activeMinutes: number;
  floors: number;
  restingHeartRate: number | null;
  sleep: {
    duration: number;      // minutes
    efficiency: number;    // %
    deepSleep: number;     // minutes
    remSleep: number;      // minutes
    lightSleep: number;    // minutes
  } | null;
}

// ---------------------------------------------------------------------------
// Credentials
// ---------------------------------------------------------------------------

function getCredentials(): { clientId: string; clientSecret: string } {
  const clientId = process.env.FITBIT_CLIENT_ID;
  const clientSecret = process.env.FITBIT_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('Fitbit credentials not configured (FITBIT_CLIENT_ID / FITBIT_CLIENT_SECRET)');
  }
  return { clientId, clientSecret };
}

function basicAuthHeader(clientId: string, clientSecret: string): string {
  return 'Basic ' + Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
}

// ---------------------------------------------------------------------------
// OAuth
// ---------------------------------------------------------------------------

/**
 * Build the Fitbit OAuth authorization URL.
 */
export function buildAuthorizationUrl(redirectUri: string, state: string): string {
  const { clientId } = getCredentials();
  const scopes = ['activity', 'heartrate', 'sleep', 'weight', 'profile'].join(' ');
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    scope: scopes,
    redirect_uri: redirectUri,
    state,
    expires_in: '604800'   // 7-day token
  });
  return `${FITBIT_AUTH_URL}?${params.toString()}`;
}

/**
 * Exchange an authorization code for access + refresh tokens.
 */
export async function exchangeCode(
  code: string,
  redirectUri: string
): Promise<{ accessToken: string; refreshToken: string; expiresIn: number; fitbitUserId: string }> {
  const { clientId, clientSecret } = getCredentials();

  const resp = await fetch(FITBIT_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Authorization': basicAuthHeader(clientId, clientSecret),
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri
    }).toString()
  });

  const data = await resp.json() as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    user_id?: string;
    errors?: Array<{ errorType: string; message: string }>;
  };

  if (!resp.ok || !data.access_token) {
    const msg = data.errors?.[0]?.message || resp.statusText;
    throw new Error(`Fitbit token exchange failed: ${msg}`);
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    expiresIn: data.expires_in || 3600,
    fitbitUserId: data.user_id || ''
  };
}

/**
 * Refresh an expired access token.
 */
export async function refreshAccessToken(
  refreshToken: string
): Promise<{ accessToken: string; refreshToken: string; expiresIn: number }> {
  const { clientId, clientSecret } = getCredentials();

  const resp = await fetch(FITBIT_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Authorization': basicAuthHeader(clientId, clientSecret),
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken
    }).toString()
  });

  const data = await resp.json() as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    errors?: Array<{ errorType: string; message: string }>;
  };

  if (!resp.ok || !data.access_token) {
    const msg = data.errors?.[0]?.message || resp.statusText;
    throw new Error(`Fitbit token refresh failed: ${msg}`);
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || refreshToken,
    expiresIn: data.expires_in || 3600
  };
}

// ---------------------------------------------------------------------------
// Firestore — connection storage
// ---------------------------------------------------------------------------

/**
 * Store a Fitbit connection after successful OAuth.
 */
export async function storeConnection(
  telegramUserId: string,
  accessToken: string,
  refreshToken: string,
  expiresIn: number,
  fitbitUserId: string,
  displayName: string,
  db: Firestore
): Promise<void> {
  const expiresAt = new Date(Date.now() + expiresIn * 1000);
  await db.collection('fitbit_connections').doc(telegramUserId).set({
    accessToken,
    refreshToken,
    fitbitUserId,
    displayName,
    expiresAt,
    connectedAt: new Date(),
    updatedAt: new Date()
  }, { merge: true });
  logger.info('Fitbit connection stored', { telegramUserId, fitbitUserId });
}

/**
 * Retrieve a Fitbit connection, refreshing the token if needed.
 */
export async function getConnection(
  telegramUserId: string,
  db: Firestore
): Promise<FitbitConnection | null> {
  const doc = await db.collection('fitbit_connections').doc(telegramUserId).get();
  if (!doc.exists) return null;
  const d = doc.data()!;
  if (!d.accessToken) return null;

  let connection: FitbitConnection = {
    accessToken: d.accessToken as string,
    refreshToken: d.refreshToken as string,
    userId: d.fitbitUserId as string,
    displayName: (d.displayName as string) || 'Fitbit User',
    expiresAt: d.expiresAt?.toDate?.() || new Date(),
    connectedAt: d.connectedAt?.toDate?.() || new Date()
  };

  // Auto-refresh if token expires within 5 minutes
  if (connection.expiresAt.getTime() - Date.now() < 5 * 60 * 1000) {
    try {
      const refreshed = await refreshAccessToken(connection.refreshToken);
      const newExpiresAt = new Date(Date.now() + refreshed.expiresIn * 1000);
      await db.collection('fitbit_connections').doc(telegramUserId).update({
        accessToken: refreshed.accessToken,
        refreshToken: refreshed.refreshToken,
        expiresAt: newExpiresAt,
        updatedAt: new Date()
      });
      connection = { ...connection, accessToken: refreshed.accessToken, expiresAt: newExpiresAt };
      logger.info('Fitbit token refreshed', { telegramUserId });
    } catch (err) {
      logger.warn('Fitbit token refresh failed', { error: (err as Error).message });
    }
  }

  return connection;
}

/**
 * Remove a Fitbit connection.
 */
export async function removeConnection(telegramUserId: string, db: Firestore): Promise<void> {
  await db.collection('fitbit_connections').doc(telegramUserId).delete();
}

// ---------------------------------------------------------------------------
// OAuth state sessions (CSRF protection)
// ---------------------------------------------------------------------------

export async function createOAuthSession(
  sessionId: string,
  telegramUserId: string,
  db: Firestore
): Promise<void> {
  await db.collection('fitbit_oauth_sessions').doc(sessionId).set({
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
  const doc = await db.collection('fitbit_oauth_sessions').doc(sessionId).get();
  if (!doc.exists) return null;
  const d = doc.data()!;
  if (d.used || d.expiresAt.toDate() < new Date()) return null;
  return { telegramUserId: d.telegramUserId as string };
}

export async function consumeOAuthSession(sessionId: string, db: Firestore): Promise<void> {
  await db.collection('fitbit_oauth_sessions').doc(sessionId).update({ used: true });
}

// ---------------------------------------------------------------------------
// Fitbit API calls
// ---------------------------------------------------------------------------

async function fitbitGet(path: string, accessToken: string): Promise<unknown> {
  const resp = await fetch(`${FITBIT_API_BASE}${path}`, {
    headers: { 'Authorization': `Bearer ${accessToken}` }
  });
  if (!resp.ok) {
    const err = await resp.json() as { errors?: Array<{ message: string }> };
    throw new Error(`Fitbit API ${path} failed: ${err.errors?.[0]?.message || resp.statusText}`);
  }
  return resp.json();
}

/**
 * Fetch daily activity + sleep + heart rate summary for today.
 */
export async function getDailySummary(
  accessToken: string,
  date: string = 'today'
): Promise<FitbitDailySummary> {
  const [activityData, sleepData, hrData] = await Promise.allSettled([
    fitbitGet(`/1/user/-/activities/date/${date}.json`, accessToken),
    fitbitGet(`/1.2/user/-/sleep/date/${date}.json`, accessToken),
    fitbitGet(`/1/user/-/activities/heart/date/${date}/1d.json`, accessToken)
  ]);

  const activity = activityData.status === 'fulfilled' ? (activityData.value as any)?.summary : {};
  const sleep = sleepData.status === 'fulfilled' ? (sleepData.value as any) : null;
  const hr = hrData.status === 'fulfilled' ? (hrData.value as any) : null;

  // Sleep details
  let sleepSummary = null;
  if (sleep?.sleep?.length > 0) {
    const mainSleep = sleep.sleep.find((s: any) => s.isMainSleep) || sleep.sleep[0];
    const levels = mainSleep?.levels?.summary;
    sleepSummary = {
      duration: Math.round((mainSleep?.duration || 0) / 60000), // ms → minutes
      efficiency: mainSleep?.efficiency || 0,
      deepSleep: levels?.deep?.minutes || 0,
      remSleep: levels?.rem?.minutes || 0,
      lightSleep: (levels?.light?.minutes || 0) + (levels?.wake?.minutes || 0)
    };
  }

  // Resting heart rate
  const restingHR = hr?.['activities-heart']?.[0]?.value?.restingHeartRate || null;

  return {
    date,
    steps: activity?.steps || 0,
    caloriesOut: activity?.caloriesOut || 0,
    distance: activity?.distances?.find((d: any) => d.activity === 'total')?.distance || 0,
    activeMinutes: (activity?.fairlyActiveMinutes || 0) + (activity?.veryActiveMinutes || 0),
    floors: activity?.floors || 0,
    restingHeartRate: restingHR,
    sleep: sleepSummary
  };
}

/**
 * Fetch user profile (display name, avatar, etc.)
 */
export async function getUserProfile(accessToken: string): Promise<{ displayName: string; avatar: string }> {
  const data = await fitbitGet('/1/user/-/profile.json', accessToken) as any;
  return {
    displayName: data?.user?.displayName || 'Fitbit User',
    avatar: data?.user?.avatar || ''
  };
}

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

/** Format minutes into "Xh Ym" */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
