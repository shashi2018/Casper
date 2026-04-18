/**
 * Casper Google Integration - Base Service
 * 
 * Base class for Google API services with common functionality
 * including authentication, rate limiting, and error handling.
 * 
 * @module @casper/integrations/google/services/base
 */

import { GoogleServiceType, GoogleApiResponse, GoogleApiErrorClass, GoogleApiErrorType, RateLimiterConfig } from '../types';
import { getRateLimiterConfig } from '../config';
import { TokenManager } from '../oauth/token-manager';
import { RateLimiter } from '../utils/rate-limiter';
import { handleGoogleError } from '../utils/error-handler';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Base Google API Service
 * 
 * Provides common functionality for all Google API services including:
 * - Token management and automatic refresh
 * - Rate limiting with exponential backoff
 * - Error handling and retry logic
 * - Request logging
 */
export abstract class BaseGoogleService {
  protected tokenManager: TokenManager;
  protected rateLimiter: RateLimiter;
  protected serviceType: GoogleServiceType;
  protected logger = getLogger();
  protected baseUrl: string;

  constructor(
    serviceType: GoogleServiceType,
    tokenManager: TokenManager,
    rateLimiterConfig?: RateLimiterConfig
  ) {
    this.serviceType = serviceType;
    this.tokenManager = tokenManager;
    this.rateLimiter = new RateLimiter(rateLimiterConfig || getRateLimiterConfig(serviceType));
    this.baseUrl = this.getBaseUrl(serviceType);
  }

  /**
   * Get base URL for the service
   */
  private getBaseUrl(serviceType: GoogleServiceType): string {
    switch (serviceType) {
      case GoogleServiceType.GMAIL:
        return 'https://gmail.googleapis.com/gmail/v1';
      case GoogleServiceType.CALENDAR:
        return 'https://www.googleapis.com/calendar/v3';
      default:
        throw new Error(`Unknown service type: ${serviceType}`);
    }
  }

  /**
   * Make an authenticated API request
   */
  protected async makeRequest<T>(
    path: string,
    options: {
      method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
      body?: Record<string, unknown>;
      queryParams?: Record<string, string>;
      userId?: string;
      maxRetries?: number;
    } = {}
  ): Promise<GoogleApiResponse<T>> {
    const {
      method = 'GET',
      body,
      queryParams,
      userId,
      maxRetries
    } = options;

    // Get access token
    let accessToken: string;
    if (userId) {
      accessToken = await this.tokenManager.getAccessToken(userId, this.serviceType);
    } else {
      throw new GoogleApiErrorClass(
        'User ID is required for authenticated requests',
        GoogleApiErrorType.AUTH_ERROR
      );
    }

    // Build URL
    const url = this.buildUrl(path, queryParams);

    // Build headers
    const headers: Record<string, string> = {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    };

    // Build request options
    const fetchOptions: RequestInit = {
      method,
      headers
    };

    if (body && method !== 'GET') {
      fetchOptions.body = JSON.stringify(body);
    }

    // Execute with rate limiting and retry
    return this.rateLimiter.executeWithRetry(async () => {
      const startTime = Date.now();
      
      try {
        this.logger.debug(`Making ${method} request to ${path}`, {
          serviceType: this.serviceType,
          userId
        });

        const response = await fetch(url, fetchOptions);
        const duration = Date.now() - startTime;

        // Handle rate limiting headers
        const retryAfter = response.headers.get('Retry-After');
        const quotaRemaining = response.headers.get('X-Quota-Remaining');
        const quotaLimit = response.headers.get('X-Quota-Limit');

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw handleGoogleError(errorData, {
            statusCode: response.status,
            retryAfter: retryAfter ? parseInt(retryAfter, 10) : undefined,
            requestId: response.headers.get('X-Request-Id') || undefined
          });
        }

        const data = await response.json();

        this.logger.debug(`Request completed successfully`, {
          serviceType: this.serviceType,
          path,
          duration,
          quotaRemaining
        });

        return {
          data: data as T,
          headers: Object.fromEntries(response.headers.entries()),
          requestId: response.headers.get('X-Request-Id') || undefined,
          quotaRemaining: quotaRemaining ? parseInt(quotaRemaining, 10) : undefined,
          quotaLimit: quotaLimit ? parseInt(quotaLimit, 10) : undefined
        };
      } catch (error) {
        if (error instanceof GoogleApiErrorClass) {
          throw error;
        }
        
        this.logger.error(`Request failed`, {
          serviceType: this.serviceType,
          path,
          error: error instanceof Error ? error.message : String(error)
        });
        
        throw new GoogleApiErrorClass(
          `Request failed: ${error instanceof Error ? error.message : String(error)}`,
          GoogleApiErrorType.NETWORK_ERROR,
          { cause: error instanceof Error ? error : undefined }
        );
      }
    }, maxRetries);
  }

  /**
   * Build URL with query parameters
   */
  private buildUrl(path: string, queryParams?: Record<string, string>): string {
    const url = new URL(`${this.baseUrl}${path}`);
    
    if (queryParams) {
      Object.entries(queryParams).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          url.searchParams.append(key, value);
        }
      });
    }

    return url.toString();
  }

  /**
   * Get rate limiter stats
   */
  getRateLimiterStats() {
    return this.rateLimiter.getStats();
  }

  /**
   * Reset rate limiter
   */
  resetRateLimiter() {
    this.rateLimiter.reset();
  }
}
