/**
 * Casper Mobile API Layer
 * 
 * Main entry point for the mobile API module.
 * Provides mobile-optimized API gateway, data compression,
 * offline synchronization, push notifications, and session management.
 * 
 * @module @casper/mobile
 */

// Types
export {
  MobilePlatform,
  CompressionAlgorithm,
  SyncStatus,
  NotificationType,
  SessionStatus,
  MobileApiRequest,
  MobileApiResponse,
  CompressionConfig,
  OfflineSyncConfig,
  PushNotificationConfig,
  MobileSessionConfig,
  MobileApiGatewayConfig,
  OfflineOperation,
  PushNotificationPayload,
  MobileSession,
  DEFAULT_COMPRESSION_CONFIG,
  DEFAULT_OFFLINE_SYNC_CONFIG,
  DEFAULT_PUSH_NOTIFICATION_CONFIG,
  DEFAULT_MOBILE_SESSION_CONFIG,
  DEFAULT_MOBILE_API_GATEWAY_CONFIG
} from './types';

// Configuration
export {
  buildMobileApiConfig,
  validateMobileApiConfig,
  MobileEnvironmentPresets
} from './config';

// Data Compressor
export {
  DataCompressor,
  createDataCompressor,
  CompressionResult
} from './data-compressor';

// Offline Sync
export {
  OfflineSyncManager,
  createOfflineSyncManager,
  SyncResult
} from './offline-sync';

// Push Notifications
export {
  PushNotificationManager,
  createPushNotificationManager,
  NotificationResult,
  DeviceRegistration
} from './push-notifications';

// Session Manager
export {
  MobileSessionManager,
  createMobileSessionManager,
  SessionCreationResult,
  SessionValidationResult
} from './session-manager';

// API Gateway
export {
  MobileApiGateway,
  createMobileApiGateway,
  RouteHandler,
  RequestContext
} from './api-gateway';
