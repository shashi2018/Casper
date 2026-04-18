/**
 * Casper Health Module - Activity Integration Base
 * 
 * Base interface and abstract class for fitness tracker API integrations.
 * 
 * @module @casper/health/activity/integrations/base
 */

import {
  ActivityDataPoint,
  ActivitySource,
  ActivitySyncStatus,
  ConnectionStatus,
  ExerciseSession,
  SleepSession,
  HealthError,
  HealthErrorType
} from '../../types';

/**
 * OAuth token data
 */
export interface OAuthTokens {
  /** Access token */
  accessToken: string;
  /** Refresh token */
  refreshToken: string;
  /** Token type */
  tokenType: string;
  /** Expiry timestamp */
  expiresAt: Date;
  /** Scopes granted */
  scopes: string[];
}

/**
 * Integration configuration
 */
export interface IntegrationConfig {
  /** Client ID */
  clientId: string;
  /** Client secret (encrypted) */
  clientSecret: string;
  /** Redirect URI */
  redirectUri: string;
  /** API base URL */
  apiBaseUrl: string;
  /** Additional headers */
  headers?: Record<string, string>;
  /** Request timeout (ms) */
  timeoutMs?: number;
  /** Max retries */
  maxRetries?: number;
  /** Retry delay (ms) */
  retryDelayMs?: number;
}

/**
 * Authorization URL options
 */
export interface AuthUrlOptions {
  /** State parameter for CSRF protection */
  state: string;
  /** Requested scopes */
  scopes: string[];
  /** Additional parameters */
  additionalParams?: Record<string, string>;
}

/**
 * Token exchange options
 */
export interface TokenExchangeOptions {
  /** Authorization code */
  code: string;
  /** State parameter */
  state: string;
}

/**
 * Data fetch options
 */
export interface DataFetchOptions {
  /** Start date */
  startDate: Date;
  /** End date */
  endDate: Date;
  /** Data types to fetch */
  dataTypes?: string[];
  /** Page token for pagination */
  pageToken?: string;
}

/**
 * Activity data response
 */
export interface ActivityDataResponse {
  /** Data points */
  dataPoints: ActivityDataPoint[];
  /** Exercise sessions */
  exerciseSessions: ExerciseSession[];
  /** Sleep sessions */
  sleepSessions: SleepSession[];
  /** Next page token */
  nextPageToken?: string;
  /** Has more data */
  hasMore: boolean;
}

/**
 * Base integration interface for fitness tracker providers
 */
export interface IActivityIntegration {
  /** Source provider */
  readonly source: ActivitySource;
  
  /**
   * Get the OAuth authorization URL
   * @param options - Authorization URL options
   * @returns Authorization URL
   */
  getAuthorizationUrl(options: AuthUrlOptions): string;
  
  /**
   * Exchange authorization code for tokens
   * @param options - Token exchange options
   * @returns OAuth tokens
   */
  exchangeToken(options: TokenExchangeOptions): Promise<OAuthTokens>;
  
  /**
   * Refresh access token
   * @param refreshToken - Refresh token
   * @returns New OAuth tokens
   */
  refreshToken(refreshToken: string): Promise<OAuthTokens>;
  
  /**
   * Revoke access token
   * @param accessToken - Access token to revoke
   */
  revokeToken(accessToken: string): Promise<void>;
  
  /**
   * Fetch activity data
   * @param userId - User ID
   * @param tokens - OAuth tokens
   * @param options - Data fetch options
   * @returns Activity data response
   */
  fetchActivityData(
    userId: string,
    tokens: OAuthTokens,
    options: DataFetchOptions
  ): Promise<ActivityDataResponse>;
  
  /**
   * Fetch activity data points
   * @param userId - User ID
   * @param tokens - OAuth tokens
   * @param options - Data fetch options
   * @returns Activity data points
   */
  fetchDataPoints(
    userId: string,
    tokens: OAuthTokens,
    options: DataFetchOptions
  ): Promise<ActivityDataPoint[]>;
  
  /**
   * Fetch exercise sessions
   * @param userId - User ID
   * @param tokens - OAuth tokens
   * @param options - Data fetch options
   * @returns Exercise sessions
   */
  fetchExerciseSessions(
    userId: string,
    tokens: OAuthTokens,
    options: DataFetchOptions
  ): Promise<ExerciseSession[]>;
  
  /**
   * Fetch sleep sessions
   * @param userId - User ID
   * @param tokens - OAuth tokens
   * @param options - Data fetch options
   * @returns Sleep sessions
   */
  fetchSleepSessions(
    userId: string,
    tokens: OAuthTokens,
    options: DataFetchOptions
  ): Promise<SleepSession[]>;
  
  /**
   * Get user profile information
   * @param tokens - OAuth tokens
   * @returns User profile data
   */
  getUserProfile(tokens: OAuthTokens): Promise<Record<string, unknown>>;
  
  /**
   * Check if tokens are valid
   * @param tokens - OAuth tokens
   * @returns Whether tokens are valid
   */
  isTokenValid(tokens: OAuthTokens): boolean;
  
  /**
   * Get required scopes for data types
   * @param dataTypes - Data types to fetch
   * @returns Required scopes
   */
  getRequiredScopes(dataTypes: string[]): string[];
  
  /**
   * Get rate limit information
   * @returns Rate limit status
   */
  getRateLimitStatus(): RateLimitStatus;
}

/**
 * Rate limit status
 */
export interface RateLimitStatus {
  /** Remaining requests */
  remaining: number;
  /** Limit */
  limit: number;
  /** Reset timestamp */
  resetAt: Date;
  /** Is rate limited */
  isLimited: boolean;
}

/**
 * Abstract base class for activity integrations
 */
export abstract class BaseActivityIntegration implements IActivityIntegration {
  /** Source provider */
  abstract readonly source: ActivitySource;
  
  /** Integration configuration */
  protected config: IntegrationConfig;
  
  /** Rate limit status */
  protected rateLimitStatus: RateLimitStatus;
  
  /** Request logger */
  protected logger?: (message: string, context?: Record<string, unknown>) => void;
  
  /**
   * Constructor
   * @param config - Integration configuration
   * @param logger - Optional logger function
   */
  constructor(config: IntegrationConfig, logger?: (message: string, context?: Record<string, unknown>) => void) {
    this.config = config;
    this.logger = logger;
    this.rateLimitStatus = {
      remaining: 100,
      limit: 100,
      resetAt: new Date(Date.now() + 3600000),
      isLimited: false
    };
  }
  
  /**
   * Get the OAuth authorization URL
   * @param options - Authorization URL options
   * @returns Authorization URL
   */
  abstract getAuthorizationUrl(options: AuthUrlOptions): string;
  
  /**
   * Exchange authorization code for tokens
   * @param options - Token exchange options
   * @returns OAuth tokens
   */
  abstract exchangeToken(options: TokenExchangeOptions): Promise<OAuthTokens>;
  
  /**
   * Refresh access token
   * @param refreshToken - Refresh token
   * @returns New OAuth tokens
   */
  abstract refreshToken(refreshToken: string): Promise<OAuthTokens>;
  
  /**
   * Revoke access token
   * @param accessToken - Access token to revoke
   */
  abstract revokeToken(accessToken: string): Promise<void>;
  
  /**
   * Fetch activity data
   * @param userId - User ID
   * @param tokens - OAuth tokens
   * @param options - Data fetch options
   * @returns Activity data response
   */
  abstract fetchActivityData(
    userId: string,
    tokens: OAuthTokens,
    options: DataFetchOptions
  ): Promise<ActivityDataResponse>;
  
  /**
   * Fetch activity data points
   * @param userId - User ID
   * @param tokens - OAuth tokens
   * @param options - Data fetch options
   * @returns Activity data points
   */
  abstract fetchDataPoints(
    userId: string,
    tokens: OAuthTokens,
    options: DataFetchOptions
  ): Promise<ActivityDataPoint[]>;
  
  /**
   * Fetch exercise sessions
   * @param userId - User ID
   * @param tokens - OAuth tokens
   * @param options - Data fetch options
   * @returns Exercise sessions
   */
  abstract fetchExerciseSessions(
    userId: string,
    tokens: OAuthTokens,
    options: DataFetchOptions
  ): Promise<ExerciseSession[]>;
  
  /**
   * Fetch sleep sessions
   * @param userId - User ID
   * @param tokens - OAuth tokens
   * @param options - Data fetch options
   * @returns Sleep sessions
   */
  abstract fetchSleepSessions(
    userId: string,
    tokens: OAuthTokens,
    options: DataFetchOptions
  ): Promise<SleepSession[]>;
  
  /**
   * Get user profile information
   * @param tokens - OAuth tokens
   * @returns User profile data
   */
  abstract getUserProfile(tokens: OAuthTokens): Promise<Record<string, unknown>>;
  
  /**
   * Check if tokens are valid
   * @param tokens - OAuth tokens
   * @returns Whether tokens are valid
   */
  isTokenValid(tokens: OAuthTokens): boolean {
    return tokens.expiresAt > new Date() && !!tokens.accessToken;
  }
  
  /**
   * Get required scopes for data types
   * @param dataTypes - Data types to fetch
   * @returns Required scopes
   */
  abstract getRequiredScopes(dataTypes: string[]): string[];
  
  /**
   * Get rate limit information
   * @returns Rate limit status
   */
  getRateLimitStatus(): RateLimitStatus {
    return { ...this.rateLimitStatus };
  }
  
  /**
   * Update rate limit status from response headers
   * @param headers - Response headers
   */
  protected updateRateLimitStatus(headers: Record<string, string>): void {
    const remaining = parseInt(headers['x-ratelimit-remaining'] || '100', 10);
    const limit = parseInt(headers['x-ratelimit-limit'] || '100', 10);
    const resetAt = parseInt(headers['x-ratelimit-reset'] || '0', 10);
    
    this.rateLimitStatus = {
      remaining,
      limit,
      resetAt: resetAt ? new Date(resetAt * 1000) : new Date(Date.now() + 3600000),
      isLimited: remaining <= 0
    };
  }
  
  /**
   * Make an authenticated API request with retry logic
   * @param url - Request URL
   * @param tokens - OAuth tokens
   * @param options - Fetch options
   * @returns Response data
   */
  protected async makeAuthenticatedRequest<T>(
    url: string,
    tokens: OAuthTokens,
    options: RequestInit = {}
  ): Promise<T> {
    // Check rate limit
    if (this.rateLimitStatus.isLimited) {
      throw new HealthError(
        'Rate limit exceeded',
        HealthErrorType.RATE_LIMIT_EXCEEDED,
        undefined,
        { source: this.source },
        429,
        true
      );
    }
    
    // Check token validity
    if (!this.isTokenValid(tokens)) {
      throw new HealthError(
        'Token expired',
        HealthErrorType.AUTH_ERROR,
        undefined,
        { source: this.source },
        401,
        false
      );
    }
    
    const maxRetries = this.config.maxRetries ?? 3;
    let lastError: Error | undefined;
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const headers: Record<string, string> = {
          'Authorization': `${tokens.tokenType} ${tokens.accessToken}`,
          'Content-Type': 'application/json',
          ...this.config.headers,
          ...options.headers as Record<string, string>
        };
        
        this.log('Request', { url, attempt, maxRetries });
        
        const response = await fetch(url, {
          ...options,
          headers
        });
        
        // Update rate limit status
        const responseHeaders: Record<string, string> = {};
        response.headers.forEach((value, key) => {
          responseHeaders[key.toLowerCase()] = value;
        });
        this.updateRateLimitStatus(responseHeaders);
        
        if (!response.ok) {
          if (response.status === 401) {
            throw new HealthError(
              'Authentication failed',
              HealthErrorType.AUTH_ERROR,
              undefined,
              { source: this.source, status: response.status },
              401,
              false
            );
          }
          
          if (response.status === 429) {
            const retryAfter = parseInt(responseHeaders['retry-after'] || '60', 10);
            this.rateLimitStatus.isLimited = true;
            this.rateLimitStatus.resetAt = new Date(Date.now() + retryAfter * 1000);
            
            throw new HealthError(
              'Rate limit exceeded',
              HealthErrorType.RATE_LIMIT_EXCEEDED,
              undefined,
              { source: this.source, retryAfter },
              429,
              true
            );
          }
          
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        return await response.json() as T;
      } catch (error) {
        lastError = error as Error;
        this.log('Request failed', { url, attempt, error: (error as Error).message });
        
        if (attempt < maxRetries) {
          const delay = (this.config.retryDelayMs ?? 1000) * Math.pow(2, attempt);
          this.log('Retrying', { url, attempt, delay });
          await this.sleep(delay);
        }
      }
    }
    
    throw new HealthError(
      `Request failed after ${maxRetries + 1} attempts: ${lastError?.message}`,
      HealthErrorType.INTEGRATION_ERROR,
      lastError,
      { source: this.source, url },
      500,
      true
    );
  }
  
  /**
   * Sleep for specified milliseconds
   * @param ms - Milliseconds to sleep
   */
  protected sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
  
  /**
   * Log a message
   * @param message - Log message
   * @param context - Log context
   */
  protected log(message: string, context?: Record<string, unknown>): void {
    if (this.logger) {
      this.logger(`[${this.source}] ${message}`, context);
    }
  }
}
