/**
 * Casper Notification System
 * 
 * Main entry point for the notification system.
 * Re-exports all modules for convenient imports.
 * 
 * @module @casper/notifications
 * 
 * @example
 * ```typescript
 * import {
 *   NotificationManager,
 *   createNotificationManager,
 *   NotificationScheduler,
 *   createNotificationScheduler,
 *   TelegramChannel,
 *   EmailChannel,
 *   PushChannel,
 *   NotificationChannel,
 *   NotificationPriority,
 *   NotificationType
 * } from '@casper/notifications';
 * ```
 */

// Types
export {
  NotificationChannel,
  NotificationPriority,
  NotificationStatus,
  NotificationType,
  NotificationRecipient,
  NotificationMessage,
  Notification,
  ChannelConfig,
  TelegramConfig,
  EmailConfig,
  PushConfig,
  NotificationSchedule,
  NotificationTemplate,
  NotificationSystemConfig,
  NotificationManagerConfig,
  SchedulerConfig,
  DEFAULT_NOTIFICATION_MANAGER_CONFIG,
  DEFAULT_SCHEDULER_CONFIG,
  DEFAULT_CHANNEL_CONFIG,
  DEFAULT_NOTIFICATION_SYSTEM_CONFIG
} from './types';

// Configuration
export {
  buildNotificationConfig,
  validateNotificationConfig,
  createChannelConfig,
  Environment
} from './config';

// Manager
export {
  NotificationManager,
  createNotificationManager,
  ChannelSendFn
} from './manager';

// Scheduler
export {
  NotificationScheduler,
  createNotificationScheduler,
  SendNotificationFn
} from './scheduler';

// Templates
export {
  BUILTIN_TEMPLATES,
  renderTemplate,
  getTemplate,
  getAllTemplates,
  getTemplatesByType
} from './templates';

// Channels
export {
  TelegramChannel,
  createTelegramChannel
} from './channels/telegram';

export {
  EmailChannel,
  createEmailChannel
} from './channels/email';

export {
  PushChannel,
  createPushChannel
} from './channels/push';
