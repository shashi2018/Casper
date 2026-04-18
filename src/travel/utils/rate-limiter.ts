/**
 * Casper Travel & Immigration Intelligence System - Rate Limiter
 * 
 * Implements rate limiting for external API calls with exponential backoff.
 * 
 * @module @casper/travel/utils/rate-limiter
 */

import { RateLimitConfig } from '../types';

/**
 * Rate limiter for API calls
 */
export class RateLimiter {
  private requestTimestamps: number[] = [];
  private config: RateLimitConfig;
  private isBackoff: boolean = false;

  constructor(config: RateLimitConfig) {
    this.config = config;
  }

  /**
   * Update rate limit configuration
   */
  updateConfig(config: Partial<RateLimitConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Check if a request can be made
   */
  async canMakeRequest(): Promise<boolean> {
    if (this.isBackoff) {
      return false;
    }

    const now = Date.now();
    const oneMinuteAgo = now - 60 * 1000;
    const oneHourAgo = now - 60 * 60 * 1000;
    const oneDayAgo = now - 24 * 60 * 60 * 1000;

    // Clean old timestamps
    this.requestTimestamps = this.requestTimestamps.filter(ts => ts > oneDayAgo);

    const requestsLastMinute = this.requestTimestamps.filter(ts => ts > oneMinuteAgo).length;
    const requestsLastHour = this.requestTimestamps.filter(ts => ts > oneHourAgo).length;
    const requestsLastDay = this.requestTimestamps.length;

    return (
      requestsLastMinute < this.config.requestsPerMinute &&
      requestsLastHour < this.config.requestsPerHour &&
      requestsLastDay < this.config.requestsPerDay
    );
  }

  /**
   * Record a request
   */
  recordRequest(): void {
    this.requestTimestamps.push(Date.now());
  }

  /**
   * Wait until a request can be made
   */
  async waitForAvailability(): Promise<void> {
    let attempts = 0;
    const maxAttempts = 100;

    while (attempts < maxAttempts) {
      if (await this.canMakeRequest()) {
        return;
      }

      const backoffTime = Math.min(
        this.config.initialDelayMs * Math.pow(this.config.backoffMultiplier, attempts),
        this.config.maxBackoffMs
      );

      await this.sleep(backoffTime);
      attempts++;
    }

    throw new Error('Rate limit wait timeout exceeded');
  }

  /**
   * Enter backoff mode
   */
  enterBackoff(): void {
    this.isBackoff = true;
  }

  /**
   * Exit backoff mode
   */
  exitBackoff(): void {
    this.isBackoff = false;
  }

  /**
   * Get current rate limit status
   */
  getStatus(): {
    requestsLastMinute: number;
    requestsLastHour: number;
    requestsLastDay: number;
    isBackoff: boolean;
  } {
    const now = Date.now();
    const oneMinuteAgo = now - 60 * 1000;
    const oneHourAgo = now - 60 * 60 * 1000;
    const oneDayAgo = now - 24 * 60 * 60 * 1000;

    return {
      requestsLastMinute: this.requestTimestamps.filter(ts => ts > oneMinuteAgo).length,
      requestsLastHour: this.requestTimestamps.filter(ts => ts > oneHourAgo).length,
      requestsLastDay: this.requestTimestamps.filter(ts => ts > oneDayAgo).length,
      isBackoff: this.isBackoff
    };
  }

  /**
   * Reset rate limiter
   */
  reset(): void {
    this.requestTimestamps = [];
    this.isBackoff = false;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise<void>(resolve => {
      const timer = setTimeout(() => {
        clearTimeout(timer);
        resolve();
      }, ms);
    });
  }
}

/**
 * Create a rate limiter instance
 */
export function createRateLimiter(config: RateLimitConfig): RateLimiter {
  return new RateLimiter(config);
}

export default RateLimiter;
