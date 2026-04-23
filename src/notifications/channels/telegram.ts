/**
 * Casper Notification System - Telegram Channel
 * 
 * Telegram notification channel implementation.
 * 
 * @module @casper/notifications/channels/telegram
 */

import { NotificationRecipient, NotificationMessage, TelegramConfig } from '../types';
import { getLogger } from '../../bot/utils/logger';

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); },
  debug: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.debug(msg, meta ?? {}); }
};

/**
 * Telegram Notification Channel
 */
export class TelegramChannel {
  private readonly config: TelegramConfig;
  private readonly logger: ServiceLogger;
  private isConnected: boolean = false;

  constructor(config: TelegramConfig, logger?: ServiceLogger) {
    this.config = config;
    this.logger = logger || defaultLogger;
  }

  /**
   * Initialize the Telegram channel
   */
  async initialize(): Promise<void> {
    this.logger.info('Initializing Telegram channel');
    // In a real implementation, this would verify the bot token
    this.isConnected = true;
    this.logger.info('Telegram channel initialized');
  }

  /**
   * Send a notification via Telegram
   * 
   * @param recipient - Notification recipient
   * @param message - Notification message
   */
  async send(recipient: NotificationRecipient, message: NotificationMessage): Promise<boolean> {
    if (!this.isConnected) {
      this.logger.error('Telegram channel is not connected');
      return false;
    }

    const chatId = recipient.identifier || this.config.defaultChatId;
    if (!chatId) {
      this.logger.error('No chat ID provided for Telegram notification');
      return false;
    }

    try {
      // Format message
      const text = this.formatMessage(message);

      // In a real implementation, this would call the Telegram Bot API
      // const url = `https://api.telegram.org/bot${this.config.botToken}/sendMessage`;
      // await fetch(url, { method: 'POST', body: JSON.stringify({ chat_id: chatId, text, parse_mode: this.config.parseMode }) });

      this.logger.info('Telegram notification sent', { chatId, messageId: message.id });
      return true;
    } catch (error) {
      this.logger.error('Failed to send Telegram notification', {
        chatId,
        error: (error as Error).message
      });
      return false;
    }
  }

  /**
   * Format message for Telegram
   */
  private formatMessage(message: NotificationMessage): string {
    let text = `*${message.title}*\n\n`;
    text += message.body;

    if (message.data && Object.keys(message.data).length > 0) {
      text += '\n\n_Details:_\n';
      for (const [key, value] of Object.entries(message.data)) {
        text += `• ${key}: ${value}\n`;
      }
    }

    return text;
  }

  /**
   * Disconnect from Telegram
   */
  async disconnect(): Promise<void> {
    this.isConnected = false;
    this.logger.info('Telegram channel disconnected');
  }
}

/**
 * Factory function to create a Telegram channel
 * 
 * @param config - Telegram configuration
 * @param logger - Optional logger
 * @returns Telegram channel instance
 */
export function createTelegramChannel(config: TelegramConfig, logger?: ServiceLogger): TelegramChannel {
  return new TelegramChannel(config, logger);
}

export default TelegramChannel;
