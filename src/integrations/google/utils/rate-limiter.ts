/**
 * Casper Google Integration - Rate Limiter
 * 
 * Implements rate limiting with exponential backoff, retry mechanisms,
 * and quota tracking for Google API requests.
 * 
 * @module @casper/integrations/google/utils/rate-limiter
 */

import { RateLimiterConfig, GoogleApiErrorClass, GoogleApiErrorType } from '../types';
import { isRetryableError, getRetryDelay } from '../utils/error-handler';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Rate limiter statistics
 */
export interface RateLimiterStats {
  /** Total requests made */
  totalRequests: number;
  /** Successful requests */
  successfulRequests: number;
  /** Failed requests */
  failedRequests: number;
  /** Rate limited requests */
  rateLimitedRequests: number;
  /** Total retries */
  totalRetries: number;
  /** Current window start */
  windowStart: number;
  /** Requests in current window */
  requestsInWindow: number;
}

/**
 * Rate Limiter with exponential backoff and retry
 * 
 * Manages API request rate limits and implements retry logic
 * for transient failures.
 */
export class RateLimiter {
  private config: RateLimiterConfig;
  private logger = getLogger();
  
  // Request tracking
  private requestTimestamps: number[] = [];
  private stats: RateLimiterStats = {
    totalRequests: 0,
    successfulRequests: 0,
    failedRequests: 0,
    rateLimitedRequests: 0,
    totalRetries: 0,
    windowStart: Date.now(),
    requestsInWindow: 0
  };

  constructor(config: RateLimiterConfig) {
    this.config = config;
  }

  /**
   * Execute a function with rate limiting and retry
   */
  async executeWithRetry<T>(
    fn: () => Promise<T>,
    maxRetries?: number
  ): Promise<T> {
    const retries = maxRetries ?? this.config.maxRetries;
    let lastError: GoogleApiErrorClass | null = null;

    for (let attempt = 0; attempt <= retries; attempt++) {
      // Check rate limit before making request
      await this.waitForRateLimit();

      try {
        this.stats.totalRequests++;
        this.stats.requestsInWindow++;
        this.requestTimestamps.push(Date.now());

        const result = await fn();
        
        this.stats.successfulRequests++;
        return result;
      } catch (error) {
        // Check if it's a Google API error
        if (!(error instanceof GoogleApiErrorClass)) {
          this.stats.failedRequests++;
          throw error;
        }

        lastError = error;
        this.stats.failedRequests++;

        // Check if error is retryable
        if (!isRetryableError(error)) {
          this.logger.debug('Non-retryable error, not retrying', {
            errorType: error.type,
            attempt
          });
          throw error;
        }

        // Track rate limited requests
        if (error.type === GoogleApiErrorType.RATE_LIMIT_EXCEEDED || 
            error.type === GoogleApiErrorType.QUOTA_EXCEEDED) {
          this.stats.rateLimitedRequests++;
        }

        // Check if we have retries left
        if (attempt >= retries) {
          this.logger.warn('Max retries exceeded', {
            maxRetries: retries,
            errorType: error.type,
            attempt
          });
          throw error;
        }

        // Calculate delay
        const delay = getRetryDelay(error, attempt, this.config.backoffBaseMs, this.config.backoffMaxMs);
        
        this.stats.totalRetries++;
        this.logger.info(`Retrying request after ${delay}ms`, {
          attempt: attempt + 1,
          maxRetries: retries,
          errorType: error.type,
          delay
        });

        // Wait before retry
        await this.sleep(delay);
      }
    }

    // This should never be reached, but TypeScript needs it
    throw lastError || new Error('Unexpected error in rate limiter');
  }

  /**
   * Wait if rate limit is reached
   */
  private async waitForRateLimit(): Promise<void> {
    const now = Date.now();
    
    // Clean old timestamps outside the window
    this.requestTimestamps = this.requestTimestamps.filter(
      ts => ts > now - this.config.windowMs
    );

    // Check if we're at the limit
    if (this.requestTimestamps.length >= this.config.maxRequests) {
      // Calculate wait time
      const oldestTimestamp = this.requestTimestamps[0];
      const waitTime = oldestTimestamp + this.config.windowMs - now;

      if (waitTime > 0) {
        this.logger.debug('Rate limit reached, waiting', {
          waitTime,
          requestsInWindow: this.requestTimestamps.length,
          maxRequests: this.config.maxRequests
        });

        await this.sleep(waitTime);
        
        // Clean timestamps again after waiting
        const newNow = Date.now();
        this.requestTimestamps = this.requestTimestamps.filter(
          ts => ts > newNow - this.config.windowMs
        );
      }
    }
  }

  /**
   * Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get current rate limiter statistics
   */
  getStats(): RateLimiterStats {
    return { ...this.stats };
  }

  /**
   * Reset rate limiter and statistics
   */
  reset(): void {
    this.requestTimestamps = [];
    this.stats = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      rateLimitedRequests: 0,
      totalRetries: 0,
      windowStart: Date.now(),
      requestsInWindow: 0
    };
  }

  /**
   * Get current requests in window
   */
  getRequestsInWindow(): number {
    const now = Date.now();
    return this.requestTimestamps.filter(
      ts => ts > now - this.config.windowMs
    ).length;
  }

  /**
   * Check if rate limit is currently exceeded
   */
  isRateLimited(): boolean {
    return this.getRequestsInWindow() >= this.config.maxRequests;
  }

  /**
   * Get time until next request can be made
   */
  getTimeUntilAvailable(): number {
    if (!this.isRateLimited()) return 0;
    
    const now = Date.now();
    const oldestTimestamp = this.requestTimestamps[0];
    return Math.max(0, oldestTimestamp + this.config.windowMs - now);
  }
}
