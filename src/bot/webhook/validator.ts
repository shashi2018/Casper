/**
 * Casper Telegram Bot - Webhook Validator
 *
 * Validates incoming Telegram webhook requests.
 *
 * @module @casper/bot/webhook/validator
 */

import { WebhookValidationResult, TelegramUpdate } from '../types/telegram';

/**
 * Validate incoming webhook request from Telegram
 */
export function validateWebhookRequest(body: unknown): WebhookValidationResult {
  if (!body || typeof body !== 'object') {
    return { isValid: false, error: 'Invalid webhook payload: body is missing' };
  }

  const payload = body as Record<string, unknown>;

  if (!('update_id' in payload)) {
    return { isValid: false, error: 'Invalid webhook payload: update_id is missing' };
  }

  if (typeof payload.update_id !== 'number') {
    return { isValid: false, error: 'Invalid webhook payload: update_id must be a number' };
  }

  const updateTypes = ['message', 'edited_message', 'channel_post', 'edited_channel_post', 'callback_query'];
  if (!updateTypes.some(type => type in payload)) {
    return { isValid: false, error: 'Invalid webhook payload: no update type found' };
  }

  return { isValid: true, update: payload as unknown as TelegramUpdate };
}

/**
 * Validate webhook secret token using constant-time comparison.
 */
export function validateSecretToken(receivedToken: string | undefined, expectedToken: string): boolean {
  if (!expectedToken) return true;
  if (!receivedToken) return false;

  if (receivedToken.length !== expectedToken.length) return false;
  let result = 0;
  for (let i = 0; i < receivedToken.length; i++) {
    result |= receivedToken.charCodeAt(i) ^ expectedToken.charCodeAt(i);
  }
  return result === 0;
}

// ---------------------------------------------------------------------------
// Telegram IP ranges (source: https://core.telegram.org/bots/webhooks)
// ---------------------------------------------------------------------------

const TELEGRAM_IPV4_CIDRS: Array<{ base: number; mask: number }> = [
  cidr4('149.154.160.0', 20),
  cidr4('91.108.4.0', 22)
];

const TELEGRAM_IPV6_CIDRS: Array<{ base: bigint; mask: bigint }> = [
  cidr6('2001:b28:f23d::', 48),
  cidr6('2001:67c:4e8::', 48),
  cidr6('2001:b28:f23f::', 48),
  cidr6('2001:b28:f23c::', 48)
];

function cidr4(addr: string, prefix: number): { base: number; mask: number } {
  const base = ip4ToInt(addr);
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  return { base: (base & mask) >>> 0, mask };
}

function cidr6(addr: string, prefix: number): { base: bigint; mask: bigint } {
  const base = ip6ToBigInt(addr);
  const mask = prefix === 0 ? 0n : (~0n << BigInt(128 - prefix));
  return { base: base & mask, mask };
}

function ip4ToInt(ip: string): number {
  return ip.split('.').reduce((n, octet) => (n << 8) + parseInt(octet, 10), 0) >>> 0;
}

function ip6ToBigInt(ip: string): bigint {
  const halves = ip.split('::');
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length > 1 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - left.length - right.length;
  const groups = [...left, ...Array(missing).fill('0'), ...right];
  return groups.reduce((n, g) => (n << 16n) + BigInt(parseInt(g || '0', 16)), 0n);
}

/**
 * Check whether an IP address belongs to a Telegram server.
 * Handles both IPv4 (e.g. "149.154.160.1") and IPv6 (e.g. "2001:b28:f23d::1"),
 * as well as IPv4-mapped IPv6 ("::ffff:149.154.160.1") which callers should
 * strip before passing in.
 */
export function isTelegramIP(ip: string): boolean {
  if (ip.includes(':')) {
    try {
      const n = ip6ToBigInt(ip);
      return TELEGRAM_IPV6_CIDRS.some(({ base, mask }) => (n & mask) === base);
    } catch {
      return false;
    }
  }
  try {
    const n = ip4ToInt(ip);
    return TELEGRAM_IPV4_CIDRS.some(({ base, mask }) => (n & mask) >>> 0 === base);
  } catch {
    return false;
  }
}

export default { validateWebhookRequest, validateSecretToken, isTelegramIP };
