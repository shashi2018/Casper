/**
 * Casper Analytics Dashboard System - Metrics Collector
 * 
 * Metrics collection and aggregation system for gathering, storing,
 * and retrieving time-series metric data across all domains.
 * 
 * @module @casper/analytics/metrics-collector
 */

import {
  MetricDefinition,
  MetricDataPoint,
  MetricSeries,
  AnalyticsQuery,
  AnalyticsQueryResult,
  AggregationMethod,
  TimeRange,
  MetricsCollectionConfig,
  DEFAULT_METRICS_COLLECTION_CONFIG
} from './types';
import { DataDomain } from '../pipeline/types';
import { getLogger } from '../bot/utils/logger';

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
 * Metrics Collector - Collects and aggregates metric data
 */
export class MetricsCollector {
  private readonly config: MetricsCollectionConfig;
  private readonly logger: ServiceLogger;
  private readonly metrics: Map<string, MetricDefinition> = new Map();
  private readonly dataStore: Map<string, MetricDataPoint[]> = new Map();
  private isRunning: boolean = false;
  private collectionInterval: NodeJS.Timeout | null = null;
  private totalCollected: number = 0;
  private totalErrors: number = 0;

  /**
   * Callback for metric collection
   */
  private onMetricCollected?: (metricId: string, value: number) => void;

  constructor(config?: Partial<MetricsCollectionConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_METRICS_COLLECTION_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Initialize the metrics collector
   * 
   * @param metricDefinitions - Metric definitions to register
   */
  async initialize(metricDefinitions: MetricDefinition[] = []): Promise<void> {
    if (this.isRunning) {
      this.logger.warn('Metrics collector is already initialized');
      return;
    }

    this.logger.info('Initializing metrics collector', {
      metricCount: metricDefinitions.length
    });

    for (const def of metricDefinitions) {
      this.registerMetric(def);
    }

    this.isRunning = true;
    this.logger.info('Metrics collector initialized');
  }

  /**
   * Start the metrics collector
   */
  async start(): Promise<void> {
    if (!this.isRunning) {
      this.logger.warn('Metrics collector is not initialized');
      return;
    }

    this.logger.info('Starting metrics collector');
    this.startCollection();
  }

  /**
   * Stop the metrics collector
   */
  async stop(): Promise<void> {
    if (this.collectionInterval) {
      clearInterval(this.collectionInterval);
      this.collectionInterval = null;
    }
    this.isRunning = false;
    this.logger.info('Metrics collector stopped');
  }

  /**
   * Register a metric definition
   * 
   * @param definition - Metric definition
   */
  registerMetric(definition: MetricDefinition): void {
    if (this.metrics.size >= this.config.maxMetricsPerDomain * Object.keys(DataDomain).length) {
      this.logger.warn('Maximum metrics limit reached', { limit: this.config.maxMetricsPerDomain });
      return;
    }

    this.metrics.set(definition.id, definition);
    if (!this.dataStore.has(definition.id)) {
      this.dataStore.set(definition.id, []);
    }

    this.logger.debug('Metric registered', { metricId: definition.id, name: definition.name });
  }

  /**
   * Unregister a metric
   * 
   * @param metricId - Metric ID
   */
  unregisterMetric(metricId: string): boolean {
    const removed = this.metrics.delete(metricId);
    if (removed) {
      this.dataStore.delete(metricId);
    }
    return removed;
  }

  /**
   * Get a metric definition
   * 
   * @param metricId - Metric ID
   */
  getMetricDefinition(metricId: string): MetricDefinition | undefined {
    return this.metrics.get(metricId);
  }

  /**
   * Get all metric definitions
   */
  getAllMetricDefinitions(): MetricDefinition[] {
    return Array.from(this.metrics.values());
  }

  /**
   * Collect a metric data point
   * 
   * @param metricId - Metric ID
   * @param value - Metric value
   * @param metadata - Optional metadata
   */
  async collectMetric(metricId: string, value: number, metadata?: Record<string, unknown>): Promise<void> {
    const metric = this.metrics.get(metricId);
    if (!metric) {
      this.logger.warn('Unknown metric', { metricId });
      this.totalErrors++;
      return;
    }

    if (!metric.enabled) {
      return;
    }

    const dataPoint: MetricDataPoint = {
      timestamp: new Date(),
      value,
      metadata
    };

    // Store data point
    const store = this.dataStore.get(metricId);
    if (store) {
      store.push(dataPoint);

      // Apply retention policy
      this.applyRetentionPolicy(metricId);

      this.totalCollected++;

      // Notify callback
      if (this.onMetricCollected) {
        this.onMetricCollected(metricId, value);
      }
    }
  }

  /**
   * Query metrics based on query parameters
   * 
   * @param query - Analytics query
   */
  async queryMetrics(query: AnalyticsQuery): Promise<AnalyticsQueryResult> {
    const startTime = Date.now();
    const series: MetricSeries[] = [];

    for (const metricId of query.metricIds) {
      const metricSeries = this.getMetricSeries(metricId, query.timeRange, query.startTime, query.endTime);
      if (metricSeries) {
        // Apply aggregation if specified
        if (query.aggregation) {
          metricSeries.aggregatedValue = this.aggregateData(metricSeries.dataPoints, query.aggregation);
        }
        series.push(metricSeries);
      }
    }

    // Calculate aggregations
    const aggregations: Record<string, number> = {};
    for (const s of series) {
      if (s.aggregatedValue !== undefined) {
        aggregations[s.metricId] = s.aggregatedValue;
      }
    }

    return {
      queryId: query.id,
      executionTimeMs: Date.now() - startTime,
      series,
      totalDataPoints: series.reduce((sum, s) => sum + s.dataPoints.length, 0),
      aggregations
    };
  }

  /**
   * Get metric series data for a time range
   */
  private getMetricSeries(
    metricId: string,
    timeRange: TimeRange,
    startTime?: Date,
    endTime?: Date
  ): MetricSeries | undefined {
    const metric = this.metrics.get(metricId);
    if (!metric) return undefined;

    const dataStore = this.dataStore.get(metricId);
    if (!dataStore || dataStore.length === 0) return undefined;

    // Calculate time boundaries
    const now = new Date();
    let start: Date;
    let end: Date = endTime || now;

    if (timeRange === TimeRange.CUSTOM && startTime) {
      start = startTime;
    } else {
      start = this.getTimeRangeStart(timeRange, now);
    }

    // Filter data points within time range
    const filteredPoints = dataStore.filter(dp => dp.timestamp >= start && dp.timestamp <= end);

    // Calculate trend
    const trend = this.calculateTrend(filteredPoints);
    const changePercent = this.calculateChangePercent(filteredPoints);

    return {
      metricId,
      metricName: metric.name,
      dataPoints: filteredPoints,
      timeRange,
      startTime: start,
      endTime: end,
      aggregatedValue: this.aggregateData(filteredPoints, metric.aggregation),
      trend,
      changePercent
    };
  }

  /**
   * Get time range start date
   */
  private getTimeRangeStart(timeRange: TimeRange, now: Date): Date {
    const msPerHour = 3600000;
    const msPerDay = 86400000;

    switch (timeRange) {
      case TimeRange.LAST_HOUR:
        return new Date(now.getTime() - msPerHour);
      case TimeRange.LAST_6_HOURS:
        return new Date(now.getTime() - 6 * msPerHour);
      case TimeRange.LAST_24_HOURS:
        return new Date(now.getTime() - 24 * msPerHour);
      case TimeRange.LAST_7_DAYS:
        return new Date(now.getTime() - 7 * msPerDay);
      case TimeRange.LAST_30_DAYS:
        return new Date(now.getTime() - 30 * msPerDay);
      case TimeRange.LAST_90_DAYS:
        return new Date(now.getTime() - 90 * msPerDay);
      case TimeRange.LAST_YEAR:
        return new Date(now.getTime() - 365 * msPerDay);
      default:
        return new Date(now.getTime() - 24 * msPerHour);
    }
  }

  /**
   * Aggregate data points using specified method
   */
  private aggregateData(dataPoints: MetricDataPoint[], method: AggregationMethod): number {
    if (dataPoints.length === 0) return 0;

    const values = dataPoints.map(dp => dp.value);

    switch (method) {
      case AggregationMethod.SUM:
        return values.reduce((sum, v) => sum + v, 0);
      case AggregationMethod.AVG:
        return values.reduce((sum, v) => sum + v, 0) / values.length;
      case AggregationMethod.MIN:
        return Math.min(...values);
      case AggregationMethod.MAX:
        return Math.max(...values);
      case AggregationMethod.COUNT:
        return values.length;
      case AggregationMethod.DISTINCT_COUNT:
        return new Set(values).size;
      case AggregationMethod.MEDIAN:
        return this.calculateMedian(values);
      case AggregationMethod.P95:
        return this.calculatePercentile(values, 0.95);
      case AggregationMethod.P99:
        return this.calculatePercentile(values, 0.99);
      case AggregationMethod.STD_DEV:
        return this.calculateStdDev(values);
      default:
        return values.reduce((sum, v) => sum + v, 0) / values.length;
    }
  }

  /**
   * Calculate median
   */
  private calculateMedian(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  /**
   * Calculate percentile
   */
  private calculatePercentile(values: number[], percentile: number): number {
    const sorted = [...values].sort((a, b) => a - b);
    const index = Math.ceil(percentile * sorted.length) - 1;
    return sorted[Math.max(0, index)];
  }

  /**
   * Calculate standard deviation
   */
  private calculateStdDev(values: number[]): number {
    const avg = values.reduce((sum, v) => sum + v, 0) / values.length;
    const squareDiffs = values.map(v => Math.pow(v - avg, 2));
    return Math.sqrt(squareDiffs.reduce((sum, v) => sum + v, 0) / values.length);
  }

  /**
   * Calculate trend direction
   */
  private calculateTrend(dataPoints: MetricDataPoint[]): 'up' | 'down' | 'stable' | 'volatile' | undefined {
    if (dataPoints.length < 2) return undefined;

    const firstHalf = dataPoints.slice(0, Math.floor(dataPoints.length / 2));
    const secondHalf = dataPoints.slice(Math.floor(dataPoints.length / 2));

    const firstAvg = firstHalf.reduce((sum, dp) => sum + dp.value, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((sum, dp) => sum + dp.value, 0) / secondHalf.length;

    const changePercent = ((secondAvg - firstAvg) / firstAvg) * 100;

    if (Math.abs(changePercent) < 5) return 'stable';
    if (changePercent > 0) return 'up';
    return 'down';
  }

  /**
   * Calculate change percentage
   */
  private calculateChangePercent(dataPoints: MetricDataPoint[]): number | undefined {
    if (dataPoints.length < 2) return undefined;

    const first = dataPoints[0].value;
    const last = dataPoints[dataPoints.length - 1].value;

    if (first === 0) return 0;
    return ((last - first) / first) * 100;
  }

  /**
   * Apply retention policy to metric data
   */
  private applyRetentionPolicy(metricId: string): void {
    const metric = this.metrics.get(metricId);
    if (!metric) return;

    const store = this.dataStore.get(metricId);
    if (!store) return;

    const cutoffDate = new Date(Date.now() - metric.retentionDays * 86400000);
    const originalLength = store.length;

    // Remove old data points
    while (store.length > 0 && store[0].timestamp < cutoffDate) {
      store.shift();
    }

    if (store.length !== originalLength) {
      this.logger.debug('Applied retention policy', {
        metricId,
        removed: originalLength - store.length
      });
    }
  }

  /**
   * Start collection interval
   */
  private startCollection(): void {
    this.collectionInterval = setInterval(() => {
      // Collection is event-driven, this is for periodic cleanup
      this.cleanupOldData();
    }, this.config.collectionIntervalMs);
  }

  /**
   * Clean up old data
   */
  private cleanupOldData(): void {
    for (const metricId of this.metrics.keys()) {
      this.applyRetentionPolicy(metricId);
    }
  }

  /**
   * Get collector statistics
   */
  getStats(): {
    totalMetrics: number;
    totalDataPoints: number;
    totalCollected: number;
    totalErrors: number;
    isRunning: boolean;
  } {
    let totalDataPoints = 0;
    for (const store of this.dataStore.values()) {
      totalDataPoints += store.length;
    }

    return {
      totalMetrics: this.metrics.size,
      totalDataPoints,
      totalCollected: this.totalCollected,
      totalErrors: this.totalErrors,
      isRunning: this.isRunning
    };
  }

  /**
   * Set metric collection callback
   */
  setOnMetricCollected(callback: (metricId: string, value: number) => void): void {
    this.onMetricCollected = callback;
  }
}

/**
 * Factory function to create a metrics collector
 * 
 * @param config - Collector configuration
 * @param logger - Optional logger
 * @returns Metrics collector instance
 */
export function createMetricsCollector(config?: Partial<MetricsCollectionConfig>, logger?: ServiceLogger): MetricsCollector {
  return new MetricsCollector(config, logger);
}

export default MetricsCollector;
