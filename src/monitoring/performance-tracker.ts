/**
 * Casper Performance Monitoring System - Performance Tracker
 * 
 * Performance metrics tracking system for measuring operation durations,
 * throughput, latency percentiles, and resource utilization.
 * 
 * @module @casper/monitoring/performance-tracker
 */

import {
  PerformanceMetric,
  PerformanceTrackerResult,
  PerformanceTrackerConfig,
  DEFAULT_PERFORMANCE_TRACKER_CONFIG
} from './types';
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
 * Performance Tracker - Tracks operation performance metrics
 */
export class PerformanceTracker {
  private readonly config: PerformanceTrackerConfig;
  private readonly logger: ServiceLogger;
  private readonly metrics: PerformanceMetric[] = [];
  private readonly operationTimings: Map<string, number[]> = new Map();
  private isRunning: boolean = false;

  constructor(config?: Partial<PerformanceTrackerConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_PERFORMANCE_TRACKER_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Initialize the performance tracker
   */
  async initialize(): Promise<void> {
    this.logger.info('Initializing performance tracker');
    this.isRunning = true;
  }

  /**
   * Stop the performance tracker
   */
  async stop(): Promise<void> {
    this.isRunning = false;
    this.logger.info('Performance tracker stopped');
  }

  /**
   * Start timing an operation
   * 
   * @param operation - Operation name
   * @returns Timer function to call when operation completes
   */
  startTimer(operation: string): () => PerformanceTrackerResult {
    const startTime = Date.now();

    return (status: 'success' | 'error' = 'success', errorMessage?: string, metadata?: Record<string, unknown>): PerformanceTrackerResult => {
      const durationMs = Date.now() - startTime;
      const result: PerformanceTrackerResult = {
        operation,
        durationMs,
        status,
        errorMessage,
        metadata,
        timestamp: new Date()
      };

      this.recordResult(result);
      return result;
    };
  }

  /**
   * Record a performance result
   * 
   * @param result - Performance tracker result
   */
  recordResult(result: PerformanceTrackerResult): void {
    if (!this.config.enabled) return;

    // Store timing
    const timings = this.operationTimings.get(result.operation) || [];
    timings.push(result.durationMs);
    this.operationTimings.set(result.operation, timings);

    // Create metrics
    const metric: PerformanceMetric = {
      name: `${result.operation}_duration_ms`,
      value: result.durationMs,
      unit: 'ms',
      timestamp: result.timestamp,
      labels: { status: result.status }
    };

    this.metrics.push(metric);

    // Apply retention policy
    this.applyRetentionPolicy();

    this.logger.debug('Performance result recorded', {
      operation: result.operation,
      durationMs: result.durationMs,
      status: result.status
    });
  }

  /**
   * Record a custom metric
   * 
   * @param metric - Performance metric
   */
  recordMetric(metric: PerformanceMetric): void {
    if (!this.config.enabled) return;

    this.metrics.push(metric);
    this.applyRetentionPolicy();
  }

  /**
   * Get operation statistics
   * 
   * @param operation - Operation name
   */
  getOperationStats(operation: string): {
    count: number;
    min: number;
    max: number;
    avg: number;
    p50: number;
    p95: number;
    p99: number;
  } | null {
    const timings = this.operationTimings.get(operation);
    if (!timings || timings.length === 0) return null;

    const sorted = [...timings].sort((a, b) => a - b);
    const sum = sorted.reduce((acc, v) => acc + v, 0);

    return {
      count: sorted.length,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      avg: sum / sorted.length,
      p50: sorted[Math.floor(sorted.length * 0.5)],
      p95: sorted[Math.floor(sorted.length * 0.95)],
      p99: sorted[Math.floor(sorted.length * 0.99)]
    };
  }

  /**
   * Get all recorded metrics
   * 
   * @param limit - Maximum metrics to return
   */
  getMetrics(limit: number = 1000): PerformanceMetric[] {
    return this.metrics.slice(-limit);
  }

  /**
   * Get all tracked operations
   */
  getTrackedOperations(): string[] {
    return Array.from(this.operationTimings.keys());
  }

  /**
   * Apply retention policy
   */
  private applyRetentionPolicy(): void {
    const cutoffTime = Date.now() - this.config.retentionMs;

    // Remove old metrics
    while (this.metrics.length > 0 && this.metrics[0].timestamp.getTime() < cutoffTime) {
      this.metrics.shift();
    }

    // Enforce max stored metrics
    while (this.metrics.length > this.config.maxMetricsStored) {
      this.metrics.shift();
    }
  }

  /**
   * Clear all metrics
   */
  clearMetrics(): void {
    this.metrics.length = 0;
    this.operationTimings.clear();
  }

  /**
   * Get tracker statistics
   */
  getStats(): {
    totalMetrics: number;
    trackedOperations: number;
    isRunning: boolean;
  } {
    return {
      totalMetrics: this.metrics.length,
      trackedOperations: this.operationTimings.size,
      isRunning: this.isRunning
    };
  }
}

/**
 * Factory function to create a performance tracker
 * 
 * @param config - Tracker configuration
 * @param logger - Optional logger
 * @returns Performance tracker instance
 */
export function createPerformanceTracker(config?: Partial<PerformanceTrackerConfig>, logger?: ServiceLogger): PerformanceTracker {
  return new PerformanceTracker(config, logger);
}

export default PerformanceTracker;
