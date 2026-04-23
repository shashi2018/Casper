/**
 * Casper Bigtable Client - Main Client
 * 
 * Cloud Bigtable client for time-series user metrics data with
 * connection pooling, retry logic, and efficient data access patterns.
 * 
 * @module @casper/bigtable/client
 */

import { Bigtable, Table, Row, Filter } from '@google-cloud/bigtable';
import {
  BigtableConfig,
  BigtableError,
  BigtableErrorType,
  BigtableLogger,
  BigtableMetrics,
  QueryOptions,
  QueryResult,
  BigtableEntry,
  BigtableRow,
  BigtableCell,
  BatchWriteOptions,
  MetricDomain,
  ColumnFamily,
  HealthMetricData,
  FinancialMetricData,
  ActivityMetricData,
  MetricData,
  TimeRange
} from './types';
import {
  generateRowKeyFromUserId,
  generateRowKeyRange,
  generateRowKeyPrefix,
  parseRowKey
} from './row-key';
import { buildConfig, validateConfig, getTablePath } from './config';
import { getLogger } from '../../bot/utils/logger';
const _logger = getLogger();

/**
 * Default logger implementation
 */
class DefaultLogger implements BigtableLogger {
  debug(message: string, context?: Record<string, unknown>): void {
    _logger.debug(`[Bigtable DEBUG] ${message}`, context || '');
  }
  info(message: string, context?: Record<string, unknown>): void {
    _logger.info(`[Bigtable INFO] ${message}`, context || '');
  }
  warn(message: string, context?: Record<string, unknown>): void {
    _logger.warn(`[Bigtable WARN] ${message}`, context || '');
  }
  error(message: string, error?: Error, context?: Record<string, unknown>): void {
    _logger.error(`[Bigtable ERROR] ${message}`, error, context || '');
  }
}

/**
 * Bigtable Client for time-series user metrics
 */
export class BigtableClient {
  private config: BigtableConfig;
  private bigtable: Bigtable | null = null;
  private table: Table | null = null;
  private logger: BigtableLogger;
  private metrics: BigtableMetrics;
  private initialized = false;

  /**
   * Create a new BigtableClient
   * 
   * @param config - Bigtable configuration
   * @param logger - Optional custom logger
   */
  constructor(config: Partial<BigtableConfig>, logger?: BigtableLogger) {
    this.config = buildConfig(config);
    this.logger = logger || new DefaultLogger();
    this.metrics = {
      totalReads: 0,
      totalWrites: 0,
      totalBatchOps: 0,
      totalErrors: 0,
      avgReadLatencyMs: 0,
      avgWriteLatencyMs: 0,
      poolSize: 0,
      activeConnections: 0
    };
  }

  /**
   * Initialize the client and establish connection
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    try {
      validateConfig(this.config);

      this.bigtable = new Bigtable({
        projectId: this.config.projectId,
        appProfileId: this.config.appProfileId
      });

      const instance = this.bigtable.instance(this.config.instanceId);
      this.table = instance.table(this.config.tableName);

      // Verify table exists
      const [exists] = await this.table.exists();
      if (!exists) {
        throw new BigtableError(
          `Table ${this.config.tableName} not found in instance ${this.config.instanceId}`,
          BigtableErrorType.TABLE_NOT_FOUND
        );
      }

      this.initialized = true;
      this.logger.info('Bigtable client initialized successfully', {
        instanceId: this.config.instanceId,
        tableName: this.config.tableName
      });
    } catch (error) {
      this.metrics.totalErrors++;
      if (error instanceof BigtableError) {
        throw error;
      }
      throw new BigtableError(
        'Failed to initialize Bigtable client',
        BigtableErrorType.CONNECTION_ERROR,
        error as Error
      );
    }
  }

  /**
   * Close the client and release resources
   */
  async close(): Promise<void> {
    if (this.bigtable) {
      await this.bigtable.close();
      this.bigtable = null;
      this.table = null;
      this.initialized = false;
      this.logger.info('Bigtable client closed');
    }
  }

  /**
   * Ensure client is initialized
   */
  private ensureInitialized(): void {
    if (!this.initialized) {
      throw new BigtableError(
        'Bigtable client not initialized. Call initialize() first.',
        BigtableErrorType.CONNECTION_ERROR
      );
    }
  }

  /**
   * Write a single metric entry
   * 
   * @param userId - User ID
   * @param domain - Metric domain
   * @param metricType - Metric type
   * @param data - Metric data
   * @param timestamp - Optional timestamp (defaults to now)
   */
  async writeMetric(
    userId: string,
    domain: MetricDomain,
    metricType: string,
    data: MetricData,
    timestamp: Date = new Date()
  ): Promise<void> {
    this.ensureInitialized();
    const startTime = Date.now();

    try {
      const rowKey = generateRowKeyFromUserId(userId, domain, metricType, timestamp);
      const columnFamily = this.getColumnFamilyForDomain(domain);
      const entries = this.buildEntries(rowKey.full, columnFamily, data);

      const row = this.table!.row(rowKey.full);
      await this.executeWithRetry(async () => {
        await row.save(entries);
      });

      this.metrics.totalWrites++;
      this.updateWriteLatency(Date.now() - startTime);
      this.logger.debug('Metric written successfully', { rowKey: rowKey.full });
    } catch (error) {
      this.metrics.totalErrors++;
      throw this.wrapError('Failed to write metric', BigtableErrorType.WRITE_ERROR, error as Error);
    }
  }

  /**
   * Read metrics for a user within a time range
   * 
   * @param userId - User ID
   * @param domain - Metric domain
   * @param metricType - Metric type
   * @param timeRange - Time range to query
   * @param options - Additional query options
   * @returns Query result with rows
   */
  async readMetrics(
    userId: string,
    domain: MetricDomain,
    metricType: string,
    timeRange: TimeRange,
    options: QueryOptions = {}
  ): Promise<QueryResult> {
    this.ensureInitialized();
    const startTime = Date.now();

    try {
      const userIdHashPrefix = this.getUserIdHashPrefix(userId);
      const { start, end } = generateRowKeyRange(userIdHashPrefix, domain, metricType, timeRange.start, timeRange.end);

      const filter = this.buildFilter(options);
      const rows = await this.executeWithRetry(async () => {
        return this.table!.getRows({
          start,
          end,
          filter,
          limit: options.limit
        });
      });

      const result: QueryResult = {
        rows: this.mapRows(rows[0]),
        hasMore: rows[1] !== undefined && rows[1].apiResponse?.nextPageToken !== undefined,
        executionTimeMs: Date.now() - startTime
      };

      this.metrics.totalReads++;
      this.updateReadLatency(result.executionTimeMs);
      this.logger.debug('Metrics read successfully', { domain, metricType, rowCount: result.rows.length });

      return result;
    } catch (error) {
      this.metrics.totalErrors++;
      throw this.wrapError('Failed to read metrics', BigtableErrorType.READ_ERROR, error as Error);
    }
  }

  /**
   * Get the latest metric value for a user
   * 
   * @param userId - User ID
   * @param domain - Metric domain
   * @param metricType - Metric type
   * @returns The latest metric row or null
   */
  async getLatestMetric(
    userId: string,
    domain: MetricDomain,
    metricType: string
  ): Promise<BigtableRow | null> {
    this.ensureInitialized();
    const startTime = Date.now();

    try {
      const userIdHashPrefix = this.getUserIdHashPrefix(userId);
      const prefix = generateRowKeyPrefix(userIdHashPrefix, domain, metricType);

      const rows = await this.executeWithRetry(async () => {
        return this.table!.getRows({
          start: prefix,
          end: prefix + '~',
          limit: 1
        });
      });

      const result = rows[0].length > 0 ? this.mapRow(rows[0][0]) : null;

      this.metrics.totalReads++;
      this.updateReadLatency(Date.now() - startTime);
      this.logger.debug('Latest metric retrieved', { domain, metricType, found: result !== null });

      return result;
    } catch (error) {
      this.metrics.totalErrors++;
      throw this.wrapError('Failed to get latest metric', BigtableErrorType.READ_ERROR, error as Error);
    }
  }

  /**
   * Batch write multiple metric entries
   * 
   * @param entries - Array of Bigtable entries
   * @param options - Batch write options
   */
  async batchWrite(entries: BigtableEntry[], options: BatchWriteOptions = {}): Promise<void> {
    this.ensureInitialized();
    const startTime = Date.now();

    const batchSize = options.batchSize || 100;
    const batches: BigtableEntry[][] = [];

    for (let i = 0; i < entries.length; i += batchSize) {
      batches.push(entries.slice(i, i + batchSize));
    }

    try {
      for (const batch of batches) {
        const rowMap = new Map<string, Record<string, Record<string, string | Buffer>>>();

        for (const entry of batch) {
          if (!rowMap.has(entry.rowKey)) {
            rowMap.set(entry.rowKey, {});
          }
          const rowEntry = rowMap.get(entry.rowKey)!;
          if (!rowEntry[entry.columnFamily]) {
            rowEntry[entry.columnFamily] = {};
          }
          rowEntry[entry.columnFamily][entry.qualifier] = entry.value;
        }

        for (const [rowKey, data] of rowMap) {
          const row = this.table!.row(rowKey);
          await this.executeWithRetry(async () => {
            await row.save(data);
          }, options.retryOnFailure ?? true, options.maxRetries ?? this.config.maxRetries);
        }
      }

      this.metrics.totalBatchOps++;
      this.logger.debug('Batch write completed', { entryCount: entries.length, batchCount: batches.length });
    } catch (error) {
      this.metrics.totalErrors++;
      throw this.wrapError('Failed to batch write', BigtableErrorType.BATCH_ERROR, error as Error);
    }
  }

  /**
   * Get current metrics
   */
  getMetrics(): BigtableMetrics {
    return { ...this.metrics };
  }

  /**
   * Reset metrics
   */
  resetMetrics(): void {
    this.metrics = {
      totalReads: 0,
      totalWrites: 0,
      totalBatchOps: 0,
      totalErrors: 0,
      avgReadLatencyMs: 0,
      avgWriteLatencyMs: 0,
      poolSize: 0,
      activeConnections: 0
    };
  }

  // Private helper methods

  private getColumnFamilyForDomain(domain: MetricDomain): ColumnFamily {
    switch (domain) {
      case MetricDomain.HEALTH:
        return ColumnFamily.HEALTH;
      case MetricDomain.FINANCIAL:
        return ColumnFamily.FINANCIAL;
      case MetricDomain.ACTIVITY:
        return ColumnFamily.ACTIVITY;
      default:
        throw new BigtableError(
          `Unknown metric domain: ${domain}`,
          BigtableErrorType.INVALID_COLUMN_FAMILY
        );
    }
  }

  private buildEntries(rowKey: string, columnFamily: ColumnFamily, data: MetricData): Array<{ column: string; value: string | Buffer }> {
    const entries: Array<{ column: string; value: string | Buffer }> = [];

    if ('value' in data) {
      entries.push({ column: `${columnFamily}:value`, value: String(data.value) });
    }
    if ('unit' in data && data.unit) {
      entries.push({ column: `${columnFamily}:unit`, value: data.unit });
    }
    if ('currency' in data && data.currency) {
      entries.push({ column: `${columnFamily}:currency`, value: data.currency });
    }
    if ('device' in data && data.device) {
      entries.push({ column: `${columnFamily}:device`, value: data.device });
    }
    if ('accountId' in data && data.accountId) {
      entries.push({ column: `${columnFamily}:account_id`, value: data.accountId });
    }
    if ('transactionId' in data && data.transactionId) {
      entries.push({ column: `${columnFamily}:transaction_id`, value: data.transactionId });
    }
    if ('category' in data && data.category) {
      entries.push({ column: `${columnFamily}:category`, value: data.category });
    }
    if ('action' in data && data.action) {
      entries.push({ column: `${columnFamily}:action`, value: data.action });
    }
    if ('feature' in data && data.feature) {
      entries.push({ column: `${columnFamily}:feature`, value: data.feature });
    }
    if ('sessionId' in data && data.sessionId) {
      entries.push({ column: `${columnFamily}:session_id`, value: data.sessionId });
    }
    if ('metadata' in data && data.metadata) {
      entries.push({ column: `${columnFamily}:metadata`, value: JSON.stringify(data.metadata) });
    }
    if ('quality' in data && data.quality !== undefined) {
      entries.push({ column: `${columnFamily}:quality`, value: String(data.quality) });
    }

    return entries;
  }

  private buildFilter(options: QueryOptions): Filter | undefined {
    if (!options.columnFamilies && !options.columns) {
      return undefined;
    }

    const families = options.columns
      ? Object.keys(options.columns)
      : options.columnFamilies || [];

    if (families.length === 0) {
      return undefined;
    }

    return {
      column: families.map(f => `${f}:`)
    };
  }

  private mapRows(rows: Row[]): BigtableRow[] {
    return rows.map(row => this.mapRow(row));
  }

  private mapRow(row: Row): BigtableRow {
    const cells: BigtableCell[] = [];

    for (const [familyName, columns] of Object.entries(row.data)) {
      for (const [qualifier, cellArray] of Object.entries(columns)) {
        for (const cell of cellArray) {
          cells.push({
            qualifier,
            value: cell.value as Buffer,
            timestamp: cell.timestamp,
            family: familyName
          });
        }
      }
    }

    return {
      key: row.id,
      cells
    };
  }

  private getUserIdHashPrefix(userId: string): string {
    // Import and use the hash function from row-key module
    const { generateUserIdHashPrefix } = require('./row-key');
    return generateUserIdHashPrefix(userId);
  }

  private async executeWithRetry<T>(
    fn: () => Promise<T>,
    retry: boolean = true,
    maxRetries: number = 3
  ): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error as Error;
        if (!retry || attempt === maxRetries) {
          break;
        }
        const delay = this.config.retryDelayMs * Math.pow(2, attempt);
        this.logger.warn(`Retry attempt ${attempt + 1}/${maxRetries} after ${delay}ms`, { error: lastError.message });
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }

    throw lastError;
  }

  private updateReadLatency(latencyMs: number): void {
    const totalReads = this.metrics.totalReads;
    this.metrics.avgReadLatencyMs = 
      (this.metrics.avgReadLatencyMs * totalReads + latencyMs) / (totalReads + 1);
  }

  private updateWriteLatency(latencyMs: number): void {
    const totalWrites = this.metrics.totalWrites;
    this.metrics.avgWriteLatencyMs = 
      (this.metrics.avgWriteLatencyMs * totalWrites + latencyMs) / (totalWrites + 1);
  }

  private wrapError(
    message: string,
    type: BigtableErrorType,
    cause: Error
  ): BigtableError {
    const retryable = this.isRetryableError(cause);
    return new BigtableError(message, type, cause, undefined, retryable);
  }

  private isRetryableError(error: Error): boolean {
    const retryableCodes = ['UNAVAILABLE', 'DEADLINE_EXCEEDED', 'RESOURCE_EXHAUSTED'];
    const errorString = error.message || '';
    return retryableCodes.some(code => errorString.includes(code));
  }
}

/**
 * Factory function to create a BigtableClient
 * 
 * @param config - Bigtable configuration
 * @param logger - Optional custom logger
 * @returns New BigtableClient instance
 */
export function createBigtableClient(
  config: Partial<BigtableConfig>,
  logger?: BigtableLogger
): BigtableClient {
  return new BigtableClient(config, logger);
}
