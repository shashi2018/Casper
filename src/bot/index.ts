/**
 * Casper Telegram Bot - Main Entry Point
 * 
 * Initializes and starts the Telegram bot framework.
 * 
 * @module @casper/bot
 */

import { createFirestoreClient } from './database/firestore';
import { FirestoreSessionStorage } from './session/storage';
import { SessionManager } from './session/manager';
import { CommandRouter } from './commands/router';
import { registerDefaultCommands } from './commands/handlers/defaults';
import { registerFinancialCommands } from './commands/handlers/financial';
import { registerFeatureCommands } from './commands/handlers/features';
import { WebhookHandler } from './webhook/handler';
import { createServer, startServer } from './server';
import { getLogger, logInfo, logError } from './utils/logger';
import { loadSecret } from './utils/load-secret';
import { BotConfig } from './types/telegram';
import TelegramBot from 'node-telegram-bot-api';
import { setBotInstance } from '../autonomy/proposeAction';

/**
 * Create bot configuration, loading secrets from Secret Manager.
 */
async function createBotConfig(): Promise<BotConfig> {
  const botToken = await loadSecret('TELEGRAM_BOT_TOKEN');
  const webhookUrl = process.env.WEBHOOK_URL || '';
  const webhookPath = process.env.WEBHOOK_PATH || '/webhook';
  const projectId = process.env.GOOGLE_CLOUD_PROJECT || '';
  const environment = process.env.NODE_ENV || 'production';
  const adminUserIds = (process.env.ADMIN_USER_IDS || '').split(',').filter(Boolean);

  if (!projectId) {
    throw new Error('GOOGLE_CLOUD_PROJECT environment variable is required');
  }

  return {
    botToken,
    webhookUrl,
    webhookPath,
    port: parseInt(process.env.PORT || '8080', 10),
    host: '0.0.0.0',
    environment,
    adminUserIds,
    rateLimit: {
      default: {
        maxRequests: parseInt(process.env.RATE_LIMIT_DEFAULT || '30', 10),
        windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
        message: 'Too many requests. Please try again later.',
        statusCode: 429,
        trustProxy: true
      },
      admin: {
        maxRequests: parseInt(process.env.RATE_LIMIT_ADMIN || '100', 10),
        windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
        message: 'Too many requests. Please try again later.',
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
    },
    session: {
      timeoutMs: parseInt(process.env.SESSION_TIMEOUT_MS || '1800000', 10),
      maxDataSize: parseInt(process.env.SESSION_MAX_DATA_SIZE || '10240', 10),
      cleanupIntervalMs: parseInt(process.env.SESSION_CLEANUP_INTERVAL_MS || '300000', 10)
    },
    firestore: {
      projectId,
      databaseId: process.env.FIRESTORE_DATABASE_ID || '(default)',
      ignoreUndefinedProperties: true
    },
    debugLogging: process.env.DEBUG_LOGGING === 'true'
  };
}

/**
 * Initialize and start the bot
 */
export async function startBot(): Promise<void> {
  const logger = getLogger();
  const config = await createBotConfig();

  try {
    logger.info('Starting Casper Telegram Bot...');

    // Initialize Firestore
    const firestore = createFirestoreClient(config.firestore);
    logger.info('Firestore client initialized');

    // Initialize session storage and manager
    const sessionStorage = new FirestoreSessionStorage(firestore);
    const sessionManager = new SessionManager(sessionStorage, config.session);
    await sessionManager.initialize();
    logger.info('Session manager initialized');

    // Initialize command router
    const commandRouter = new CommandRouter(config.adminUserIds);
    registerDefaultCommands(commandRouter);
    registerFinancialCommands(commandRouter, firestore);
    registerFeatureCommands(commandRouter, firestore);
    logger.info('Command router initialized with all commands');

    // Initialize webhook handler
    const webhookHandler = new WebhookHandler(
      {
        botToken: config.botToken,
        adminUserIds: config.adminUserIds
      },
      commandRouter,
      sessionManager,
      firestore
    );
    logger.info('Webhook handler initialized');

    // Wire bot instance for autonomy push proposals
    const proactiveBot = new TelegramBot(config.botToken, { polling: false });
    setBotInstance(proactiveBot);
    logger.info('Autonomy bot instance registered');

    // Create and start Express server (pass Firestore for Plaid Link routes)
    const app = await createServer(webhookHandler, config, firestore);
    await startServer(app, config, firestore);

    logger.info('Casper Telegram Bot started successfully');
  } catch (error) {
    logError('Failed to start bot', error);
    process.exit(1);
  }
}

// Start the bot when running directly
if (require.main === module) {
  startBot();
}

export {
  createBotConfig,
  createFirestoreClient,
  FirestoreSessionStorage,
  SessionManager,
  CommandRouter,
  WebhookHandler,
  createServer,
  startServer
};
