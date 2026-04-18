/**
 * Casper Mobile API Layer - Configuration
 * 
 * Configuration builder and validation utilities for the mobile API layer.
 * 
 * @module @casper/mobile/config
 */

import {
  MobileApiGatewayConfig,
  CompressionConfig,
  OfflineSyncConfig,
  PushNotificationConfig,
  MobileSessionConfig,
  CompressionAlgorithm,
  DEFAULT_MOBILE_API_GATEWAY_CONFIG
} from './types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Environment variable names for mobile API configuration
 */
const ENV_VARS = {
  MOBILE_API_ENABLED: 'MOBILE_API_ENABLED',
  MOBILE_API_VERSION: 'MOBILE_API_VERSION',
  MOBILE_RATE_LIMIT_MINUTE: 'MOBILE_RATE_LIMIT_MINUTE',
  MOBILE_COMPRESSION_ENABLED: 'MOBILE_COMPRESSION_ENABLED',
  MOBILE_COMPRESSION_ALGORITHM: 'MOBILE_COMPRESSION_ALGORITHM',
  MOBILE_OFFLINE_SYNC_ENABLED: 'MOBILE_OFFLINE_SYNC_ENABLED',
  MOBILE_PUSH_ENABLED: 'MOBILE_PUSH_ENABLED',
  MOBILE_SESSION_TIMEOUT: 'MOBILE_SESSION_TIMEOUT',
  MOBILE_MAX_SESSIONS: 'MOBILE_MAX_SESSIONS'
} as const;

/**
 * Get environment variable value safely
 */
function getEnv(name: string): string | undefined {
  try {
    if (typeof process !== 'undefined' && process.env) {
      return process.env[name];
    }
  } catch {
    // Ignore errors accessing process
  }
  return undefined;
}

/**
 * Parse environment variable as boolean
 */
function parseBool(name: string, def: boolean): boolean {
  const v = getEnv(name);
  if (v === undefined) return def;
  return v.toLowerCase() === 'true' || v === '1';
}

/**
 * Parse environment variable as integer
 */
function parseInt_(name: string, def: number): number {
  const v = getEnv(name);
  if (v === undefined) return def;
  const n = Number.parseInt(v, 10);
  return Number.isNaN(n) ? def : n;
}

/**
 * Parse compression algorithm from string
 */
function parseCompressionAlgorithm(name: string, def: CompressionAlgorithm): CompressionAlgorithm {
  const v = getEnv(name);
  if (v === undefined) return def;
  const lower = v.toLowerCase();
  switch (lower) {
    case 'gzip': return CompressionAlgorithm.GZIP;
    case 'brotli': return CompressionAlgorithm.BROTLI;
    case 'deflate': return CompressionAlgorithm.DEFLATE;
    case 'none': return CompressionAlgorithm.NONE;
    default: return def;
  }
}

/**
 * Build mobile API gateway configuration from environment variables and overrides
 * 
 * @param overrides - Partial configuration to override defaults
 * @returns Complete mobile API gateway configuration
 */
export function buildMobileApiConfig(
  overrides?: Partial<MobileApiGatewayConfig>
): MobileApiGatewayConfig {
  const base = DEFAULT_MOBILE_API_GATEWAY_CONFIG;
  
  return {
    enabled: parseBool(ENV_VARS.MOBILE_API_ENABLED, base.enabled),
    apiVersion: getEnv(ENV_VARS.MOBILE_API_VERSION) || base.apiVersion,
    basePath: base.basePath,
    rateLimit: {
      requestsPerMinute: parseInt_(ENV_VARS.MOBILE_RATE_LIMIT_MINUTE, base.rateLimit.requestsPerMinute),
      requestsPerHour: base.rateLimit.requestsPerHour,
      burstSize: base.rateLimit.burstSize,
      ...overrides?.rateLimit
    },
    compression: {
      enabled: parseBool(ENV_VARS.MOBILE_COMPRESSION_ENABLED, base.compression.enabled),
      algorithm: parseCompressionAlgorithm(ENV_VARS.MOBILE_COMPRESSION_ALGORITHM, base.compression.algorithm),
      minSizeBytes: base.compression.minSizeBytes,
      level: base.compression.level,
      responseCompression: base.compression.responseCompression,
      requestDecompression: base.compression.requestDecompression,
      maxCompressionRatio: base.compression.maxCompressionRatio,
      ...overrides?.compression
    },
    offlineSync: {
      enabled: parseBool(ENV_VARS.MOBILE_OFFLINE_SYNC_ENABLED, base.offlineSync.enabled),
      syncIntervalMs: base.offlineSync.syncIntervalMs,
      maxPendingOperations: base.offlineSync.maxPendingOperations,
      conflictStrategy: base.offlineSync.conflictStrategy,
      retry: base.offlineSync.retry,
      queueStorage: base.offlineSync.queueStorage,
      ...overrides?.offlineSync
    },
    pushNotifications: {
      enabled: parseBool(ENV_VARS.MOBILE_PUSH_ENABLED, base.pushNotifications.enabled),
      fcm: base.pushNotifications.fcm,
      apns: base.pushNotifications.apns,
      defaultSettings: base.pushNotifications.defaultSettings,
      rateLimit: base.pushNotifications.rateLimit,
      ...overrides?.pushNotifications
    },
    session: {
      sessionTimeoutMs: parseInt_(ENV_VARS.MOBILE_SESSION_TIMEOUT, base.session.sessionTimeoutMs),
      refreshTokenTimeoutMs: base.session.refreshTokenTimeoutMs,
      deviceBinding: base.session.deviceBinding,
      biometricAuth: base.session.biometricAuth,
      maxSessionsPerUser: parseInt_(ENV_VARS.MOBILE_MAX_SESSIONS, base.session.maxSessionsPerUser),
      storage: base.session.storage,
      ...overrides?.session
    },
    cors: base.cors,
    responseCache: base.responseCache,
    ...overrides
  };
}

/**
 * Validate mobile API gateway configuration
 * 
 * @param config - Configuration to validate
 * @returns Array of validation error messages (empty if valid)
 */
export function validateMobileApiConfig(config: MobileApiGatewayConfig): string[] {
  const errors: string[] = [];

  // Rate limit validation
  if (config.rateLimit.requestsPerMinute < 1) {
    errors.push('rateLimit.requestsPerMinute must be at least 1');
  }
  if (config.rateLimit.requestsPerHour < config.rateLimit.requestsPerMinute) {
    errors.push('rateLimit.requestsPerHour must be >= rateLimit.requestsPerMinute');
  }
  if (config.rateLimit.burstSize < 1) {
    errors.push('rateLimit.burstSize must be at least 1');
  }

  // Compression validation
  if (config.compression.level < 1 || config.compression.level > 9) {
    errors.push('compression.level must be between 1 and 9');
  }
  if (config.compression.maxCompressionRatio < 0 || config.compression.maxCompressionRatio > 1) {
    errors.push('compression.maxCompressionRatio must be between 0 and 1');
  }

  // Offline sync validation
  if (config.offlineSync.syncIntervalMs < 1000) {
    errors.push('offlineSync.syncIntervalMs must be at least 1000ms');
  }
  if (config.offlineSync.maxPendingOperations < 1) {
    errors.push('offlineSync.maxPendingOperations must be at least 1');
  }
  if (config.offlineSync.retry.maxRetries < 0) {
    errors.push('offlineSync.retry.maxRetries must be >= 0');
  }

  // Session validation
  if (config.session.sessionTimeoutMs < 60000) {
    errors.push('session.sessionTimeoutMs must be at least 60000ms (1 minute)');
  }
  if (config.session.maxSessionsPerUser < 1) {
    errors.push('session.maxSessionsPerUser must be at least 1');
  }

  // Response cache validation
  if (config.responseCache.defaultTtl < 0) {
    errors.push('responseCache.defaultTtl must be >= 0');
  }
  if (config.responseCache.maxTtl < config.responseCache.defaultTtl) {
    errors.push('responseCache.maxTtl must be >= responseCache.defaultTtl');
  }

  return errors;
}

/**
 * Create optimized configuration for different environments
 */
export const MobileEnvironmentPresets = {
  /** Development environment */
  development: (): MobileApiGatewayConfig => ({
    ...DEFAULT_MOBILE_API_GATEWAY_CONFIG,
    enabled: true,
    rateLimit: {
      requestsPerMinute: 1000,
      requestsPerHour: 10000,
      burstSize: 100
    },
    compression: {
      ...DEFAULT_MOBILE_API_GATEWAY_CONFIG.compression,
      enabled: false
    },
    responseCache: {
      enabled: false,
      defaultTtl: 0,
      maxTtl: 0
    }
  }),

  /** Staging environment */
  staging: (): MobileApiGatewayConfig => ({
    ...DEFAULT_MOBILE_API_GATEWAY_CONFIG,
    enabled: true,
    rateLimit: {
      requestsPerMinute: 200,
      requestsPerHour: 2000,
      burstSize: 50
    },
    compression: {
      ...DEFAULT_MOBILE_API_GATEWAY_CONFIG.compression,
      enabled: true,
      level: 4
    }
  }),

  /** Production environment */
  production: (): MobileApiGatewayConfig => ({
    ...DEFAULT_MOBILE_API_GATEWAY_CONFIG,
    enabled: true,
    rateLimit: {
      requestsPerMinute: 100,
      requestsPerHour: 1000,
      burstSize: 20
    },
    compression: {
      ...DEFAULT_MOBILE_API_GATEWAY_CONFIG.compression,
      enabled: true,
      level: 6,
      algorithm: CompressionAlgorithm.BROTLI
    },
    responseCache: {
      enabled: true,
      defaultTtl: 300,
      maxTtl: 3600
    }
  })
};
