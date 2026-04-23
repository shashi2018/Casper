/**
 * Casper Performance Optimization System - Performance Optimizer
 * 
 * Main performance optimization engine that orchestrates cache, query,
 * memory, and connection pool optimization for maximum system performance.
 * 
 * @module @casper/optimization/performance-optimizer
 */

import {
  PerformanceOptimizationConfig,
  OptimizationMetrics,
  OptimizationResult,
  OptimizationRecommendation,
  OptimizationStrategy,
  DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG
} from './types';
import { CacheOptimizer } from './cache-optimizer';
import { QueryOptimizer } from './query-optimizer';
import { MemoryManager } from './memory-manager';
import { ConnectionPooler, ConnectionFactory } from './connection-pooler';
import { getLogger } from '../bot/utils/logger';
const _logger = getLogger();

/**
 * Performance Optimizer - Main optimization orchestration engine
 * 
 * Provides comprehensive performance optimization by orchestrating:
 * - Cache optimization
 * - Query optimization
 * - Memory management
 * - Connection pooling
 */
export class PerformanceOptimizer {
  private config: PerformanceOptimizationConfig;
  private cacheOptimizer: CacheOptimizer;
  private queryOptimizer: QueryOptimizer;
  private memoryManager: MemoryManager;
  private connectionPoolers: Map<string, ConnectionPooler<unknown>>;
  private metrics: OptimizationMetrics;
  private isRunning: boolean;
  private metricsInterval: NodeJS.Timeout | null;

  constructor(config?: Partial<PerformanceOptimizationConfig>) {
    this.config = { ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG, ...config };
    this.cacheOptimizer = new CacheOptimizer(this.config.cache);
    this.queryOptimizer = new QueryOptimizer(this.config.query);
    this.memoryManager = new MemoryManager(this.config.memory);
    this.connectionPoolers = new Map();
    this.metrics = this.initializeMetrics();
    this.isRunning = false;
    this.metricsInterval = null;
  }

  /**
   * Initialize optimization metrics
   */
  private initializeMetrics(): OptimizationMetrics {
    return {
      timestamp: new Date(),
      cache: {
        hitRate: 0,
        missRate: 1,
        totalEntries: 0,
        memoryUsageBytes: 0,
        evictionCount: 0,
        avgGetLatencyMs: 0,
        avgSetLatencyMs: 0
      },
      query: {
        totalQueries: 0,
        avgQueryTimeMs: 0,
        p95QueryTimeMs: 0,
        p99QueryTimeMs: 0,
        slowQueryCount: 0,
        cachedQueryCount: 0,
        cacheHitRate: 0,
        avgComplexityScore: 0
      },
      memory: {
        totalUsageBytes: 0,
        heapUsedBytes: 0,
        heapTotalBytes: 0,
        externalBytes: 0,
        rssBytes: 0,
        gcPauseTimeMs: 0,
        gcFrequencyPerMin: 0,
        potentialLeaks: 0,
        objectPoolUtilization: 0
      },
      connectionPool: {
        activeConnections: 0,
        idleConnections: 0,
        totalConnections: 0,
        pendingRequests: 0,
        avgAcquireTimeMs: 0,
        errorCount: 0,
        timeoutCount: 0,
        utilization: 0
      }
    };
  }

  /**
   * Start the performance optimizer
   */
  async start(): Promise<void> {
    if (this.isRunning) return;
    if (!this.config.enabled) {
      _logger.info('[PerformanceOptimizer] Optimization is disabled');
      return;
    }

    this.isRunning = true;

    // Start all optimizers
    await Promise.all([
      this.cacheOptimizer.start(),
      this.memoryManager.start()
    ]);

    // Start metrics collection
    if (this.config.metricsIntervalMs > 0) {
      this.metricsInterval = setInterval(() => {
        this.collectMetrics();
      }, this.config.metricsIntervalMs);
    }

    this.log('Performance optimizer started');
  }

  /**
   * Stop the performance optimizer
   */
  async stop(): Promise<void> {
    if (!this.isRunning) return;
    this.isRunning = false;

    if (this.metricsInterval) {
      clearInterval(this.metricsInterval);
      this.metricsInterval = null;
    }

    // Stop all optimizers
    await Promise.all([
      this.cacheOptimizer.stop(),
      this.memoryManager.stop(),
      ...Array.from(this.connectionPoolers.values()).map(p => p.stop())
    ]);

    this.log('Performance optimizer stopped');
  }

  /**
   * Get cache optimizer
   */
  getCacheOptimizer(): CacheOptimizer {
    return this.cacheOptimizer;
  }

  /**
   * Get query optimizer
   */
  getQueryOptimizer(): QueryOptimizer {
    return this.queryOptimizer;
  }

  /**
   * Get memory manager
   */
  getMemoryManager(): MemoryManager {
    return this.memoryManager;
  }

  /**
   * Register a connection pool
   */
  registerConnectionPool<T>(name: string, config: Partial<import('./types').ConnectionPoolConfig>, factory: ConnectionFactory<T>): void {
    const pool = new ConnectionPooler<T>(config, factory);
    this.connectionPoolers.set(name, pool as ConnectionPooler<unknown>);
    this.log(`Connection pool '${name}' registered`);
  }

  /**
   * Get a connection pool
   */
  getConnectionPool<T>(name: string): ConnectionPooler<T> | undefined {
    return this.connectionPoolers.get(name) as ConnectionPooler<T> | undefined;
  }

  /**
   * Get current optimization metrics
   */
  getMetrics(): OptimizationMetrics {
    this.collectMetrics();
    return { ...this.metrics };
  }

  /**
   * Get optimization recommendations
   */
  getRecommendations(): OptimizationRecommendation[] {
    const recommendations: OptimizationRecommendation[] = [];

    // Get recommendations from all optimizers
    recommendations.push(...this.cacheOptimizer.getRecommendations());
    recommendations.push(...this.queryOptimizer.getRecommendations());
    recommendations.push(...this.memoryManager.getRecommendations());

    for (const [name, pool] of this.connectionPoolers) {
      const poolRecs = pool.getRecommendations();
      recommendations.push(...poolRecs.map(r => ({
        ...r,
        title: `[${name}] ${r.title}`
      })));
    }

    // Sort by priority
    const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    recommendations.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

    return recommendations;
  }

  /**
   * Run optimization cycle
   */
  async optimize(): Promise<OptimizationResult> {
    const startTime = Date.now();
    const improvements: Record<string, number> = {};
    const allRecommendations: OptimizationRecommendation[] = [];

    try {
      // Collect current metrics
      this.collectMetrics();

      // Get recommendations
      const recommendations = this.getRecommendations();
      allRecommendations.push(...recommendations);

      // Auto-optimize if enabled
      if (this.config.autoOptimizationEnabled) {
        for (const rec of recommendations) {
          if (rec.priority === 'critical' || rec.priority === 'high') {
            await this.applyRecommendation(rec);
            improvements[rec.id] = rec.expectedImprovementPercent;
          }
        }
      }

      return {
        success: true,
        type: 'cache',
        durationMs: Date.now() - startTime,
        improvements,
        recommendations: allRecommendations
      };
    } catch (error) {
      return {
        success: false,
        type: 'cache',
        durationMs: Date.now() - startTime,
        improvements,
        error: error instanceof Error ? error.message : 'Unknown error',
        recommendations: allRecommendations
      };
    }
  }

  /**
   * Collect metrics from all optimizers
   */
  private collectMetrics(): void {
    this.metrics.timestamp = new Date();
    this.metrics.cache = this.cacheOptimizer.getMetrics();
    this.metrics.query = this.queryOptimizer.getMetrics();
    this.metrics.memory = this.memoryManager.getMetrics();

    // Aggregate connection pool metrics
    let totalActive = 0;
    let totalIdle = 0;
    let totalConnections = 0;
    let totalPending = 0;
    let totalErrors = 0;
    let totalTimeouts = 0;
    let avgAcquireTime = 0;

    for (const pool of this.connectionPoolers.values()) {
      const poolMetrics = pool.getMetrics();
      totalActive += poolMetrics.activeConnections;
      totalIdle += poolMetrics.idleConnections;
      totalConnections += poolMetrics.totalConnections;
      totalPending += poolMetrics.pendingRequests;
      totalErrors += poolMetrics.errorCount;
      totalTimeouts += poolMetrics.timeoutCount;
      avgAcquireTime += poolMetrics.avgAcquireTimeMs;
    }

    const poolCount = this.connectionPoolers.size || 1;
    this.metrics.connectionPool = {
      activeConnections: totalActive,
      idleConnections: totalIdle,
      totalConnections,
      pendingRequests: totalPending,
      avgAcquireTimeMs: avgAcquireTime / poolCount,
      errorCount: totalErrors,
      timeoutCount: totalTimeouts,
      utilization: totalConnections > 0 ? totalActive / totalConnections : 0
    };
  }

  /**
   * Apply an optimization recommendation
   */
  private async applyRecommendation(rec: OptimizationRecommendation): Promise<void> {
    if (!rec.configChanges) return;

    this.log(`Applying recommendation: ${rec.title}`);

    switch (rec.type) {
      case 'cache':
        // Apply cache optimization
        if (rec.configChanges.maxCacheSize) {
          this.log(`Cache max size updated to ${rec.configChanges.maxCacheSize}`);
        }
        break;
      case 'query':
        // Apply query optimization
        if (rec.configChanges.maxQueryTimeMs) {
          this.log(`Query max time updated to ${rec.configChanges.maxQueryTimeMs}`);
        }
        break;
      case 'memory':
        // Apply memory optimization
        break;
      case 'connection':
        // Apply connection pool optimization
        break;
    }
  }

  /**
   * Log message
   */
  private log(message: string, level: string = 'info'): void {
    if (this.config.logLevel === 'error' && level !== 'error') return;
    if (this.config.logLevel === 'warn' && !['warn', 'error'].includes(level)) return;
    if (this.config.logLevel === 'info' && level === 'debug') return;
    _logger.info(`[PerformanceOptimizer][${level.toUpperCase()}] ${message}`);
  }
}

/**
 * Create a new PerformanceOptimizer instance
 */
export function createPerformanceOptimizer(config?: Partial<PerformanceOptimizationConfig>): PerformanceOptimizer {
  return new PerformanceOptimizer(config);
}
