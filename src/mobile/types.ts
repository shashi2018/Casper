/**
 * Casper Mobile API Layer - Type Definitions
 * 
 * Comprehensive type definitions for mobile API including data compression,
 * offline synchronization, push notifications, and session management.
 * 
 * @module @casper/mobile/types
 */

/**
 * Mobile platform types
 */
export enum MobilePlatform {
  /** iOS platform */
  IOS = 'ios',
  /** Android platform */
  ANDROID = 'android',
  /** Web platform */
  WEB = 'web',
  /** React Native platform */
  REACT_NATIVE = 'react-native',
  /** Flutter platform */
  FLUTTER = 'flutter'
}

/**
 * Compression algorithm types
 */
export enum CompressionAlgorithm {
  /** Gzip compression */
  GZIP = 'gzip',
  /** Brotli compression */
  BROTLI = 'brotli',
  /** Deflate compression */
  DEFLATE = 'deflate',
  /** No compression */
  NONE = 'none'
}

/**
 * Sync status types
 */
export enum SyncStatus {
  /** Sync is pending */
  PENDING = 'pending',
  /** Sync is in progress */
  SYNCING = 'syncing',
  /** Sync completed successfully */
  COMPLETED = 'completed',
  /** Sync failed */
  FAILED = 'failed',
  /** Sync is conflicted */
  CONFLICTED = 'conflicted'
}

/**
 * Push notification types
 */
export enum NotificationType {
  /** Informational notification */
  INFO = 'info',
  /** Alert notification */
  ALERT = 'alert',
  /** Data update notification */
  DATA_UPDATE = 'data_update',
  /** Action required notification */
  ACTION_REQUIRED = 'action_required',
  /** Silent notification */
  SILENT = 'silent'
}

/**
 * Session status types
 */
export enum SessionStatus {
  /** Session is active */
  ACTIVE = 'active',
  /** Session is expired */
  EXPIRED = 'expired',
  /** Session is revoked */
  REVOKED = 'revoked',
  /** Session is pending */
  PENDING = 'pending'
}

/**
 * Mobile API request
 */
export interface MobileApiRequest<T = unknown> {
  /** Request ID */
  requestId: string;
  /** Request timestamp */
  timestamp: Date;
  /** Platform */
  platform: MobilePlatform;
  /** App version */
  appVersion: string;
  /** Device ID */
  deviceId: string;
  /** User ID */
  userId?: string;
  /** Session token */
  sessionToken?: string;
  /** Request payload */
  payload: T;
  /** Compression algorithm used */
  compression?: CompressionAlgorithm;
  /** Network type */
  networkType: 'wifi' | 'cellular' | 'offline';
  /** Signal strength (0-100) */
  signalStrength?: number;
}

/**
 * Mobile API response
 */
export interface MobileApiResponse<T = unknown> {
  /** Response ID */
  responseId: string;
  /** Request ID */
  requestId: string;
  /** Response timestamp */
  timestamp: Date;
  /** Response status */
  status: 'success' | 'error' | 'partial';
  /** Response payload */
  data?: T;
  /** Error message */
  error?: string;
  /** Error code */
  errorCode?: string;
  /** Compression algorithm used */
  compression?: CompressionAlgorithm;
  /** Original size in bytes */
  originalSize?: number;
  /** Compressed size in bytes */
  compressedSize?: number;
  /** Cache control headers */
  cacheControl?: {
    maxAge: number;
    etag?: string;
    lastModified?: Date;
  };
  /** Pagination info */
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    hasMore: boolean;
  };
}

/**
 * Data compression configuration
 */
export interface CompressionConfig {
  /** Enable compression */
  enabled: boolean;
  /** Compression algorithm */
  algorithm: CompressionAlgorithm;
  /** Minimum payload size for compression (bytes) */
  minSizeBytes: number;
  /** Compression level (1-9) */
  level: number;
  /** Enable response compression */
  responseCompression: boolean;
  /** Enable request decompression */
  requestDecompression: boolean;
  /** Maximum compressed size ratio */
  maxCompressionRatio: number;
}

/**
 * Offline sync configuration
 */
export interface OfflineSyncConfig {
  /** Enable offline sync */
  enabled: boolean;
  /** Sync interval in ms */
  syncIntervalMs: number;
  /** Maximum pending operations */
  maxPendingOperations: number;
  /** Conflict resolution strategy */
  conflictStrategy: 'server-wins' | 'client-wins' | 'manual' | 'merge';
  /** Retry configuration */
  retry: {
    maxRetries: number;
    backoffMultiplier: number;
    initialDelayMs: number;
    maxDelayMs: number;
  };
  /** Queue storage configuration */
  queueStorage: {
    maxSize: number;
    persistenceEnabled: boolean;
  };
}

/**
 * Push notification configuration
 */
export interface PushNotificationConfig {
  /** Enable push notifications */
  enabled: boolean;
  /** FCM configuration */
  fcm: {
    projectId: string;
    credentials: string;
  };
  /** APNs configuration */
  apns: {
    teamId: string;
    keyId: string;
    privateKey: string;
    bundleId: string;
  };
  /** Default notification settings */
  defaultSettings: {
    sound: boolean;
    badge: boolean;
    alert: boolean;
  };
  /** Rate limiting */
  rateLimit: {
    maxPerHour: number;
    maxPerDay: number;
  };
}

/**
 * Mobile session configuration
 */
export interface MobileSessionConfig {
  /** Session timeout in ms */
  sessionTimeoutMs: number;
  /** Refresh token timeout in ms */
  refreshTokenTimeoutMs: number;
  /** Enable device binding */
  deviceBinding: boolean;
  /** Enable biometric auth */
  biometricAuth: boolean;
  /** Maximum sessions per user */
  maxSessionsPerUser: number;
  /** Session storage configuration */
  storage: {
    type: 'redis' | 'memory' | 'database';
    ttl: number;
  };
}

/**
 * Mobile API gateway configuration
 */
export interface MobileApiGatewayConfig {
  /** Enable mobile API */
  enabled: boolean;
  /** API version */
  apiVersion: string;
  /** Base path */
  basePath: string;
  /** Rate limiting */
  rateLimit: {
    requestsPerMinute: number;
    requestsPerHour: number;
    burstSize: number;
  };
  /** Compression configuration */
  compression: CompressionConfig;
  /** Offline sync configuration */
  offlineSync: OfflineSyncConfig;
  /** Push notification configuration */
  pushNotifications: PushNotificationConfig;
  /** Session configuration */
  session: MobileSessionConfig;
  /** CORS configuration */
  cors: {
    allowedOrigins: string[];
    allowedMethods: string[];
    allowedHeaders: string[];
  };
  /** Response caching */
  responseCache: {
    enabled: boolean;
    defaultTtl: number;
    maxTtl: number;
  };
}

/**
 * Offline operation
 */
export interface OfflineOperation {
  /** Operation ID */
  id: string;
  /** Operation type */
  type: 'create' | 'update' | 'delete';
  /** Endpoint */
  endpoint: string;
  /** Payload */
  payload: unknown;
  /** Created at */
  createdAt: Date;
  /** Retry count */
  retryCount: number;
  /** Status */
  status: SyncStatus;
  /** Error message */
  error?: string;
}

/**
 * Push notification payload
 */
export interface PushNotificationPayload {
  /** Notification ID */
  id: string;
  /** Device token */
  deviceToken: string;
  /** Notification type */
  type: NotificationType;
  /** Title */
  title: string;
  /** Body */
  body: string;
  /** Data payload */
  data?: Record<string, unknown>;
  /** Sound */
  sound?: string;
  /** Badge count */
  badge?: number;
  /** Click action */
  clickAction?: string;
  /** TTL in seconds */
  ttl?: number;
  /** Priority */
  priority: 'high' | 'normal' | 'low';
}

/**
 * Mobile session
 */
export interface MobileSession {
  /** Session ID */
  id: string;
  /** User ID */
  userId: string;
  /** Device ID */
  deviceId: string;
  /** Platform */
  platform: MobilePlatform;
  /** App version */
  appVersion: string;
  /** Status */
  status: SessionStatus;
  /** Created at */
  createdAt: Date;
  /** Last activity */
  lastActivity: Date;
  /** Expires at */
  expiresAt: Date;
  /** Refresh token */
  refreshToken?: string;
  /** Device info */
  deviceInfo: {
    model: string;
    osVersion: string;
    carrier?: string;
    screenResolution?: string;
  };
  /** IP address */
  ipAddress: string;
  /** User agent */
  userAgent: string;
}

/**
 * Default compression configuration
 */
export const DEFAULT_COMPRESSION_CONFIG: CompressionConfig = {
  enabled: true,
  algorithm: CompressionAlgorithm.BROTLI,
  minSizeBytes: 1024,
  level: 6,
  responseCompression: true,
  requestDecompression: true,
  maxCompressionRatio: 0.8
};

/**
 * Default offline sync configuration
 */
export const DEFAULT_OFFLINE_SYNC_CONFIG: OfflineSyncConfig = {
  enabled: true,
  syncIntervalMs: 30000,
  maxPendingOperations: 1000,
  conflictStrategy: 'server-wins',
  retry: {
    maxRetries: 5,
    backoffMultiplier: 2,
    initialDelayMs: 1000,
    maxDelayMs: 60000
  },
  queueStorage: {
    maxSize: 10 * 1024 * 1024, // 10MB
    persistenceEnabled: true
  }
};

/**
 * Default push notification configuration
 */
export const DEFAULT_PUSH_NOTIFICATION_CONFIG: PushNotificationConfig = {
  enabled: false,
  fcm: {
    projectId: '',
    credentials: ''
  },
  apns: {
    teamId: '',
    keyId: '',
    privateKey: '',
    bundleId: ''
  },
  defaultSettings: {
    sound: true,
    badge: true,
    alert: true
  },
  rateLimit: {
    maxPerHour: 100,
    maxPerDay: 1000
  }
};

/**
 * Default mobile session configuration
 */
export const DEFAULT_MOBILE_SESSION_CONFIG: MobileSessionConfig = {
  sessionTimeoutMs: 3600000, // 1 hour
  refreshTokenTimeoutMs: 604800000, // 7 days
  deviceBinding: true,
  biometricAuth: true,
  maxSessionsPerUser: 5,
  storage: {
    type: 'redis',
    ttl: 86400000 // 24 hours
  }
};

/**
 * Default mobile API gateway configuration
 */
export const DEFAULT_MOBILE_API_GATEWAY_CONFIG: MobileApiGatewayConfig = {
  enabled: true,
  apiVersion: 'v1',
  basePath: '/api/mobile',
  rateLimit: {
    requestsPerMinute: 100,
    requestsPerHour: 1000,
    burstSize: 20
  },
  compression: DEFAULT_COMPRESSION_CONFIG,
  offlineSync: DEFAULT_OFFLINE_SYNC_CONFIG,
  pushNotifications: DEFAULT_PUSH_NOTIFICATION_CONFIG,
  session: DEFAULT_MOBILE_SESSION_CONFIG,
  cors: {
    allowedOrigins: ['*'],
    allowedMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Device-Id', 'X-App-Version']
  },
  responseCache: {
    enabled: true,
    defaultTtl: 300,
    maxTtl: 3600
  }
};
