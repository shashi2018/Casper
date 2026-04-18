/**
 * Casper Telegram Bot - Firestore Database Client
 * 
 * Configures and manages Google Cloud Firestore client for the bot.
 * 
 * @module @casper/bot/database/firestore
 */

import { Firestore } from '@google-cloud/firestore';
import { FirestoreConfig } from '../types/telegram';
import { getLogger } from '../utils/logger';

/**
 * Default Firestore configuration
 */
const defaultFirestoreConfig: FirestoreConfig = {
  projectId: process.env.GOOGLE_CLOUD_PROJECT || '',
  databaseId: process.env.FIRESTORE_DATABASE_ID || '(default)',
  ignoreUndefinedProperties: true
};

/**
 * Create and configure Firestore client
 */
export function createFirestoreClient(config: Partial<FirestoreConfig> = {}): Firestore {
  const finalConfig = { ...defaultFirestoreConfig, ...config };

  if (!finalConfig.projectId) {
    throw new Error('GOOGLE_CLOUD_PROJECT environment variable is required');
  }

  getLogger().info('Creating Firestore client', {
    projectId: finalConfig.projectId,
    databaseId: finalConfig.databaseId
  });

  const firestore = new Firestore({
    projectId: finalConfig.projectId,
    databaseId: finalConfig.databaseId,
    ignoreUndefinedProperties: finalConfig.ignoreUndefinedProperties
  });

  return firestore;
}

/**
 * Collection names for the bot
 */
export const Collections = {
  USERS: 'users',
  SESSIONS: 'bot_sessions',
  MESSAGES: 'messages',
  COMMANDS: 'commands',
  ANALYTICS: 'analytics'
} as const;

/**
 * User document interface
 */
export interface UserDocument {
  /** Telegram user ID */
  telegramId: string;
  /** User first name */
  firstName: string;
  /** User last name */
  lastName?: string;
  /** Username */
  username?: string;
  /** Language code */
  languageCode?: string;
  /** User creation timestamp */
  createdAt: Date;
  /** Last activity timestamp */
  lastActivity: Date;
  /** User preferences */
  preferences: Record<string, unknown>;
  /** Whether user is blocked */
  isBlocked: boolean;
}

/**
 * Message document interface
 */
export interface MessageDocument {
  /** Message ID */
  messageId: string;
  /** User ID */
  userId: string;
  /** Chat ID */
  chatId: string;
  /** Message text */
  text?: string;
  /** Message type */
  type: 'text' | 'command' | 'callback' | 'system';
  /** Timestamp */
  timestamp: Date;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
}

export default {
  createFirestoreClient,
  Collections
};
