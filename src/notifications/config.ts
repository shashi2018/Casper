/**
 * Casper Notification System - Configuration
 * 
 * Configuration management for the notification system.
 * 
 * @module @casper/notifications/config
 */

import {
  NotificationSystemConfig,
  DEFAULT_NOTIFICATION_SYSTEM_CONFIG,
  NotificationChannel,
  ChannelConfig
} from './types';

/**
 * Environment type
 */
export type Environment = 'development' | 'staging' | 'production';

/**
 * Build notification system configuration
 * 
 * @param environment - Target environment
 * @returns Notification system configuration
 */
export function buildNotificationConfig(environment: Environment = 'development'): NotificationSystemConfig {
  const config: NotificationSystemConfig = { ...DEFAULT_NOTIFICATION_SYSTEM_CONFIG };

  switch (environment) {
    case 'development':
      config.manager.maxNotificationsPerUserPerDay = 500;
      config.manager.enableDeduplication = false;
      config.scheduler.checkIntervalMs = 10000;
      break;

    case 'staging':
      config.manager.maxNotificationsPerUserPerDay = 200;
      config.scheduler.checkIntervalMs = 30000;
      break;

    case 'production':
      config.manager.maxNotificationsPerUserPerDay = 100;
      config.scheduler.checkIntervalMs = 60000;
      break;
  }

  return config;
}

/**
 * Validate notification configuration
 * 
 * @param config - Configuration to validate
 * @returns Array of validation errors
 */
export function validateNotificationConfig(config: NotificationSystemConfig): string[] {
  const errors: string[] = [];

  if (config.manager.maxNotificationsPerUserPerDay < 1) {
    errors.push('manager.maxNotificationsPerUserPerDay must be at least 1');
  }
  if (config.manager.deduplicationWindowMs < 1000) {
    errors.push('manager.deduplicationWindowMs must be at least 1000ms');
  }
  if (config.scheduler.checkIntervalMs < 1000) {
    errors.push('scheduler.checkIntervalMs must be at least 1000ms');
  }

  return errors;
}

/**
 * Create channel configuration
 * 
 * @param type - Channel type
 * @param options - Channel options
 * @returns Channel configuration
 */
export function createChannelConfig(
  type: NotificationChannel,
  options: Record<string, unknown> = {},
  enabled: boolean = true
): ChannelConfig {
  return {
    type,
    enabled,
    options,
    rateLimit: 60,
    retryConfig: {
      maxRetries: 3,
      initialDelayMs: 1000,
      maxDelayMs: 30000,
      backoffMultiplier: 2
    }
  };
}
