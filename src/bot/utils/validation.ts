/**
 * Casper Telegram Bot - Validation Utilities
 * 
 * Input validation and sanitization utilities using Zod.
 * 
 * @module @casper/bot/utils/validation
 */

import { z } from 'zod';

/**
 * Validate and sanitize a Telegram user ID
 */
export const userIdSchema = z.string().regex(/^\d+$/, 'User ID must be a numeric string');

/**
 * Validate and sanitize a chat ID
 */
export const chatIdSchema = z.string().regex(/^-?\d+$/, 'Chat ID must be a numeric string');

/**
 * Validate and sanitize a message text
 */
export const messageTextSchema = z.string().max(4096, 'Message text cannot exceed 4096 characters');

/**
 * Validate and sanitize a command string
 */
export const commandSchema = z.string().regex(/^[a-zA-Z0-9_]+$/, 'Command must contain only letters, numbers, and underscores');

/**
 * Validate and sanitize callback data
 */
export const callbackDataSchema = z.string().max(64, 'Callback data cannot exceed 64 bytes');

/**
 * Validate session data size
 */
export function validateSessionDataSize(data: Record<string, unknown>, maxSize: number): boolean {
  const size = new TextEncoder().encode(JSON.stringify(data)).length;
  return size <= maxSize;
}

/**
 * Sanitize message text to prevent XSS
 */
export function sanitizeMessageText(text: string): string {
  return text
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"')
    .replace(/'/g, '&#x27;');
}

/**
 * Validate a Telegram webhook payload
 */
export function validateWebhookPayload(payload: unknown): z.SafeParseReturnType<unknown, Record<string, unknown>> {
  const schema = z.object({
    update_id: z.number(),
  }).passthrough();

  return schema.safeParse(payload);
}

/**
 * Validate command arguments
 */
export function validateCommandArgs(args: string[], maxArgs: number = 10): boolean {
  return args.length <= maxArgs;
}

/**
 * Validate URL format
 */
export function isValidUrl(url: string): boolean {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

/**
 * Validate environment variable is set
 */
export function requireEnvVar(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Required environment variable ${name} is not set`);
  }
  return value;
}

/**
 * Parse and validate bot configuration from environment
 */
export function validateBotConfig(): Record<string, string> {
  return {
    botToken: requireEnvVar('TELEGRAM_BOT_TOKEN'),
    webhookUrl: requireEnvVar('WEBHOOK_URL'),
    webhookPath: process.env.WEBHOOK_PATH || '/webhook',
    projectId: requireEnvVar('GOOGLE_CLOUD_PROJECT'),
    environment: process.env.NODE_ENV || 'production',
    adminUserIds: process.env.ADMIN_USER_IDS || '',
  };
}

export default {
  userIdSchema,
  chatIdSchema,
  messageTextSchema,
  commandSchema,
  callbackDataSchema,
  validateSessionDataSize,
  sanitizeMessageText,
  validateWebhookPayload,
  validateCommandArgs,
  isValidUrl,
  requireEnvVar,
  validateBotConfig
};
