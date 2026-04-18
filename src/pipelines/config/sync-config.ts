/**
 * Casper Data Sync Pipeline - Configuration
 * 
 * Pipeline configuration management with environment variable support,
 * validation, and default values.
 * 
 * @module @casper/pipelines/config
 */

import { PipelineConfig, DEFAULT_PIPELINE_CONFIG, SyncJobConfig, SyncJobType, RetryConfig, DEFAULT_RETRY_CONFIG } from '../types';
import { GoogleServiceType } from '../../integrations/google/types';

// Shim for process when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Get pipeline configuration from environment and defaults
 */
export function getPipelineConfig(): PipelineConfig {
  const config: PipelineConfig = {
    ...DEFAULT_PIPELINE_CONFIG,
    projectId: process.env.GOOGLE_CLOUD_PROJECT || DEFAULT_PIPELINE_CONFIG.projectId,
    region: process.env.GOOGLE_CLOUD_REGION || DEFAULT_PIPELINE_CONFIG.region,
    firestoreDatabaseId: process.env.FIRESTORE_DATABASE_ID || DEFAULT_PIPELINE_CONFIG.firestoreDatabaseId,
    bigtableInstanceId: process.env.BIGTABLE_INSTANCE_ID || DEFAULT_PIPELINE_CONFIG.bigtableInstanceId,
    bigtableTableName: process.env.BIGTABLE_TABLE_NAME || DEFAULT_PIPELINE_CONFIG.bigtableTableName,
    environment: (process.env.NODE_ENV as 'development' | 'staging' | 'production') || DEFAULT_PIPELINE_CONFIG.environment,
    logLevel: (process.env.LOG_LEVEL as 'debug' | 'info' | 'warn' | 'error') || DEFAULT_PIPELINE_CONFIG.logLevel,
    maxConcurrentSyncs: parseInt(process.env.MAX_CONCURRENT_SYNCS || '10', 10),
    dlqRetentionDays: parseInt(process.env.DLQ_RETENTION_DAYS || '30', 10),
    healthCheckIntervalSec: parseInt(process.env.HEALTH_CHECK_INTERVAL_SEC || '60', 10)
  };

  return config;
}

/**
 * Validate pipeline configuration
 */
export function validatePipelineConfig(config: PipelineConfig): string[] {
  const errors: string[] = [];

  if (!config.projectId) {
    errors.push('GOOGLE_CLOUD_PROJECT is required');
  }

  if (!config.region) {
    errors.push('GOOGLE_CLOUD_REGION is required');
  }

  if (config.maxConcurrentSyncs < 1) {
    errors.push('maxConcurrentSyncs must be at least 1');
  }

  if (config.dlqRetentionDays < 1) {
    errors.push('dlqRetentionDays must be at least 1');
  }

  if (config.healthCheckIntervalSec < 10) {
    errors.push('healthCheckIntervalSec must be at least 10 seconds');
  }

  return errors;
}

/**
 * Create sync job configuration for a user
 */
export function createSyncJobConfig(
  userId: string,
  serviceType: GoogleServiceType,
  jobType: SyncJobType,
  options?: Partial<SyncJobConfig>
): SyncJobConfig {
  const jobId = `${serviceType}-${jobType}-${userId}-${Date.now()}`;

  return {
    jobId,
    jobType,
    serviceType,
    userId,
    batchSize: 100,
    maxRetries: 3,
    initialBackoffMs: 1000,
    maxBackoffMs: 30000,
    backoffMultiplier: 2,
    enableJitter: true,
    timeoutMs: 300000, // 5 minutes
    useBigtable: true,
    encryptSensitiveData: true,
    ...options
  };
}

/**
 * Get retry configuration for a service type
 */
export function getRetryConfig(serviceType: GoogleServiceType): RetryConfig {
  // Customize retry config based on service type
  switch (serviceType) {
    case GoogleServiceType.GMAIL:
      return {
        ...DEFAULT_RETRY_CONFIG,
        maxAttempts: 5,
        initialDelayMs: 2000,
        maxDelayMs: 60000
      };
    case GoogleServiceType.CALENDAR:
      return {
        ...DEFAULT_RETRY_CONFIG,
        maxAttempts: 3,
        initialDelayMs: 1000,
        maxDelayMs: 30000
      };
    default:
      return DEFAULT_RETRY_CONFIG;
  }
}

/**
 * Get Pub/Sub topic name for a service
 */
export function getPubSubTopicName(
  serviceType: GoogleServiceType,
  eventType: string,
  config?: PipelineConfig
): string {
  const pipelineConfig = config || getPipelineConfig();
  return `${pipelineConfig.pubsubTopicPrefix}${serviceType}-${eventType}`;
}

/**
 * Get Pub/Sub subscription name for a service
 */
export function getPubSubSubscriptionName(
  serviceType: GoogleServiceType,
  subscriber: string,
  config?: PipelineConfig
): string {
  const pipelineConfig = config || getPipelineConfig();
  return `${pipelineConfig.pubsubTopicPrefix}${serviceType}-${subscriber}-sub`;
}

/**
 * Get Firestore collection name for sync metadata
 */
export function getSyncCollectionName(): string {
  return 'sync_metadata';
}

/**
 * Get Firestore collection name for sync job history
 */
export function getSyncHistoryCollectionName(): string {
  return 'sync_history';
}

/**
 * Get Firestore collection name for dead letter queue
 */
export function getDeadLetterCollectionName(): string {
  return 'dead_letter_queue';
}

/**
 * Get Firestore collection name for health checks
 */
export function getHealthCheckCollectionName(): string {
  return 'health_checks';
}

/**
 * Get Bigtable table name for sync data
 */
export function getSyncBigtableTableName(): string {
  return process.env.SYNC_BIGTABLE_TABLE_NAME || 'sync-data';
}
