/**
 * Casper API Gateway - Rate Limiter Middleware
 * 
 * Enhanced rate limiting middleware with support for IP, user, and API key
 * based rate limiting with configurable windows and limits.
 * 
 * @module @casper/api/middleware/rate-limiter
 */

import { RateLimitConfig, RateLimitStatus, DEFAULT_RATE_LIMIT_CONFIG } from '../../api/types';

/**
 * Rate limit entry
 */
interface RateLimitEntry {
  count: number;
  resetAt: Date;
}

/**
 * Rate Limiter Middleware
 */
export class RateLimiter {
  private readonly config: RateLimitConfig;
  private readonly limits: Map<string, RateLimitEntry> = new Map();
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(config?: Partial<RateLimitConfig>) {
    this.config = { ...DEFAULT_RATE_LIMIT_CONFIG, ...config };
  }

  /**
   * Initialize the rate limiter
   */
  initialize(): void {
    this.startCleanup();
  }

  /**
   * Stop the rate limiter
   */
  stop(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  /**
   * Check if request is allowed
   * 
   * @param key - Rate limit key (IP, user ID, or API key)
   * @returns Rate limit status and whether request is allowed
   */
  checkLimit(key: string): { allowed: boolean; status: RateLimitStatus } {
    if (!this.config.enabled) {
      return {
        allowed: true,
        status: { current: 0, limit: this.config.maxRequests, resetAt: new Date(), remaining: this.config.maxRequests }
      };
    }

    const now = new Date();
    let entry = this.limits.get(key);

    // Create or reset entry if window expired
    if (!entry || now >= entry.resetAt) {
      entry = {
        count: 0,
        resetAt: new Date(now.getTime() + this.config.windowMs)
      };
      this.limits.set(key, entry);
    }

    entry.count++;

    const status: RateLimitStatus = {
      current: entry.count,
      limit: this.config.maxRequests,
      resetAt: entry.resetAt,
      remaining: Math.max(0, this.config.maxRequests - entry.count)
    };

    return {
      allowed: entry.count <= this.config.maxRequests,
      status
    };
  }

  /**
   * Get rate limit key for request
   * 
   * @param ip - Client IP
   * @param userId - User ID (optional)
   * @param apiKey - API key (optional)
   */
  getKey(ip: string, userId?: string, apiKey?: string): string {
    if (this.config.byApiKey && apiKey) {
      return `apikey:${apiKey}`;
    }
    if (this.config.byUser && userId) {
      return `user:${userId}`;
    }
    if (this.config.byIp) {
      return `ip:${ip}`;
    }
    return `default`;
  }

  /**
   * Start cleanup interval
   */
  private startCleanup(): void {
    this.cleanupInterval = setInterval(() => {
      const now = new Date();
      for (const [key, entry] of this.limits.entries()) {
        if (now >= entry.resetAt) {
          this.limits.delete(key);
        }
      }
    }, Math.min(this.config.windowMs, 60000));
  }

  /**
   * Reset limit for key
   * 
   * @param key - Rate limit key
   */
  resetLimit(key: string): void {
    this.limits.delete(key);
  }

  /**
   * Get limiter statistics
   */
  getStats(): {
    totalKeys: number;
    enabled: boolean;
  } {
    return {
      totalKeys: this.limits.size,
      enabled: this.config.enabled
    };
  }
}

/**
 * Factory function to create a rate limiter
 * 
 * @param config - Rate limiter configuration
 * @returns Rate limiter instance
 */
export function createRateLimiter(config?: Partial<RateLimitConfig>): RateLimiter {
  return new RateLimiter(config);
}

export default RateLimiter;
