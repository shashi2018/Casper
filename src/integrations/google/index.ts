/**
 * Casper Google Integration - Main Entry Point
 * 
 * Re-exports all Google OAuth integration utilities for convenient imports.
 * 
 * @module @casper/integrations/google
 * 
 * @example
 * ```typescript
 * import { 
 *   GmailService, 
 *   CalendarService, 
 *   TokenManager,
 *   buildAuthorizationUrlWithPKCE
 * } from '@casper/integrations/google';
 * 
 * // Initialize services
 * const tokenManager = await createTokenManager(db, encryptionService);
 * const gmailService = new GmailService(tokenManager);
 * const calendarService = new CalendarService(tokenManager);
 * ```
 */

// Types
export {
  GoogleScope,
  GoogleServiceType,
  GoogleTokenResponse,
  StoredOAuthToken,
  OAuthState,
  PKCEParams,
  GmailMessage,
  GmailMessageHeaders,
  GmailAttachment,
  EmailAnalysisResult,
  EmailCategory,
  GmailListParams,
  GmailListResponse,
  EmailAnalysisOptions,
  CalendarEvent,
  CalendarEventDateTime,
  CalendarEventAttendee,
  CalendarEventStatus,
  CalendarReminders,
  CalendarReminderOverride,
  CalendarConferenceData,
  CalendarListParams,
  CalendarFreeBusyQuery,
  CalendarFreeBusyResponse,
  CalendarCreateEventParams,
  CalendarScheduleSummary,
  GoogleApiError,
  GoogleApiErrorType,
  GoogleApiErrorClass,
  RateLimiterConfig,
  DEFAULT_RATE_LIMITER_CONFIGS,
  AuthStep,
  AuthorizationProgress,
  GoogleIntegrationConfig,
  TokenRefreshResult,
  OAuthCallbackResult,
  GoogleApiResponse
} from './types';

// Configuration
export {
  GoogleEnvVars,
  DEFAULT_AUTH_STEPS,
  buildGoogleConfig,
  validateGoogleConfig,
  getGoogleConfig,
  setGoogleConfig,
  resetGoogleConfig,
  getRateLimiterConfig,
  getAuthStepById,
  getDependentSteps,
  areDependenciesMet,
  getNextAuthStep
} from './config';

// OAuth Client
export {
  generateCodeVerifier,
  generateCodeChallenge,
  generatePKCEParams,
  generateState,
  createOAuthState,
  buildAuthorizationUrl,
  buildAuthorizationUrlWithPKCE,
  exchangeCodeForTokens,
  refreshAccessToken,
  revokeToken,
  parseOAuthCallback,
  validateStateExpiry,
  decodeIdToken
} from './oauth/client';

// Token Manager
export {
  TokenManager,
  TokenStorage,
  TokenEncryptionService,
  TokenManagerConfig,
  createFirestoreTokenStorage,
  createEncryptionAdapter,
  createTokenManager
} from './oauth/token-manager';

// Scopes Management
export {
  SCOPE_METADATA,
  SERVICE_REQUIRED_SCOPES,
  STEP_SCOPES,
  getScopeDescriptions,
  hasSensitiveScopes,
  getScopesByService,
  validateScopes,
  getScopesForStep,
  getScopesForSteps,
  hasRequiredScopes,
  getMissingScopes,
  buildScopeString,
  MINIMAL_SCOPES,
  FULL_GMAIL_SCOPES,
  FULL_CALENDAR_SCOPES
} from './oauth/scopes';

// Services
export {
  BaseGoogleService
} from './services/base';

export {
  GmailService
} from './services/gmail';

export {
  CalendarService
} from './services/calendar';

// Utilities
export {
  RateLimiter,
  RateLimiterStats
} from './utils/rate-limiter';

export {
  isRetryableError,
  getRetryDelay,
  getUserFriendlyMessage,
  handleGoogleError,
  createGoogleError,
  isAuthError,
  isRateLimitError,
  isServerError,
  ErrorContext
} from './utils/error-handler';
