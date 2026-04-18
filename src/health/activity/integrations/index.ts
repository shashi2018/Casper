/**
 * Casper Health Module - Activity Integrations Index
 * 
 * Re-exports all activity integration providers.
 * 
 * @module @casper/health/activity/integrations
 */

export {
  BaseActivityIntegration,
  OAuthTokens,
  IntegrationConfig,
  AuthUrlOptions,
  TokenExchangeOptions,
  DataFetchOptions,
  ActivityDataResponse,
  RateLimitStatus,
  IActivityIntegration
} from './base';

export { AppleHealthIntegration } from './apple-health';
export { GoogleFitIntegration } from './google-fit';
export { FitbitIntegration } from './fitbit';
