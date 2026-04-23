/**
 * Casper Telegram Bot - Webhook Validator Tests
 * 
 * Unit tests for the webhook validator module.
 */

import { validateWebhookRequest, validateSecretToken, isTelegramIP } from '../../../src/bot/webhook/validator';

describe('Webhook Validator', () => {
  describe('validateWebhookRequest', () => {
    it('should validate a valid message update', () => {
      const body = {
        update_id: 12345,
        message: {
          message_id: 1,
          from: { id: 100, is_bot: false, first_name: 'Test' },
          chat: { id: 100, type: 'private' },
          date: Date.now(),
          text: '/start'
        }
      };

      const result = validateWebhookRequest(body);
      expect(result.isValid).toBe(true);
      expect(result.update).toBeDefined();
    });

    it('should validate a valid callback_query update', () => {
      const body = {
        update_id: 12345,
        callback_query: {
          id: 'abc123',
          from: { id: 100, is_bot: false, first_name: 'Test' },
          chat_instance: '123',
          data: 'action:help'
        }
      };

      const result = validateWebhookRequest(body);
      expect(result.isValid).toBe(true);
    });

    it('should reject missing update_id', () => {
      const body = { message: {} };
      const result = validateWebhookRequest(body);
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('update_id');
    });

    it('should reject non-number update_id', () => {
      const body = { update_id: 'abc' };
      const result = validateWebhookRequest(body);
      expect(result.isValid).toBe(false);
    });

    it('should reject empty body', () => {
      const result = validateWebhookRequest(null);
      expect(result.isValid).toBe(false);
    });

    it('should reject body with no update type', () => {
      const body = { update_id: 12345 };
      const result = validateWebhookRequest(body);
      expect(result.isValid).toBe(false);
    });
  });

  describe('validateSecretToken', () => {
    it('should return true when no expected token is configured', () => {
      expect(validateSecretToken('any', '')).toBe(true);
    });

    it('should return false when no token is received', () => {
      expect(validateSecretToken(undefined, 'secret')).toBe(false);
    });

    it('should return true for matching tokens', () => {
      expect(validateSecretToken('secret', 'secret')).toBe(true);
    });

    it('should return false for mismatched tokens', () => {
      expect(validateSecretToken('wrong', 'secret')).toBe(false);
    });
  });

  describe('isTelegramIP', () => {
    it('should return true for Telegram IP range 149.154.160.0/20', () => {
      expect(isTelegramIP('149.154.160.1')).toBe(true);
      expect(isTelegramIP('149.154.175.254')).toBe(true);
    });

    it('should return true for Telegram IP range 91.108.4.0/22', () => {
      expect(isTelegramIP('91.108.4.1')).toBe(true);
      expect(isTelegramIP('91.108.7.254')).toBe(true);
    });

    it('should return false for non-Telegram IPs', () => {
      expect(isTelegramIP('192.168.1.1')).toBe(false);
      expect(isTelegramIP('8.8.8.8')).toBe(false);
    });
  });
});