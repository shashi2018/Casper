/**
 * Casper Integration Layer - Multi-Source Data Aggregator
 * 
 * Aggregates data from multiple integration sources across domains
 * with support for parallel fetching, deduplication, and error handling.
 * 
 * @module @casper/integrations/unified/aggregator
 */

import {
  DataDomain,
  UnifiedDataPoint,
  DataQuality,
  DataFreshness,
  PipelineError
} from '../../pipeline/types';

import {
  AggregationResult,
  AggregationSourceResult,
  AggregationConfig,
  IntegrationClient,
  IntegrationQuery,
  IntegrationStatus
} from './types';
import { getLogger } from '../../bot/utils/logger';

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); },
  debug: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.debug(msg, meta ?? {}); }
};

/**
 * Generate unique aggregation ID
 */
function generateAggregationId(): string {
  return `agg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Multi-Source Data Aggregator
 */
export class DataAggregator {
  private config: AggregationConfig;
  private readonly logger: ServiceLogger;
  private readonly clients: Map<string, IntegrationClient> = new Map();

  /**
   * Create a new data aggregator
   * 
   * @param config - Aggregation configuration
   * @param logger - Optional logger
   */
  constructor(config: AggregationConfig, logger?: ServiceLogger) {
    this.config = config;
    this.logger = logger || defaultLogger;
  }

  /**
   * Register an integration client
   * 
   * @param client - Integration client to register
   */
  registerClient(client: IntegrationClient): void {
    this.clients.set(client.getId(), client);
    this.logger.debug('Integration client registered', {
      clientId: client.getId(),
      domain: client.getDomain()
    });
  }

  /**
   * Unregister an integration client
   * 
   * @param clientId - Client ID to unregister
   */
  unregisterClient(clientId: string): void {
    this.clients.delete(clientId);
    this.logger.debug('Integration client unregistered', { clientId });
  }

  /**
   * Get client by ID
   * 
   * @param clientId - Client ID
   */
  getClient(clientId: string): IntegrationClient | undefined {
    return this.clients.get(clientId);
  }

  /**
   * Get clients by domain
   * 
   * @param domain - Data domain
   */
  getClientsByDomain(domain: DataDomain): IntegrationClient[] {
    return Array.from(this.clients.values()).filter(c => c.getDomain() === domain);
  }

  /**
   * Aggregate data from all configured sources
   * 
   * @param userId - User ID to aggregate data for
   * @param query - Optional query parameters
   * @returns Aggregation result
   */
  async aggregate(userId: string, query?: Partial<IntegrationQuery>): Promise<AggregationResult> {
    const startTime = Date.now();
    const aggregationId = generateAggregationId();

    this.logger.info('Starting data aggregation', {
      aggregationId,
      userId,
      sourceCount: this.config.sources.length
    });

    const dataByDomain: Record<DataDomain, UnifiedDataPoint[]> = {
      [DataDomain.HEALTH]: [],
      [DataDomain.FINANCIAL]: [],
      [DataDomain.TRAVEL]: [],
      [DataDomain.NEWS]: [],
      [DataDomain.CALENDAR]: [],
      [DataDomain.USER_PROFILE]: [],
      [DataDomain.SYSTEM]: []
    };

    const sourceResults: AggregationSourceResult[] = [];
    const errors: string[] = [];

    // Fetch data from sources
    if (this.config.parallelFetching) {
      const results = await this.fetchSourcesInParallel(userId, query);
      sourceResults.push(...results.sourceResults);
      errors.push(...results.errors);

      // Merge data by domain
      for (const result of results.sourceResults) {
        if (result.status === 'success' || result.status === 'partial') {
          const domain = result.dataPoints[0]?.domain;
          if (domain && dataByDomain[domain]) {
            let points = result.dataPoints;
            
            // Apply max data points limit
            if (points.length > this.config.maxDataPointsPerDomain) {
              points = points.slice(0, this.config.maxDataPointsPerDomain);
            }

            // Apply deduplication if enabled
            if (this.config.deduplicationEnabled) {
              points = this.deduplicateDataPoints(points);
            }

            dataByDomain[domain].push(...points);
          }
        }
      }
    } else {
      // Sequential fetching
      for (const sourceId of this.config.sources) {
        const result = await this.fetchSource(sourceId, userId, query);
        sourceResults.push(result);

        if (result.status === 'failed') {
          errors.push(`Source ${sourceId} failed: ${result.error}`);
        } else if (result.dataPoints.length > 0) {
          const domain = result.dataPoints[0]?.domain;
          if (domain && dataByDomain[domain]) {
            let points = result.dataPoints;
            if (points.length > this.config.maxDataPointsPerDomain) {
              points = points.slice(0, this.config.maxDataPointsPerDomain);
            }
            if (this.config.deduplicationEnabled) {
              points = this.deduplicateDataPoints(points);
            }
            dataByDomain[domain].push(...points);
          }
        }
      }
    }

    const totalDataPoints = Object.values(dataByDomain).reduce((sum, arr) => sum + arr.length, 0);
    const durationMs = Date.now() - startTime;

    const result: AggregationResult = {
      id: aggregationId,
      userId,
      dataByDomain,
      sourceResults,
      totalDataPoints,
      status: errors.length === 0 ? 'success' : 'partial',
      errors,
      durationMs,
      generatedAt: new Date()
    };

    this.logger.info('Data aggregation completed', {
      aggregationId,
      totalDataPoints,
      status: result.status,
      errorCount: errors.length,
      durationMs
    });

    return result;
  }

  /**
   * Fetch data from sources in parallel
   */
  private async fetchSourcesInParallel(
    userId: string,
    query?: Partial<IntegrationQuery>
  ): Promise<{ sourceResults: AggregationSourceResult[]; errors: string[] }> {
    const sourceResults: AggregationSourceResult[] = [];
    const errors: string[] = [];

    // Limit concurrent requests
    const chunks = this.chunkArray(this.config.sources, this.config.maxConcurrentSources);

    for (const chunk of chunks) {
      const promises = chunk.map(sourceId => this.fetchSource(sourceId, userId, query));
      const results = await Promise.allSettled(promises);

      for (const result of results) {
        if (result.status === 'fulfilled') {
          sourceResults.push(result.value);
          if (result.value.status === 'failed' && result.value.error) {
            errors.push(`Source ${result.value.sourceId} failed: ${result.value.error}`);
          }
        } else {
          errors.push(`Source fetch failed: ${(result.reason as Error).message}`);
        }
      }
    }

    return { sourceResults, errors };
  }

  /**
   * Fetch data from a single source
   */
  private async fetchSource(
    sourceId: string,
    userId: string,
    query?: Partial<IntegrationQuery>
  ): Promise<AggregationSourceResult> {
    const startTime = Date.now();
    const client = this.clients.get(sourceId);

    if (!client) {
      return {
        sourceId,
        sourceName: sourceId,
        domain: DataDomain.SYSTEM,
        dataPoints: [],
        status: 'failed',
        error: `Client ${sourceId} not found`,
        recordCount: 0,
        durationMs: Date.now() - startTime,
        freshness: DataFreshness.STALE
      };
    }

    try {
      // Check client status
      if (client.getStatus() !== IntegrationStatus.ACTIVE) {
        return {
          sourceId,
          sourceName: client.getId(),
          domain: client.getDomain(),
          dataPoints: [],
          status: 'failed',
          error: `Client status: ${client.getStatus()}`,
          recordCount: 0,
          durationMs: Date.now() - startTime,
          freshness: DataFreshness.STALE
        };
      }

      // Build query
      const integrationQuery: IntegrationQuery = {
        userId,
        subType: query?.subType,
        startTime: query?.startTime,
        endTime: query?.endTime,
        maxResults: query?.maxResults,
        filters: query?.filters,
        includeMetadata: query?.includeMetadata
      };

      // Fetch data
      const dataPoints = await client.fetchData(integrationQuery);

      return {
        sourceId,
        sourceName: client.getId(),
        domain: client.getDomain(),
        dataPoints,
        status: dataPoints.length > 0 ? 'success' : 'partial',
        recordCount: dataPoints.length,
        durationMs: Date.now() - startTime,
        freshness: DataFreshness.REAL_TIME
      };
    } catch (error) {
      return {
        sourceId,
        sourceName: client.getId(),
        domain: client.getDomain(),
        dataPoints: [],
        status: 'failed',
        error: (error as Error).message,
        recordCount: 0,
        durationMs: Date.now() - startTime,
        freshness: DataFreshness.STALE
      };
    }
  }

  /**
   * Deduplicate data points
   */
  private deduplicateDataPoints(dataPoints: UnifiedDataPoint[]): UnifiedDataPoint[] {
    if (dataPoints.length === 0) return dataPoints;

    const seen = new Set<string>();
    const unique: UnifiedDataPoint[] = [];

    for (const point of dataPoints) {
      // Create a deduplication key based on domain, subType, and timestamp
      const key = `${point.domain}:${point.subType}:${point.timestamp.getTime()}:${JSON.stringify(point.data)}`;
      
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(point);
      }
    }

    return unique;
  }

  /**
   * Chunk an array into smaller arrays
   */
  private chunkArray<T>(array: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
      chunks.push(array.slice(i, i + size));
    }
    return chunks;
  }

  /**
   * Get aggregation configuration
   */
  getConfig(): AggregationConfig {
    return { ...this.config };
  }

  /**
   * Update aggregation configuration
   * 
   * @param config - New configuration
   */
  updateConfig(config: Partial<AggregationConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get registered source count
   */
  getSourceCount(): number {
    return this.clients.size;
  }

  /**
   * Check if aggregator is ready
   */
  isReady(): boolean {
    const activeClients = Array.from(this.clients.values()).filter(
      c => c.getStatus() === IntegrationStatus.ACTIVE
    );
    return activeClients.length > 0;
  }
}

/**
 * Factory function to create a data aggregator
 * 
 * @param config - Aggregation configuration
 * @param logger - Optional logger
 * @returns Data aggregator instance
 */
export function createDataAggregator(
  config: AggregationConfig,
  logger?: ServiceLogger
): DataAggregator {
  return new DataAggregator(config, logger);
}

/**
 * Create default aggregation configuration
 */
export function createDefaultAggregationConfig(): AggregationConfig {
  return {
    sources: [],
    domains: [
      DataDomain.HEALTH,
      DataDomain.FINANCIAL,
      DataDomain.TRAVEL,
      DataDomain.NEWS
    ],
    timeWindowMs: 24 * 60 * 60 * 1000, // 24 hours
    maxDataPointsPerDomain: 1000,
    deduplicationEnabled: true,
    deduplicationThreshold: 0.9,
    timeoutMs: 30000,
    parallelFetching: true,
    maxConcurrentSources: 5
  };
}

export default DataAggregator;
