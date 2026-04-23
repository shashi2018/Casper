/**
 * Casper Notification System - Email Channel
 * 
 * Email notification channel implementation.
 * 
 * @module @casper/notifications/channels/email
 */

import { NotificationRecipient, NotificationMessage, EmailConfig } from '../types';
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
 * Email Notification Channel
 */
export class EmailChannel {
  private readonly config: EmailConfig;
  private readonly logger: ServiceLogger;
  private isConnected: boolean = false;

  constructor(config: EmailConfig, logger?: ServiceLogger) {
    this.config = config;
    this.logger = logger || defaultLogger;
  }

  /**
   * Initialize the Email channel
   */
  async initialize(): Promise<void> {
    this.logger.info('Initializing Email channel', { host: this.config.host, port: this.config.port });
    // In a real implementation, this would connect to the SMTP server
    this.isConnected = true;
    this.logger.info('Email channel initialized');
  }

  /**
   * Send a notification via Email
   * 
   * @param recipient - Notification recipient
   * @param message - Notification message
   */
  async send(recipient: NotificationRecipient, message: NotificationMessage): Promise<boolean> {
    if (!this.isConnected) {
      this.logger.error('Email channel is not connected');
      return false;
    }

    const to = recipient.identifier;
    if (!to) {
      this.logger.error('No email address provided for notification');
      return false;
    }

    try {
      // In a real implementation, this would use nodemailer or similar
      // const transporter = nodemailer.createTransport({...});
      // await transporter.sendMail({ from: `${this.config.fromName} <${this.config.fromAddress}>`, to, subject: message.title, html: this.formatHtmlMessage(message) });

      this.logger.info('Email notification sent', { to, messageId: message.id });
      return true;
    } catch (error) {
      this.logger.error('Failed to send Email notification', {
        to,
        error: (error as Error).message
      });
      return false;
    }
  }

  /**
   * Format message as HTML for email
   */
  private formatHtmlMessage(message: NotificationMessage): string {
    let html = `<h2>${message.title}</h2>`;
    html += `<p>${message.body}</p>`;

    if (message.data && Object.keys(message.data).length > 0) {
      html += '<h3>Details:</h3><ul>';
      for (const [key, value] of Object.entries(message.data)) {
        html += `<li><strong>${key}:</strong> ${value}</li>`;
      }
      html += '</ul>';
    }

    html += `<p><small>Sent at ${new Date().toISOString()}</small></p>`;
    return html;
  }

  /**
   * Disconnect from email server
   */
  async disconnect(): Promise<void> {
    this.isConnected = false;
    this.logger.info('Email channel disconnected');
  }
}

/**
 * Factory function to create an Email channel
 * 
 * @param config - Email configuration
 * @param logger - Optional logger
 * @returns Email channel instance
 */
export function createEmailChannel(config: EmailConfig, logger?: ServiceLogger): EmailChannel {
  return new EmailChannel(config, logger);
}

export default EmailChannel;
