/**
 * Casper Bigtable Client - Configuration
 * 
 * Default configuration and helpers for Bigtable client.
 * 
 * @module @casper/bigtable/config
 */

import { BigtableConfig } from './types';

/**
 * Default configuration values
 */
const DEFAULT_CONFIG: Partial<BigtableConfig> = {
  enablePooling: true,
  maxPoolSize: 10,
  connectionTimeoutMs: 30000,
  requestTimeoutMs: 60000,
  maxRetries: 3,
  retryDelayMs: 1000,
  debugLogging: false
};

/**
 * Build a complete Bigtable configuration
 * 
 * @param config - Partial configuration to merge with defaults
 * @returns Complete Bigtable configuration
 */
export function buildConfig(config: Partial<BigtableConfig>): BigtableConfig {
  return {
    projectId: config.projectId || '',
    instanceId: config.instanceId || '',
    tableName: config.tableName || '',
    appProfileId: config.appProfileId,
    enablePooling: config.enablePooling ?? DEFAULT_CONFIG.enablePooling,
    maxPoolSize: config.maxPoolSize ?? DEFAULT_CONFIG.maxPoolSize,
    connectionTimeoutMs: config.connectionTimeoutMs ?? DEFAULT_CONFIG.connectionTimeoutMs,
    requestTimeoutMs: config.requestTimeoutMs ?? DEFAULT_CONFIG.requestTimeoutMs,
    maxRetries: config.maxRetries ?? DEFAULT_CONFIG.maxRetries,
    retryDelayMs: config.retryDelayMs ?? DEFAULT_CONFIG.retryDelayMs,
    debugLogging: config.debugLogging ?? DEFAULT_CONFIG.debugLogging
  };
}

/**
 * Validate Bigtable configuration
 * 
 * @param config - Configuration to validate
 * @throws Error if configuration is invalid
 */
export function validateConfig(config: BigtableConfig): void {
  if (!config.projectId) {
    throw new Error('projectId is required');
  }
  if (!config.instanceId) {
    throw new Error('instanceId is required');
  }
  if (!config.tableName) {
    throw new Error('tableName is required');
  }
  if (config.maxPoolSize && config.maxPoolSize < 1) {
    throw new Error('maxPoolSize must be at least 1');
  }
  if (config.connectionTimeoutMs && config.connectionTimeoutMs < 1000) {
    throw new Error('connectionTimeoutMs must be at least 1000ms');
  }
  if (config.requestTimeoutMs && config.requestTimeoutMs < 1000) {
    throw new Error('requestTimeoutMs must be at least 1000ms');
  }
  if (config.maxRetries && config.maxRetries < 0) {
    throw new Error('maxRetries must be non-negative');
  }
}

/**
 * Get the full table path for Bigtable API calls
 * 
 * @param config - Bigtable configuration
 * @returns Full table path
 */
export function getTablePath(config: BigtableConfig): string {
  return `projects/${config.projectId}/instances/${config.instanceId}/tables/${config.tableName}`;
}

/**
 * Get the instance path for Bigtable API calls
 * 
 * @param config - Bigtable configuration
 * @returns Full instance path
 */
export function getInstancePath(config: BigtableConfig): string {
  return `projects/${config.projectId}/instances/${config.instanceId}`;
}

/**
 * Default configuration instance
 */
export const config: BigtableConfig = {
  projectId: process.env.GOOGLE_CLOUD_PROJECT || '',
  instanceId: process.env.BIGTABLE_INSTANCE_ID || 'casper-dev-instance',
  tableName: process.env.BIGTABLE_TABLE_NAME || 'casper-dev-user-metrics',
  appProfileId: process.env.BIGTABLE_APP_PROFILE_ID,
  enablePooling: true,
  maxPoolSize: 10,
  connectionTimeoutMs: 30000,
  requestTimeoutMs: 60000,
  maxRetries: 3,
  retryDelayMs: 1000,
  debugLogging: process.env.DEBUG === 'true'
};
