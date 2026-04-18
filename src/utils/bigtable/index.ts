/**
 * Casper Bigtable Client - Main Entry Point
 * 
 * Re-exports all Bigtable utilities for convenient imports.
 * 
 * @module @casper/bigtable
 * 
 * @example
 * ```typescript
 * import { 
 *   BigtableClient, 
 *   MetricDomain, 
 *   createBigtableClient 
 * } from '@casper/bigtable';
 * 
 * const client = createBigtableClient({
 *   projectId: 'my-project',
 *   instanceId: 'casper-prod-instance',
 *   tableName: 'casper-prod-user-metrics'
 * });
 * 
 * await client.initialize();
 * 
 * await client.writeMetric(
 *   'user-123',
 *   MetricDomain.HEALTH,
 *   'heart_rate',
 *   { value: 72, unit: 'bpm' }
 * );
 * ```
 */

// Types and interfaces
export {
  MetricDomain,
  HealthMetricType,
  FinancialMetricType,
  ActivityMetricType,
  RowKeyComponents,
  RowKey,
  ColumnFamily,
  HealthColumnQualifier,
  FinancialColumnQualifier,
  ActivityColumnQualifier,
  HealthMetricData,
  FinancialMetricData,
  ActivityMetricData,
  MetricData,
  BigtableEntry,
  BigtableCell,
  BigtableRow,
  QueryResult,
  TimeRange,
  QueryOptions,
  BatchWriteOptions,
  BigtableConfig,
  BigtableErrorType,
  BigtableError,
  BigtableMetrics,
  BigtableLogger
} from './types';

// Configuration
export {
  buildConfig,
  validateConfig,
  getTablePath,
  getInstancePath,
  config
} from './config';

// Row Key Utilities
export {
  generateUserIdHashPrefix,
  toReverseTimestamp,
  fromReverseTimestamp,
  generateRowKey,
  generateRowKeyFromUserId,
  parseRowKey,
  generateRowKeyPrefix,
  generateRowKeyRange,
  generateAllHashPrefixes
} from './row-key';

// Client
export {
  BigtableClient,
  createBigtableClient
} from './client';
