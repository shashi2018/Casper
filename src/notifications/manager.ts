/**
 * Casper Notification System - Manager
 * 
 * Notification management system for creating, sending, and tracking
 * notifications across multiple channels.
 * 
 * @module @casper/notifications/manager
 */

import {
  Notification,
  NotificationMessage,
  NotificationRecipient,
  NotificationStatus,
  NotificationChannel,
  NotificationPriority,
  NotificationType,
  ChannelConfig,
  NotificationManagerConfig,
  DEFAULT_NOTIFICATION_MANAGER_CONFIG
} from './types';
import { getLogger } from '../bot/utils/logger';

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
 * Channel send function
 */
export type ChannelSendFn = (channel: NotificationChannel, recipient: NotificationRecipient, message: NotificationMessage) => Promise<boolean>;

/**
 * Notification Manager - Manages notification lifecycle
 */
export class NotificationManager {
  private readonly config: NotificationManagerConfig;
  private readonly logger: ServiceLogger;
  private readonly notifications: Map<string, Notification> = new Map();
  private readonly channelConfigs: Map<NotificationChannel, ChannelConfig> = new Map();
  private readonly userNotificationCounts: Map<string, number> = new Map();
  private readonly dedupCache: Map<string, Date> = new Map();
  private isRunning: boolean = false;
  private totalSent: number = 0;
  private totalFailed: number = 0;

  /**
   * Channel send function
   */
  private channelSendFn?: ChannelSendFn;

  constructor(config?: Partial<NotificationManagerConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_NOTIFICATION_MANAGER_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Initialize the notification manager
   */
  async initialize(): Promise<void> {
    this.logger.info('Initializing notification manager');
    this.isRunning = true;
  }

  /**
   * Stop the notification manager
   */
  async stop(): Promise<void> {
    this.isRunning = false;
    this.logger.info('Notification manager stopped');
  }

  /**
   * Register a channel configuration
   * 
   * @param channelConfig - Channel configuration
   */
  registerChannel(channelConfig: ChannelConfig): void {
    this.channelConfigs.set(channelConfig.type, channelConfig);
    this.logger.info('Channel registered', { channel: channelConfig.type });
  }

  /**
   * Set channel send function
   * 
   * @param fn - Channel send function
   */
  setChannelSendFn(fn: ChannelSendFn): void {
    this.channelSendFn = fn;
  }

  /**
   * Create and send a notification
   * 
   * @param message - Notification message
   * @param recipients - Notification recipients
   * @param channel - Notification channel
   */
  async sendNotification(
    message: NotificationMessage,
    recipients: NotificationRecipient[],
    channel: NotificationChannel
  ): Promise<Notification | null> {
    if (!this.config.enabled) {
      this.logger.warn('Notification manager is disabled');
      return null;
    }

    // Check channel is enabled
    const channelConfig = this.channelConfigs.get(channel);
    if (!channelConfig || !channelConfig.enabled) {
      this.logger.warn('Channel is not enabled', { channel });
      return null;
    }

    // Check user limits
    for (const recipient of recipients) {
      if (!this.checkUserLimit(recipient.userId)) {
        this.logger.warn('User notification limit reached', { userId: recipient.userId });
        return null;
      }
    }

    // Check deduplication
    if (this.config.enableDeduplication) {
      const dedupKey = this.generateDedupKey(message, recipients, channel);
      if (this.isDuplicate(dedupKey)) {
        this.logger.debug('Duplicate notification skipped', { dedupKey });
        return null;
      }
    }

    // Create notification
    const notification: Notification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      message,
      recipients,
      channel,
      status: NotificationStatus.PENDING,
      retryCount: 0,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    this.notifications.set(notification.id, notification);

    // Send notification
    await this.deliverNotification(notification);

    return notification;
  }

  /**
   * Deliver a notification
   */
  private async deliverNotification(notification: Notification): Promise<void> {
    if (!this.channelSendFn) {
      this.logger.error('No channel send function configured');
      notification.status = NotificationStatus.FAILED;
      notification.errorMessage = 'No channel send function configured';
      this.totalFailed++;
      return;
    }

    notification.status = NotificationStatus.SENDING;
    notification.updatedAt = new Date();

    try {
      let allSent = true;
      for (const recipient of notification.recipients) {
        const sent = await this.channelSendFn(notification.channel, recipient, notification.message);
        if (!sent) {
          allSent = false;
        }
      }

      if (allSent) {
        notification.status = NotificationStatus.SENT;
        notification.sentAt = new Date();
        this.totalSent++;

        // Update user counts
        for (const recipient of notification.recipients) {
          this.incrementUserCount(recipient.userId);
        }

        // Update dedup cache
        if (this.config.enableDeduplication) {
          const dedupKey = this.generateDedupKey(notification.message, notification.recipients, notification.channel);
          this.dedupCache.set(dedupKey, new Date());
        }
      } else {
        notification.status = NotificationStatus.FAILED;
        notification.errorMessage = 'Some recipients failed to receive notification';
        this.totalFailed++;
      }
    } catch (error) {
      notification.status = NotificationStatus.FAILED;
      notification.errorMessage = (error as Error).message;
      this.totalFailed++;
    }

    notification.updatedAt = new Date();
  }

  /**
   * Check user notification limit
   */
  private checkUserLimit(userId: string): boolean {
    const count = this.userNotificationCounts.get(userId) || 0;
    return count < this.config.maxNotificationsPerUserPerDay;
  }

  /**
   * Increment user notification count
   */
  private incrementUserCount(userId: string): void {
    const count = this.userNotificationCounts.get(userId) || 0;
    this.userNotificationCounts.set(userId, count + 1);
  }

  /**
   * Generate deduplication key
   */
  private generateDedupKey(message: NotificationMessage, recipients: NotificationRecipient[], channel: NotificationChannel): string {
    const recipientIds = recipients.map(r => r.identifier).sort().join(',');
    return `${channel}:${message.type}:${message.title}:${recipientIds}`;
  }

  /**
   * Check if notification is a duplicate
   */
  private isDuplicate(dedupKey: string): boolean {
    const lastSeen = this.dedupCache.get(dedupKey);
    if (!lastSeen) return false;

    const timeSinceLastSeen = Date.now() - lastSeen.getTime();
    return timeSinceLastSeen < this.config.deduplicationWindowMs;
  }

  /**
   * Get notification by ID
   */
  getNotification(notificationId: string): Notification | undefined {
    return this.notifications.get(notificationId);
  }

  /**
   * Get all notifications
   */
  getAllNotifications(): Notification[] {
    return Array.from(this.notifications.values());
  }

  /**
   * Get notifications by status
   */
  getNotificationsByStatus(status: NotificationStatus): Notification[] {
    return this.getAllNotifications().filter(n => n.status === status);
  }

  /**
   * Get manager statistics
   */
  getStats(): {
    totalNotifications: number;
    totalSent: number;
    totalFailed: number;
    isRunning: boolean;
  } {
    return {
      totalNotifications: this.notifications.size,
      totalSent: this.totalSent,
      totalFailed: this.totalFailed,
      isRunning: this.isRunning
    };
  }
}

/**
 * Factory function to create a notification manager
 * 
 * @param config - Manager configuration
 * @param logger - Optional logger
 * @returns Notification manager instance
 */
export function createNotificationManager(config?: Partial<NotificationManagerConfig>, logger?: ServiceLogger): NotificationManager {
  return new NotificationManager(config, logger);
}

export default NotificationManager;
