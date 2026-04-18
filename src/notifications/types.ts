/**
 * Casper Notification System - Type Definitions
 * 
 * TypeScript interfaces for notification management, channels,
 * scheduling, and templates.
 * 
 * @module @casper/notifications/types
 */

/**
 * Notification channel type
 */
export enum NotificationChannel {
  /** Telegram */
  TELEGRAM = 'telegram',
  /** Email */
  EMAIL = 'email',
  /** Push notification */
  PUSH = 'push',
  /** SMS */
  SMS = 'sms',
  /** In-app notification */
  IN_APP = 'in_app'
}

/**
 * Notification priority
 */
export enum NotificationPriority {
  /** Low priority */
  LOW = 'low',
  /** Normal priority */
  NORMAL = 'normal',
  /** High priority */
  HIGH = 'high',
  /** Urgent */
  URGENT = 'urgent'
}

/**
 * Notification status
 */
export enum NotificationStatus {
  /** Pending delivery */
  PENDING = 'pending',
  /** Being sent */
  SENDING = 'sending',
  /** Successfully sent */
  SENT = 'sent',
  /** Failed to send */
  FAILED = 'failed',
  /** Cancelled */
  CANCELLED = 'cancelled'
}

/**
 * Notification type
 */
export enum NotificationType {
  /** Alert notification */
  ALERT = 'alert',
  /** Reminder */
  REMINDER = 'reminder',
  /** Update */
  UPDATE = 'update',
  /** Report ready */
  REPORT_READY = 'report_ready',
  /** System notification */
  SYSTEM = 'system',
  /** Custom */
  CUSTOM = 'custom'
}

/**
 * Notification recipient
 */
export interface NotificationRecipient {
  /** User ID */
  userId: string;
  /** Channel-specific identifier */
  identifier: string;
  /** Channel type */
  channel: NotificationChannel;
  /** Recipient name */
  name?: string;
}

/**
 * Notification message
 */
export interface NotificationMessage {
  /** Message ID */
  id: string;
  /** Message type */
  type: NotificationType;
  /** Message priority */
  priority: NotificationPriority;
  /** Message title */
  title: string;
  /** Message body */
  body: string;
  /** Message data */
  data?: Record<string, unknown>;
  /** Template ID if using template */
  templateId?: string;
  /** Template variables */
  templateVariables?: Record<string, string>;
  /** Created at */
  createdAt: Date;
  /** Scheduled for */
  scheduledFor?: Date;
  /** Expires at */
  expiresAt?: Date;
  /** Metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Notification
 */
export interface Notification {
  /** Notification ID */
  id: string;
  /** Message */
  message: NotificationMessage;
  /** Recipients */
  recipients: NotificationRecipient[];
  /** Channel */
  channel: NotificationChannel;
  /** Status */
  status: NotificationStatus;
  /** Sent at */
  sentAt?: Date;
  /** Delivered at */
  deliveredAt?: Date;
  /** Read at */
  readAt?: Date;
  /** Error message if failed */
  errorMessage?: string;
  /** Retry count */
  retryCount: number;
  /** Created at */
  createdAt: Date;
  /** Updated at */
  updatedAt: Date;
}

/**
 * Notification channel configuration
 */
export interface ChannelConfig {
  /** Channel type */
  type: NotificationChannel;
  /** Channel enabled */
  enabled: boolean;
  /** Channel-specific configuration */
  options: Record<string, unknown>;
  /** Rate limit (notifications per minute) */
  rateLimit: number;
  /** Retry configuration */
  retryConfig: {
    maxRetries: number;
    initialDelayMs: number;
    maxDelayMs: number;
    backoffMultiplier: number;
  };
}

/**
 * Telegram channel configuration
 */
export interface TelegramConfig {
  /** Bot token */
  botToken: string;
  /** Default chat ID */
  defaultChatId?: string;
  /** Parse mode */
  parseMode: 'Markdown' | 'HTML' | 'MarkdownV2';
  /** Disable notification */
  disableNotification: boolean;
}

/**
 * Email channel configuration
 */
export interface EmailConfig {
  /** SMTP host */
  host: string;
  /** SMTP port */
  port: number;
  /** SMTP user */
  user: string;
  /** SMTP password */
  password: string;
  /** Use TLS */
  secure: boolean;
  /** From address */
  fromAddress: string;
  /** From name */
  fromName: string;
}

/**
 * Push channel configuration
 */
export interface PushConfig {
  /** FCM server key */
  fcmServerKey: string;
  /** APNs key */
  apnsKey?: string;
  /** APNs team ID */
  apnsTeamId?: string;
  /** Default TTL (seconds) */
  defaultTtl: number;
}

/**
 * Notification schedule
 */
export interface NotificationSchedule {
  /** Schedule ID */
  id: string;
  /** Schedule name */
  name: string;
  /** Schedule type */
  type: 'once' | 'daily' | 'weekly' | 'monthly' | 'cron';
  /** Cron expression (for cron type) */
  cronExpression?: string;
  /** Time of day (for daily/weekly/monthly) */
  timeOfDay?: { hour: number; minute: number };
  /** Day of week (for weekly) */
  dayOfWeek?: number;
  /** Day of month (for monthly) */
  dayOfMonth?: number;
  /** Schedule enabled */
  enabled: boolean;
  /** Schedule timezone */
  timezone: string;
  /** Start date */
  startDate: Date;
  /** End date */
  endDate?: Date;
  /** Notification message template */
  messageTemplate: NotificationMessage;
  /** Recipients */
  recipients: NotificationRecipient[];
  /** Channel */
  channel: NotificationChannel;
  /** Last run */
  lastRunAt?: Date;
  /** Next run */
  nextRunAt?: Date;
}

/**
 * Notification template
 */
export interface NotificationTemplate {
  /** Template ID */
  id: string;
  /** Template name */
  name: string;
  /** Template type */
  type: NotificationType;
  /** Template title */
  title: string;
  /** Template body */
  body: string;
  /** Template variables */
  variables: string[];
  /** Supported channels */
  supportedChannels: NotificationChannel[];
  /** Is template active */
  active: boolean;
  /** Created at */
  createdAt: Date;
  /** Updated at */
  updatedAt: Date;
}

/**
 * Notification system configuration
 */
export interface NotificationSystemConfig {
  /** Notification manager configuration */
  manager: NotificationManagerConfig;
  /** Channel configurations */
  channels: ChannelConfig[];
  /** Scheduler configuration */
  scheduler: SchedulerConfig;
}

/**
 * Notification manager configuration
 */
export interface NotificationManagerConfig {
  /** Manager enabled */
  enabled: boolean;
  /** Maximum notifications per user per day */
  maxNotificationsPerUserPerDay: number;
  /** Default priority */
  defaultPriority: NotificationPriority;
  /** Enable deduplication */
  enableDeduplication: boolean;
  /** Deduplication window (ms) */
  deduplicationWindowMs: number;
}

/**
 * Scheduler configuration
 */
export interface SchedulerConfig {
  /** Scheduler enabled */
  enabled: boolean;
  /** Check interval (ms) */
  checkIntervalMs: number;
  /** Maximum concurrent scheduled notifications */
  maxConcurrent: number;
}

/**
 * Default notification manager configuration
 */
export const DEFAULT_NOTIFICATION_MANAGER_CONFIG: NotificationManagerConfig = {
  enabled: true,
  maxNotificationsPerUserPerDay: 100,
  defaultPriority: NotificationPriority.NORMAL,
  enableDeduplication: true,
  deduplicationWindowMs: 300000 // 5 minutes
};

/**
 * Default scheduler configuration
 */
export const DEFAULT_SCHEDULER_CONFIG: SchedulerConfig = {
  enabled: true,
  checkIntervalMs: 60000,
  maxConcurrent: 10
};

/**
 * Default channel configuration
 */
export const DEFAULT_CHANNEL_CONFIG: ChannelConfig = {
  type: NotificationChannel.IN_APP,
  enabled: true,
  options: {},
  rateLimit: 60,
  retryConfig: {
    maxRetries: 3,
    initialDelayMs: 1000,
    maxDelayMs: 30000,
    backoffMultiplier: 2
  }
};

/**
 * Default notification system configuration
 */
export const DEFAULT_NOTIFICATION_SYSTEM_CONFIG: NotificationSystemConfig = {
  manager: DEFAULT_NOTIFICATION_MANAGER_CONFIG,
  channels: [DEFAULT_CHANNEL_CONFIG],
  scheduler: DEFAULT_SCHEDULER_CONFIG
};
