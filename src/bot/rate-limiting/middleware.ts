/**
 * Casper Telegram Bot - Rate Limiting Middleware
 * 
 * Express.js middleware for rate limiting with user-based and IP-based support.
 * 
 * @module @casper/bot/rate-limiting/middleware
 */

import { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { RateLimitConfig, UserRateLimitConfig } from '../types/telegram';
import { defaultRateLimits, isAdmin } from './config';
import { BotError, BotErrorType } from '../utils/errors';

/**
 * In-memory store for rate limiting (for Cloud Run, use Redis/Memorystore in production)
 */
class MemoryStore {
  private hits: Map<string, { count: number; resetTime: number }> = new Map();
  private windowMs: number;

  constructor(windowMs: number) {
    this.windowMs = windowMs;
  }

  async increment(key: string): Promise<{ totalHits: number; timeToReset: number }> {
    const now = Date.now();
    const existing = this.hits.get(key);

    if (!existing || now > existing.resetTime) {
      this.hits.set(key, { count: 1, resetTime: now + this.windowMs });
      return { totalHits: 1, timeToReset: this.windowMs };
    }

    existing.count++;
    return { totalHits: existing.count, timeToReset: existing.resetTime - now };
  }

  async decrement(key: string): Promise<void> {
    const existing = this.hits.get(key);
    if (existing && existing.count > 0) {
      existing.count--;
    }
  }

  async resetKey(key: string): Promise<void> {
    this.hits.delete(key);
  }
}

/**
 * Create rate limiting middleware for a specific configuration
 */
export function createRateLimiter(config: RateLimitConfig) {
  return rateLimit({
    windowMs: config.windowMs,
    max: config.maxRequests,
    message: { error: config.message || 'Too many requests' },
    statusCode: config.statusCode || 429,
    standardHeaders: true,
    legacyHeaders: false,
    trustProxy: config.trustProxy ?? true,
    skip: config.skip,
    store: new MemoryStore(config.windowMs)
  });
}

/**
 * Create user-aware rate limiting middleware
 * Uses user ID from request body for user-based rate limiting
 */
export function createUserRateLimiter(configs: UserRateLimitConfig, adminUserIds: string[]) {
  // Create limiters for each tier
  const defaultLimiter = createRateLimiter(configs.default);
  const adminLimiter = createRateLimiter(configs.admin);

  return (req: Request, res: Response, next: NextFunction): void => {
    // Extract user ID from request body (Telegram webhook payload)
    const userId = req.body?.message?.from?.id?.toString() || 
                   req.body?.callback_query?.from?.id?.toString() ||
                   req.ip || 'unknown';

    // Check if user is admin
    const userIsAdmin = isAdmin(userId, adminUserIds);

    // Select appropriate limiter
    const limiter = userIsAdmin ? adminLimiter : defaultLimiter;

    // Apply the limiter
    limiter(req, res, next);
  };
}

/**
 * Create webhook-specific rate limiter
 */
export function createWebhookRateLimiter(config: RateLimitConfig) {
  return createRateLimiter(config);
}

/**
 * Rate limit status endpoint response
 */
export interface RateLimitStatus {
  remaining: number;
  limit: number;
  reset: number;
}

/**
 * Get current rate limit status for a user
 */
export function getRateLimitStatus(req: Request): RateLimitStatus | undefined {
  const remaining = req.headers['x-ratelimit-remaining'];
  const limit = req.headers['x-ratelimit-limit'];
  const reset = req.headers['x-ratelimit-reset'];

  if (remaining && limit && reset) {
    return {
      remaining: parseInt(remaining as string, 10),
      limit: parseInt(limit as string, 10),
      reset: parseInt(reset as string, 10)
    };
  }

  return undefined;
}

export default {
  createRateLimiter,
  createUserRateLimiter,
  createWebhookRateLimiter,
  getRateLimitStatus
};
