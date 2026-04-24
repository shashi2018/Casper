/**
 * Casper Telegram Bot - Webhook Middleware
 * 
 * Express.js middleware for webhook endpoint handling.
 * 
 * @module @casper/bot/webhook/middleware
 */

import { Request, Response, NextFunction } from 'express';
import { WebhookHandler } from './handler';
import { validateWebhookRequest, validateSecretToken, isTelegramIP } from './validator';
import { getLogger, logError, logDebug, logWarn } from '../utils/logger';
import { BotError } from '../utils/errors';

/**
 * Webhook middleware configuration
 */
export interface WebhookMiddlewareConfig {
  /** Webhook path */
  path: string;
  /** Secret token for validation (optional) */
  secretToken?: string;
  /** Whether to validate Telegram IP */
  validateIP: boolean;
}

/**
 * Default middleware configuration
 */
const defaultConfig: WebhookMiddlewareConfig = {
  path: '/webhook',
  validateIP: false
};

/**
 * Create webhook middleware
 */
export function createWebhookMiddleware(
  webhookHandler: WebhookHandler,
  config: Partial<WebhookMiddlewareConfig> = {}
) {
  const finalConfig = { ...defaultConfig, ...config };
  const logger = getLogger();

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    // Only handle POST requests to webhook path
    if (req.method !== 'POST' || req.path !== finalConfig.path) {
      return next();
    }

    try {
      // Validate secret token if configured
      const receivedToken = req.headers['x-telegram-bot-api-secret-token'] as string | undefined;
      if (finalConfig.secretToken && !validateSecretToken(receivedToken, finalConfig.secretToken)) {
        logWarn('Invalid secret token in webhook request');
        res.status(403).json({ error: 'Forbidden' });
        return;
      }

      // Validate IP if enabled
      if (finalConfig.validateIP) {
        const clientIP = req.ip || req.connection.remoteAddress || '';
        if (!isTelegramIP(clientIP.replace('::ffff:', ''))) {
          logWarn(`Request from non-Telegram IP: ${clientIP}`);
          res.status(403).json({ error: 'Forbidden' });
          return;
        }
      }

      // Validate webhook payload
      const validation = validateWebhookRequest(req.body);
      if (!validation.isValid) {
        logWarn(`Invalid webhook payload: ${validation.error}`);
        res.status(400).json({ error: validation.error });
        return;
      }

      // Acknowledge immediately — Telegram requires 200 within 5s.
      // Processing runs in the background; errors are logged, not surfaced to Telegram.
      res.status(200).json({ ok: true });
      webhookHandler.processUpdate(req.body).catch((error: Error) => {
        logError('Webhook processing failed', error);
      });
    } catch (error) {
      logError('Webhook middleware error', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  };
}

/**
 * Create health check endpoint
 */
export function createHealthCheck() {
  return (req: Request, res: Response): void => {
    res.status(200).json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime()
    });
  };
}

export default {
  createWebhookMiddleware,
  createHealthCheck
};
