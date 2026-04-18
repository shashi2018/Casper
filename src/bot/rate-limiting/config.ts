/**
 * Casper Telegram Bot - Rate Limiting Configuration
 * 
 * Configurable rate limiting for the bot framework.
 * 
 * @module @casper/bot/rate-limiting/config
 */

import { RateLimitConfig, UserRateLimitConfig } from '../types/telegram';

/**
 * Default rate limit configuration
 */
export const defaultRateLimits: UserRateLimitConfig = {
  default: {
    maxRequests: 30,
    windowMs: 60 * 1000, // 1 minute
    message: 'Too many requests. Please try again later.',
    statusCode: 429,
    trustProxy: true
  },
  admin: {
    maxRequests: 100,
    windowMs: 60 * 1000, // 1 minute
    message: 'Too many requests. Please try again later.',
    statusCode: 429,
    trustProxy: true
  },
  webhook: {
    maxRequests: 1000,
    windowMs: 60 * 1000, // 1 minute
    message: 'Webhook rate limit exceeded.',
    statusCode: 429,
    trustProxy: true
  }
};

/**
 * Create rate limit configuration from environment variables
 */
export function createRateLimitConfig(): UserRateLimitConfig {
  return {
    default: {
      maxRequests: parseInt(process.env.RATE_LIMIT_DEFAULT || '30', 10),
      windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
      message: process.env.RATE_LIMIT_MESSAGE || 'Too many requests. Please try again later.',
      statusCode: 429,
      trustProxy: true
    },
    admin: {
      maxRequests: parseInt(process.env.RATE_LIMIT_ADMIN || '100', 10),
      windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
      message: process.env.RATE_LIMIT_MESSAGE || 'Too many requests. Please try again later.',
      statusCode: 429,
      trustProxy: true
    },
    webhook: {
      maxRequests: parseInt(process.env.RATE_LIMIT_WEBHOOK || '1000', 10),
      windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
      message: 'Webhook rate limit exceeded.',
      statusCode: 429,
      trustProxy: true
    }
  };
}

/**
 * Check if a user is an admin
 */
export function isAdmin(userId: string, adminUserIds: string[]): boolean {
  return adminUserIds.includes(userId);
}

export default {
  defaultRateLimits,
  createRateLimitConfig,
  isAdmin
};
