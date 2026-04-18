/**
 * Casper Telegram Bot - Webhook Validator
 * 
 * Validates incoming Telegram webhook requests.
 * 
 * @module @casper/bot/webhook/validator
 */

import { WebhookValidationResult, TelegramUpdate } from '../types/telegram';
import { BotError } from '../utils/errors';

/**
 * Validate incoming webhook request from Telegram
 */
export function validateWebhookRequest(body: unknown): WebhookValidationResult {
  // Check if body exists
  if (!body || typeof body !== 'object') {
    return {
      isValid: false,
      error: 'Invalid webhook payload: body is missing'
    };
  }

  const payload = body as Record<string, unknown>;

  // Check for update_id (required field)
  if (!('update_id' in payload)) {
    return {
      isValid: false,
      error: 'Invalid webhook payload: update_id is missing'
    };
  }

  // Validate update_id is a number
  if (typeof payload.update_id !== 'number') {
    return {
      isValid: false,
      error: 'Invalid webhook payload: update_id must be a number'
    };
  }

  // Check for at least one update type
  const updateTypes = ['message', 'edited_message', 'channel_post', 'edited_channel_post', 'callback_query'];
  const hasUpdateType = updateTypes.some(type => type in payload);

  if (!hasUpdateType) {
    return {
      isValid: false,
      error: 'Invalid webhook payload: no update type found'
    };
  }

  return {
    isValid: true,
    update: payload as unknown as TelegramUpdate
  };
}

/**
 * Validate webhook secret token (if configured)
 */
export function validateSecretToken(receivedToken: string | undefined, expectedToken: string): boolean {
  if (!expectedToken) {
    // If no secret token is configured, skip validation
    return true;
  }

  if (!receivedToken) {
    return false;
  }

  // Constant-time comparison to prevent timing attacks
  return constantTimeCompare(receivedToken, expectedToken);
}

/**
 * Constant-time string comparison to prevent timing attacks
 */
function constantTimeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }

  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }

  return result === 0;
}

/**
 * Validate IP address is from Telegram's IP range (optional)
 * Telegram IP ranges: 149.154.160.0/20, 91.108.4.0/22
 */
export function isTelegramIP(ip: string): boolean {
  const telegramRanges = [
    { start: '149.154.160.0', end: '149.154.175.255' },
    { start: '91.108.4.0', end: '91.108.7.255' }
  ];

  const ipNum = ipToNumber(ip);

  return telegramRanges.some(range => {
    const start = ipToNumber(range.start);
    const end = ipToNumber(range.end);
    return ipNum >= start && ipNum <= end;
  });
}

/**
 * Convert IP address to number for comparison
 */
function ipToNumber(ip: string): number {
  return ip.split('.').reduce((num, octet) => (num << 8) + parseInt(octet, 10), 0);
}

export default {
  validateWebhookRequest,
  validateSecretToken,
  isTelegramIP
};
