/**
 * Casper Google Integration - Type Definitions
 * 
 * Comprehensive TypeScript interfaces and types for Google OAuth 2.0
 * integration including Gmail API, Calendar API, token management,
 * and error handling.
 * 
 * @module @casper/integrations/google/types
 */

/**
 * Google OAuth 2.0 scopes for various services
 */
export enum GoogleScope {
  // Gmail Scopes
  GMAIL_READONLY = 'https://www.googleapis.com/auth/gmail.readonly',
  GMAIL_MODIFY = 'https://www.googleapis.com/auth/gmail.modify',
  GMAIL_SEND = 'https://www.googleapis.com/auth/gmail.send',
  GMAIL_COMPOSE = 'https://www.googleapis.com/auth/gmail.compose',
  GMAIL_LABELS = 'https://www.googleapis.com/auth/gmail.labels',
  GMAIL_SETTINGS_BASIC = 'https://www.googleapis.com/auth/gmail.settings.basic',
  
  // Calendar Scopes
  CALENDAR_READONLY = 'https://www.googleapis.com/auth/calendar.readonly',
  CALENDAR_EVENTS_READONLY = 'https://www.googleapis.com/auth/calendar.events.readonly',
  CALENDAR_EVENTS = 'https://www.googleapis.com/auth/calendar.events',
  CALENDAR = 'https://www.googleapis.com/auth/calendar',
  
  // User Info Scopes
  USERINFO_EMAIL = 'https://www.googleapis.com/auth/userinfo.email',
  USERINFO_PROFILE = 'https://www.googleapis.com/auth/userinfo.profile',
  OPENID = 'openid'
}

/**
 * Google service types supported
 */
export enum GoogleServiceType {
  GMAIL = 'gmail',
  CALENDAR = 'calendar'
}

/**
 * OAuth 2.0 token response from Google
 */
export interface GoogleTokenResponse {
  /** Access token */
  access_token: string;
  /** Token type (usually 'Bearer') */
  token_type: string;
  /** Token expiry in seconds */
  expires_in: number;
  /** Refresh token (only present on first authorization) */
  refresh_token?: string;
  /** Granted scopes (space-separated) */
  scope?: string;
  /** ID token for OpenID Connect */
  id_token?: string;
}

/**
 * Stored OAuth 2.0 token with metadata
 */
export interface StoredOAuthToken {
  /** User ID associated with this token */
  userId: string;
  /** Service type */
  serviceType: GoogleServiceType;
  /** Encrypted access token */
  encryptedAccessToken: string;
  /** Encrypted refresh token */
  encryptedRefreshToken?: string;
  /** Access token expiry timestamp */
  accessTokenExpiry: Date;
  /** Refresh token expiry timestamp (if known) */
  refreshTokenExpiry?: Date;
  /** Granted scopes */
  grantedScopes: string[];
  /** Token creation timestamp */
  createdAt: Date;
  /** Last refresh timestamp */
  lastRefreshedAt?: Date;
  /** Token version for rotation tracking */
  version: number;
}

/**
 * OAuth 2.0 authorization state
 */
export interface OAuthState {
  /** Unique state parameter value */
  state: string;
  /** User ID initiating the flow */
  userId: string;
  /** Service type being authorized */
  serviceType: GoogleServiceType;
  /** Requested scopes */
  requestedScopes: string[];
  /** Whether this is incremental authorization */
  isIncremental: boolean;
  /** PKCE code verifier (encrypted) */
  encryptedCodeVerifier?: string;
  /** State creation timestamp */
  createdAt: Date;
  /** State expiry timestamp */
  expiresAt: Date;
  /** Redirect URI after authorization */
  redirectUri: string;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
}

/**
 * PKCE (Proof Key for Code Exchange) parameters
 */
export interface PKCEParams {
  /** Code verifier (random string) */
  codeVerifier: string;
  /** Code challenge (derived from verifier) */
  codeChallenge: string;
  /** Code challenge method */
  codeChallengeMethod: 'S256' | 'plain';
}

/**
 * Gmail email message metadata
 */
export interface GmailMessage {
  /** Gmail message ID */
  id: string;
  /** Gmail thread ID */
  threadId: string;
  /** Message labels */
  labels?: string[];
  /** Message snippet */
  snippet?: string;
  /** Message headers */
  headers: GmailMessageHeaders;
  /** Message body (plain text) */
  body?: string;
  /** Message body (HTML) */
  htmlBody?: string;
  /** Attachments metadata */
  attachments?: GmailAttachment[];
  /** Internal date */
  internalDate: Date;
  /** Raw message (base64 encoded) */
  raw?: string;
}

/**
 * Gmail message headers
 */
export interface GmailMessageHeaders {
  /** From address */
  from: string;
  /** To address */
  to: string;
  /** CC address */
  cc?: string;
  /** BCC address */
  bcc?: string;
  /** Subject line */
  subject: string;
  /** Date */
  date: string;
  /** Message ID */
  messageId: string;
  /** In reply to */
  inReplyTo?: string;
  /** References */
  references?: string;
}

/**
 * Gmail attachment metadata
 */
export interface GmailAttachment {
  /** Attachment filename */
  filename: string;
  /** MIME type */
  mimeType: string;
  /** Attachment size in bytes */
  size: number;
  /** Attachment ID */
  attachmentId: string;
}

/**
 * Gmail email analysis result
 */
export interface EmailAnalysisResult {
  /** Message ID */
  messageId: string;
  /** Sender email */
  sender: string;
  /** Recipient email */
  recipient: string;
  /** Subject */
  subject: string;
  /** Email category classification */
  category?: EmailCategory;
  /** Priority score (0-100) */
  priorityScore?: number;
  /** Sentiment analysis result */
  sentiment?: 'positive' | 'negative' | 'neutral';
  /** Key entities extracted */
  entities?: string[];
  /** Action items detected */
  actionItems?: string[];
  /** Analysis timestamp */
  analyzedAt: Date;
}

/**
 * Email category classification
 */
export enum EmailCategory {
  PRIMARY = 'primary',
  SOCIAL = 'social',
  PROMOTIONS = 'promotions',
  UPDATES = 'updates',
  FORUMS = 'forums',
  SPAM = 'spam',
  TRASH = 'trash'
}

/**
 * Gmail query parameters for listing messages
 */
export interface GmailListParams {
  /** Maximum results to return */
  maxResults?: number;
  /** Page token for pagination */
  pageToken?: string;
  /** Gmail query string */
  query?: string;
  /** Label IDs to filter by */
  labelIds?: string[];
  /** Include spam trash */
  includeSpamTrash?: boolean;
}

/**
 * Gmail list response
 */
export interface GmailListResponse {
  /** List of message IDs */
  messages: { id: string; threadId: string }[];
  /** Total results estimate */
  resultSizeEstimate?: number;
  /** Next page token */
  nextPageToken?: string;
}

/**
 * Google Calendar event
 */
export interface CalendarEvent {
  /** Event ID */
  id: string;
  /** Event summary/title */
  summary: string;
  /** Event description */
  description?: string;
  /** Event location */
  location?: string;
  /** Event start */
  start: CalendarEventDateTime;
  /** Event end */
  end: CalendarEventDateTime;
  /** Event creator */
  creator?: CalendarEventAttendee;
  /** Event organizer */
  organizer?: CalendarEventAttendee;
  /** Event attendees */
  attendees?: CalendarEventAttendee[];
  /** Event status */
  status?: CalendarEventStatus;
  /** Event visibility */
  visibility?: 'default' | 'public' | 'private' | 'confidential';
  /** Event transparency */
  transparency?: 'opaque' | 'transparent';
  /** Reminders */
  reminders?: CalendarReminders;
  /** Recurrence rules */
  recurrence?: string[];
  /** Conference data for video calls */
  conferenceData?: CalendarConferenceData;
  /** Event color ID */
  colorId?: string;
  /** Created timestamp */
  created: Date;
  /** Updated timestamp */
  updated: Date;
  /** HTML link to event */
  htmlLink?: string;
}

/**
 * Calendar event date/time
 */
export interface CalendarEventDateTime {
  /** Date (for all-day events) */
  date?: string;
  /** Date-time (for timed events) */
  dateTime?: string;
  /** Timezone */
  timeZone?: string;
}

/**
 * Calendar event attendee
 */
export interface CalendarEventAttendee {
  /** Attendee email */
  email: string;
  /** Attendee display name */
  displayName?: string;
  /** Attendee response status */
  responseStatus?: 'needsAction' | 'declined' | 'tentative' | 'accepted';
  /** Whether attendee is optional */
  optional?: boolean;
  /** Whether attendee is organizer */
  organizer?: boolean;
  /** Whether attendee is self */
  self?: boolean;
}

/**
 * Calendar event status
 */
export enum CalendarEventStatus {
  CONFIRMED = 'confirmed',
  TENTATIVE = 'tentative',
  CANCELLED = 'cancelled'
}

/**
 * Calendar reminders configuration
 */
export interface CalendarReminders {
  /** Use default reminders */
  useDefault: boolean;
  /** Override reminders */
  overrides?: CalendarReminderOverride[];
}

/**
 * Calendar reminder override
 */
export interface CalendarReminderOverride {
  /** Reminder method */
  method: 'email' | 'popup';
  /** Minutes before event */
  minutes: number;
}

/**
 * Calendar conference data for video calls
 */
export interface CalendarConferenceData {
  /** Conference solution */
  conferenceSolution?: {
    key: { type: string };
    name: string;
    iconUri?: string;
  };
  /** Entry points for joining */
  entryPoints?: {
    entryPointType: 'video' | 'phone' | 'sip' | 'more';
    uri?: string;
    label?: string;
    pin?: string;
    accessCode?: string;
  }[];
}

/**
 * Calendar query parameters
 */
export interface CalendarListParams {
  /** Maximum results */
  maxResults?: number;
  /** Page token */
  pageToken?: string;
  /** Time minimum */
  timeMin?: string;
  /** Time maximum */
  timeMax?: string;
  /** Calendar ID (default: 'primary') */
  calendarId?: string;
  /** Show deleted events */
  showDeleted?: boolean;
  /** Single events mode */
  singleEvents?: boolean;
  /** Order by */
  orderBy?: 'startTime' | 'updated';
  /** Free busy query */
  freeBusyQuery?: CalendarFreeBusyQuery;
}

/**
 * Calendar free/busy query
 */
export interface CalendarFreeBusyQuery {
  /** Time minimum */
  timeMin: string;
  /** Time maximum */
  timeMax: string;
  /** Items to query */
  items: { id: string }[];
}

/**
 * Calendar free/busy response
 */
export interface CalendarFreeBusyResponse {
  /** Time minimum */
  timeMin: string;
  /** Time maximum */
  timeMax: string;
  /** Calendars availability */
  calendars: Record<string, { busy: { start: string; end: string }[] }>;
}

/**
 * Calendar event creation parameters
 */
export interface CalendarCreateEventParams {
  /** Event summary */
  summary: string;
  /** Event description */
  description?: string;
  /** Event location */
  location?: string;
  /** Start date/time */
  start: CalendarEventDateTime;
  /** End date/time */
  end: CalendarEventDateTime;
  /** Attendees */
  attendees?: CalendarEventAttendee[];
  /** Reminders */
  reminders?: CalendarReminders;
  /** Conference data */
  conferenceData?: CalendarConferenceData;
  /** Recurrence rules */
  recurrence?: string[];
  /** Color ID */
  colorId?: string;
  /** Send notifications */
  sendNotifications?: boolean;
}

/**
 * Google API error response
 */
export interface GoogleApiError {
  /** Error code */
  code: number;
  /** Error message */
  message: string;
  /** Error status */
  status: string;
  /** Error details */
  details?: Record<string, unknown>[];
  /** Error reason */
  reason?: string;
  /** Error domain */
  domain?: string;
}

/**
 * Google API error types
 */
export enum GoogleApiErrorType {
  /** Authentication error */
  AUTH_ERROR = 'auth_error',
  /** Authorization/permission error */
  PERMISSION_ERROR = 'permission_error',
  /** Rate limit exceeded */
  RATE_LIMIT_EXCEEDED = 'rate_limit_exceeded',
  /** Quota exceeded */
  QUOTA_EXCEEDED = 'quota_exceeded',
  /** Not found */
  NOT_FOUND = 'not_found',
  /** Invalid request */
  INVALID_REQUEST = 'invalid_request',
  /** Server error */
  SERVER_ERROR = 'server_error',
  /** Network error */
  NETWORK_ERROR = 'network_error',
  /** Token expired */
  TOKEN_EXPIRED = 'token_expired',
  /** Invalid state parameter */
  INVALID_STATE = 'invalid_state',
  /** Authorization denied */
  AUTHORIZATION_DENIED = 'authorization_denied',
  /** Service unavailable */
  SERVICE_UNAVAILABLE = 'service_unavailable'
}

/**
 * Google API error class
 */
export class GoogleApiErrorClass extends Error {
  /** Error type */
  public readonly type: GoogleApiErrorType;
  /** HTTP status code */
  public readonly statusCode?: number;
  /** Google API error details */
  public readonly details?: GoogleApiError;
  /** Retry after seconds (for rate limits) */
  public readonly retryAfter?: number;
  /** Request ID for tracing */
  public readonly requestId?: string;

  constructor(
    message: string,
    type: GoogleApiErrorType,
    options?: {
      statusCode?: number;
      details?: GoogleApiError;
      retryAfter?: number;
      requestId?: string;
      cause?: Error;
    }
  ) {
    super(message);
    this.name = 'GoogleApiError';
    this.type = type;
    this.statusCode = options?.statusCode;
    this.details = options?.details;
    this.retryAfter = options?.retryAfter;
    this.requestId = options?.requestId;
    this.cause = options?.cause;
  }
}

/**
 * Rate limiter configuration
 */
export interface RateLimiterConfig {
  /** Maximum requests per window */
  maxRequests: number;
  /** Window duration in milliseconds */
  windowMs: number;
  /** Exponential backoff base delay in milliseconds */
  backoffBaseMs: number;
  /** Exponential backoff max delay in milliseconds */
  backoffMaxMs: number;
  /** Maximum retry attempts */
  maxRetries: number;
  /** Jitter factor (0-1) to prevent thundering herd */
  jitterFactor?: number;
}

/**
 * Default rate limiter configurations per service
 */
export const DEFAULT_RATE_LIMITER_CONFIGS: Record<GoogleServiceType, RateLimiterConfig> = {
  [GoogleServiceType.GMAIL]: {
    maxRequests: 250, // Gmail API quota per user per 100 seconds
    windowMs: 100000,
    backoffBaseMs: 1000,
    backoffMaxMs: 60000,
    maxRetries: 5,
    jitterFactor: 0.1
  },
  [GoogleServiceType.CALENDAR]: {
    maxRequests: 300, // Calendar API quota per user per 100 seconds
    windowMs: 100000,
    backoffBaseMs: 1000,
    backoffMaxMs: 60000,
    maxRetries: 5,
    jitterFactor: 0.1
  }
};

/**
 * Incremental authorization step
 */
export interface AuthStep {
  /** Step identifier */
  id: string;
  /** Step display name */
  name: string;
  /** Step description for user */
  description: string;
  /** Required scopes for this step */
  scopes: GoogleScope[];
  /** Whether this step is required */
  required: boolean;
  /** Dependencies on other steps */
  dependsOn?: string[];
  /** Icon for UI */
  icon?: string;
}

/**
 * Authorization progress tracking
 */
export interface AuthorizationProgress {
  /** User ID */
  userId: string;
  /** Completed step IDs */
  completedSteps: string[];
  /** Pending step IDs */
  pendingSteps: string[];
  /** Denied step IDs */
  deniedSteps: string[];
  /** Overall authorization status */
  status: 'in_progress' | 'completed' | 'partial' | 'denied';
  /** Last updated timestamp */
  updatedAt: Date;
}

/**
 * Google integration configuration
 */
export interface GoogleIntegrationConfig {
  /** OAuth client ID */
  clientId: string;
  /** OAuth client secret (encrypted) */
  encryptedClientSecret: string;
  /** OAuth redirect URI */
  redirectUri: string;
  /** Default scopes */
  defaultScopes: GoogleScope[];
  /** Enable PKCE */
  enablePkce: boolean;
  /** State token expiry in seconds */
  stateExpirySeconds: number;
  /** Token refresh threshold in seconds (refresh before expiry) */
  tokenRefreshThresholdSeconds: number;
  /** Enable incremental authorization */
  enableIncrementalAuth: boolean;
  /** Authorization steps for incremental auth */
  authSteps?: AuthStep[];
}

/**
 * Email analysis options
 */
export interface EmailAnalysisOptions {
  /** Maximum emails to analyze */
  maxEmails?: number;
  /** Date range start */
  startDate?: Date;
  /** Date range end */
  endDate?: Date;
  /** Label filter */
  labelFilter?: string[];
  /** Include attachments analysis */
  includeAttachments?: boolean;
  /** Perform sentiment analysis */
  performSentimentAnalysis?: boolean;
  /** Extract entities */
  extractEntities?: boolean;
  /** Detect action items */
  detectActionItems?: boolean;
}

/**
 * Calendar schedule summary
 */
export interface CalendarScheduleSummary {
  /** Calendar ID */
  calendarId: string;
  /** Time range start */
  timeMin: Date;
  /** Time range end */
  timeMax: Date;
  /** Events in range */
  events: CalendarEvent[];
  /** Busy periods */
  busyPeriods: { start: Date; end: Date }[];
  /** Free periods */
  freePeriods: { start: Date; end: Date }[];
  /** Total busy time in minutes */
  totalBusyMinutes: number;
  /** Total free time in minutes */
  totalFreeMinutes: number;
}

/**
 * Google API response wrapper
 */
export interface GoogleApiResponse<T> {
  /** Response data */
  data: T;
  /** Response headers */
  headers?: Record<string, string>;
  /** Request ID */
  requestId?: string;
  /** Quota remaining */
  quotaRemaining?: number;
  /** Quota limit */
  quotaLimit?: number;
}

/**
 * Token refresh result
 */
export interface TokenRefreshResult {
  /** Whether refresh was successful */
  success: boolean;
  /** New access token (encrypted) */
  encryptedAccessToken?: string;
  /** New access token expiry */
  accessTokenExpiry?: Date;
  /** Error message if failed */
  error?: string;
  /** Refresh timestamp */
  refreshedAt: Date;
}

/**
 * OAuth callback result
 */
export interface OAuthCallbackResult {
  /** Whether authorization was successful */
  success: boolean;
  /** User ID */
  userId?: string;
  /** Service type */
  serviceType?: GoogleServiceType;
  /** Authorization code */
  code?: string;
  /** State parameter */
  state?: string;
  /** Error if any */
  error?: string;
  /** Error description */
  errorDescription?: string;
  /** Granted scopes */
  grantedScopes?: string[];
}
