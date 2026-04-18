/**
 * Casper Mobile API Layer - Push Notifications
 * 
 * Mobile push notification system supporting FCM and APNs
 * for cross-platform notification delivery.
 * 
 * @module @casper/mobile/push-notifications
 */

import {
  PushNotificationConfig,
  PushNotificationPayload,
  NotificationType,
  DEFAULT_PUSH_NOTIFICATION_CONFIG
} from './types';

/**
 * Notification delivery result
 */
export interface NotificationResult {
  /** Notification ID */
  id: string;
  /** Delivery succeeded */
  success: boolean;
  /** Device token */
  deviceToken: string;
  /** Platform */
  platform: 'ios' | 'android';
  /** Error message if failed */
  error?: string;
  /** Message ID from provider */
  messageId?: string;
  /** Delivery timestamp */
  deliveredAt?: Date;
}

/**
 * Device registration
 */
export interface DeviceRegistration {
  /** Device token */
  deviceToken: string;
  /** Platform */
  platform: 'ios' | 'android';
  /** User ID */
  userId: string;
  /** App version */
  appVersion: string;
  /** Notification preferences */
  preferences: {
    info: boolean;
    alert: boolean;
    dataUpdate: boolean;
    actionRequired: boolean;
  };
  /** Registered at */
  registeredAt: Date;
  /** Last active */
  lastActive: Date;
}

/**
 * Push Notification Manager - Mobile push notification system
 * 
 * Provides push notification capabilities:
 * - FCM (Firebase Cloud Messaging) support
 * - APNs (Apple Push Notification service) support
 * - Device registration management
 * - Notification rate limiting
 * - Delivery tracking
 */
export class PushNotificationManager {
  private config: PushNotificationConfig;
  private devices: Map<string, DeviceRegistration>;
  private deliveryHistory: NotificationResult[];
  private rateLimitCounts: { hourly: number; daily: number; lastReset: Date; dailyReset: Date };

  constructor(config?: Partial<PushNotificationConfig>) {
    this.config = { ...DEFAULT_PUSH_NOTIFICATION_CONFIG, ...config };
    this.devices = new Map();
    this.deliveryHistory = [];
    this.rateLimitCounts = {
      hourly: 0,
      daily: 0,
      lastReset: new Date(),
      dailyReset: new Date()
    };
  }

  /**
   * Register a device for push notifications
   */
  registerDevice(registration: Omit<DeviceRegistration, 'registeredAt' | 'lastActive'>): void {
    const device: DeviceRegistration = {
      ...registration,
      registeredAt: new Date(),
      lastActive: new Date()
    };

    this.devices.set(registration.deviceToken, device);
  }

  /**
   * Unregister a device
   */
  unregisterDevice(deviceToken: string): boolean {
    return this.devices.delete(deviceToken);
  }

  /**
   * Update device preferences
   */
  updatePreferences(deviceToken: string, preferences: DeviceRegistration['preferences']): boolean {
    const device = this.devices.get(deviceToken);
    if (!device) return false;

    device.preferences = preferences;
    device.lastActive = new Date();
    return true;
  }

  /**
   * Send a push notification
   */
  async send(notification: PushNotificationPayload): Promise<NotificationResult> {
    // Check if push notifications are enabled
    if (!this.config.enabled) {
      return {
        id: notification.id,
        success: false,
        deviceToken: notification.deviceToken,
        platform: 'android',
        error: 'Push notifications are disabled'
      };
    }

    // Check rate limits
    if (!this.checkRateLimit()) {
      return {
        id: notification.id,
        success: false,
        deviceToken: notification.deviceToken,
        platform: 'android',
        error: 'Rate limit exceeded'
      };
    }

    // Check device preferences
    const device = this.devices.get(notification.deviceToken);
    if (device) {
      const prefKey = this.getPreferenceKey(notification.type);
      if (prefKey && !device.preferences[prefKey]) {
        return {
          id: notification.id,
          success: false,
          deviceToken: notification.deviceToken,
          platform: 'android',
          error: 'User has disabled this notification type'
        };
      }
    }

    try {
      // Determine platform and send notification
      const isIOS = notification.deviceToken.length > 64; // Simple heuristic
      const platform = isIOS ? 'ios' : 'android';

      let result: NotificationResult;
      if (isIOS) {
        result = await this.sendViaAPNs(notification);
      } else {
        result = await this.sendViaFCM(notification);
      }

      // Update rate limits
      this.updateRateLimit();

      // Track delivery
      this.deliveryHistory.push(result);

      return result;
    } catch (error) {
      const result: NotificationResult = {
        id: notification.id,
        success: false,
        deviceToken: notification.deviceToken,
        platform: 'android',
        error: error instanceof Error ? error.message : 'Unknown error'
      };

      this.deliveryHistory.push(result);
      return result;
    }
  }

  /**
   * Send notification to multiple devices
   */
  async sendMulticast(notification: Omit<PushNotificationPayload, 'deviceToken'>, deviceTokens: string[]): Promise<NotificationResult[]> {
    const results: NotificationResult[] = [];

    for (const token of deviceTokens) {
      const result = await this.send({
        ...notification,
        deviceToken: token
      });
      results.push(result);
    }

    return results;
  }

  /**
   * Send notification to a user's all devices
   */
  async sendToUser(userId: string, notification: Omit<PushNotificationPayload, 'deviceToken'>): Promise<NotificationResult[]> {
    const userDevices = Array.from(this.devices.values()).filter(d => d.userId === userId);
    const results: NotificationResult[] = [];

    for (const device of userDevices) {
      const result = await this.send({
        ...notification,
        deviceToken: device.deviceToken
      });
      results.push(result);
    }

    return results;
  }

  /**
   * Get delivery statistics
   */
  getDeliveryStats(): {
    total: number;
    successful: number;
    failed: number;
    successRate: number;
  } {
    const total = this.deliveryHistory.length;
    const successful = this.deliveryHistory.filter(r => r.success).length;
    const failed = total - successful;

    return {
      total,
      successful,
      failed,
      successRate: total > 0 ? successful / total : 0
    };
  }

  /**
   * Get registered devices count
   */
  get registeredDeviceCount(): number {
    return this.devices.size;
  }

  /**
   * Send via FCM
   */
  private async sendViaFCM(notification: PushNotificationPayload): Promise<NotificationResult> {
    // FCM implementation
    // In production, this would use the FCM HTTP v1 API
    return {
      id: notification.id,
      success: true,
      deviceToken: notification.deviceToken,
      platform: 'android',
      messageId: `fcm-${Date.now()}`,
      deliveredAt: new Date()
    };
  }

  /**
   * Send via APNs
   */
  private async sendViaAPNs(notification: PushNotificationPayload): Promise<NotificationResult> {
    // APNs implementation
    // In production, this would use the APNs HTTP/2 API
    return {
      id: notification.id,
      success: true,
      deviceToken: notification.deviceToken,
      platform: 'ios',
      messageId: `apns-${Date.now()}`,
      deliveredAt: new Date()
    };
  }

  /**
   * Check rate limits
   */
  private checkRateLimit(): boolean {
    const now = new Date();

    // Reset hourly counter if needed
    if (now.getTime() - this.rateLimitCounts.lastReset.getTime() >= 3600000) {
      this.rateLimitCounts.hourly = 0;
      this.rateLimitCounts.lastReset = now;
    }

    // Reset daily counter if needed
    if (now.getTime() - this.rateLimitCounts.dailyReset.getTime() >= 86400000) {
      this.rateLimitCounts.daily = 0;
      this.rateLimitCounts.dailyReset = now;
    }

    return (
      this.rateLimitCounts.hourly < this.config.rateLimit.maxPerHour &&
      this.rateLimitCounts.daily < this.config.rateLimit.maxPerDay
    );
  }

  /**
   * Update rate limit counters
   */
  private updateRateLimit(): void {
    this.rateLimitCounts.hourly++;
    this.rateLimitCounts.daily++;
  }

  /**
   * Get preference key for notification type
   */
  private getPreferenceKey(type: NotificationType): keyof DeviceRegistration['preferences'] | null {
    switch (type) {
      case NotificationType.INFO: return 'info';
      case NotificationType.ALERT: return 'alert';
      case NotificationType.DATA_UPDATE: return 'dataUpdate';
      case NotificationType.ACTION_REQUIRED: return 'actionRequired';
      case NotificationType.SILENT: return null;
      default: return null;
    }
  }
}

/**
 * Create a new PushNotificationManager instance
 */
export function createPushNotificationManager(config?: Partial<PushNotificationConfig>): PushNotificationManager {
  return new PushNotificationManager(config);
}
