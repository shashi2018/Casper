/**
 * Casper Performance Optimization System - Memory Manager
 * 
 * Memory usage optimization including leak detection, object pooling,
 * buffer management, and garbage collection optimization.
 * 
 * @module @casper/optimization/memory-manager
 */

import {
  MemoryOptimizationConfig,
  MemoryMetrics,
  OptimizationStrategy,
  OptimizationRecommendation,
  DEFAULT_MEMORY_OPTIMIZATION_CONFIG
} from './types';
import { getLogger } from '../bot/utils/logger';
const _logger = getLogger();

/**
 * Memory snapshot for leak detection
 */
interface MemorySnapshot {
  timestamp: number;
  heapUsed: number;
  heapTotal: number;
  external: number;
  rss: number;
  objectCount: number;
}

/**
 * Object pool for efficient object reuse
 */
interface ObjectPool<T> {
  factory: () => T;
  reset: (obj: T) => void;
  objects: T[];
  maxSize: number;
  idleTimeout: number;
}

/**
 * Memory Manager - Advanced memory optimization engine
 * 
 * Provides intelligent memory optimization including:
 * - Memory leak detection
 * - Object pooling
 * - Buffer pooling
 * - GC optimization
 * - Memory usage tracking
 */
export class MemoryManager {
  private config: MemoryOptimizationConfig;
  private snapshots: MemorySnapshot[];
  private metrics: MemoryMetrics;
  private pools: Map<string, ObjectPool<unknown>>;
  private isRunning: boolean;
  private gcInterval: NodeJS.Timeout | null;
  private leakCheckInterval: NodeJS.Timeout | null;

  constructor(config?: Partial<MemoryOptimizationConfig>) {
    this.config = { ...DEFAULT_MEMORY_OPTIMIZATION_CONFIG, ...config };
    this.snapshots = [];
    this.metrics = this.initializeMetrics();
    this.pools = new Map();
    this.isRunning = false;
    this.gcInterval = null;
    this.leakCheckInterval = null;
  }

  /**
   * Initialize memory metrics
   */
  private initializeMetrics(): MemoryMetrics {
    return {
      totalUsageBytes: 0,
      heapUsedBytes: 0,
      heapTotalBytes: 0,
      externalBytes: 0,
      rssBytes: 0,
      gcPauseTimeMs: 0,
      gcFrequencyPerMin: 0,
      potentialLeaks: 0,
      objectPoolUtilization: 0
    };
  }

  /**
   * Start the memory manager
   */
  async start(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;

    // Start GC interval
    if (this.config.gcIntervalMs > 0) {
      this.gcInterval = setInterval(() => {
        this.triggerGC();
      }, this.config.gcIntervalMs);
    }

    // Start leak detection
    if (this.config.leakDetectionEnabled) {
      this.leakCheckInterval = setInterval(() => {
        this.checkForLeaks();
      }, 60000);
    }

    this.takeSnapshot();
    this.log('Memory manager started');
  }

  /**
   * Stop the memory manager
   */
  async stop(): Promise<void> {
    if (!this.isRunning) return;
    this.isRunning = false;

    if (this.gcInterval) {
      clearInterval(this.gcInterval);
      this.gcInterval = null;
    }

    if (this.leakCheckInterval) {
      clearInterval(this.leakCheckInterval);
      this.leakCheckInterval = null;
    }

    this.log('Memory manager stopped');
  }

  /**
   * Get current memory metrics
   */
  getMetrics(): MemoryMetrics {
    this.updateMetrics();
    return { ...this.metrics };
  }

  /**
   * Take a memory snapshot
   */
  takeSnapshot(): MemorySnapshot {
    const memUsage = this.getNodeMemoryUsage();
    const snapshot: MemorySnapshot = {
      timestamp: Date.now(),
      heapUsed: memUsage.heapUsed,
      heapTotal: memUsage.heapTotal,
      external: memUsage.external,
      rss: memUsage.rss,
      objectCount: this.getTotalPoolObjects()
    };

    this.snapshots.push(snapshot);
    
    // Keep only last 100 snapshots
    if (this.snapshots.length > 100) {
      this.snapshots.shift();
    }

    return snapshot;
  }

  /**
   * Get optimization recommendations
   */
  getRecommendations(): OptimizationRecommendation[] {
    this.updateMetrics();
    const recommendations: OptimizationRecommendation[] = [];

    const memoryPercent = (this.metrics.rssBytes / this.getMaxMemory()) * 100;
    
    if (memoryPercent > this.config.warningThresholdPercent) {
      recommendations.push({
        id: 'memory-high-usage',
        type: 'memory',
        priority: memoryPercent > this.config.maxMemoryUsagePercent ? 'critical' : 'high',
        title: 'High memory usage detected',
        description: `Memory usage is at ${memoryPercent.toFixed(1)}% of limit`,
        expectedImprovementPercent: 20,
        effort: 'medium',
        action: 'Review memory-intensive operations and consider object pooling',
        configChanges: {
          maxMemoryUsagePercent: this.config.maxMemoryUsagePercent
        }
      });
    }

    if (this.metrics.potentialLeaks > 0) {
      recommendations.push({
        id: 'memory-leaks-detected',
        type: 'memory',
        priority: 'critical',
        title: 'Potential memory leaks detected',
        description: `${this.metrics.potentialLeaks} potential memory leaks found`,
        expectedImprovementPercent: 30,
        effort: 'high',
        action: 'Investigate and fix memory leaks',
        configChanges: {}
      });
    }

    if (this.metrics.objectPoolUtilization < 0.3 && this.config.objectPool.enabled) {
      recommendations.push({
        id: 'pool-underutilized',
        type: 'memory',
        priority: 'low',
        title: 'Object pools underutilized',
        description: `Object pool utilization is only ${(this.metrics.objectPoolUtilization * 100).toFixed(1)}%`,
        expectedImprovementPercent: 10,
        effort: 'low',
        action: 'Consider reducing pool size or increasing pool usage',
        configChanges: {
          objectPool: {
            ...this.config.objectPool,
            maxSize: Math.floor(this.config.objectPool.maxSize * 0.5)
          }
        }
      });
    }

    return recommendations;
  }

  /**
   * Create an object pool
   */
  createPool<T>(name: string, factory: () => T, reset: (obj: T) => void): void {
    if (!this.config.objectPool.enabled) return;

    this.pools.set(name, {
      factory,
      reset: reset as (obj: unknown) => void,
      objects: [],
      maxSize: this.config.objectPool.maxSize,
      idleTimeout: this.config.objectPool.idleTimeoutMs
    });

    this.log(`Object pool '${name}' created with max size ${this.config.objectPool.maxSize}`);
  }

  /**
   * Acquire an object from pool
   */
  acquire<T>(name: string): T {
    const pool = this.pools.get(name) as ObjectPool<T> | undefined;
    if (!pool) {
      throw new Error(`Pool '${name}' not found`);
    }

    if (pool.objects.length > 0) {
      return pool.objects.pop()!;
    }

    return pool.factory();
  }

  /**
   * Release an object back to pool
   */
  release<T>(name: string, obj: T): void {
    const pool = this.pools.get(name) as ObjectPool<T> | undefined;
    if (!pool) return;

    if (pool.objects.length < pool.maxSize) {
      pool.reset(obj);
      pool.objects.push(obj);
    }
  }

  /**
   * Allocate a buffer from pool
   */
  allocateBuffer(size: number): Buffer {
    if (this.config.bufferPoolingEnabled && size <= this.config.maxBufferSize) {
      return Buffer.allocUnsafe(size);
    }
    return Buffer.alloc(size);
  }

  /**
   * Check for memory leaks
   */
  checkForLeaks(): void {
    if (this.snapshots.length < 10) return;

    const recent = this.snapshots.slice(-10);
    const heapGrowth = recent[recent.length - 1].heapUsed - recent[0].heapUsed;
    
    if (heapGrowth > this.config.leakDetectionThresholdBytes) {
      this.metrics.potentialLeaks++;
      this.log(`Potential memory leak detected: ${heapGrowth} bytes growth`, 'warn');
    }
  }

  /**
   * Trigger garbage collection
   */
  private triggerGC(): void {
    const start = Date.now();
    
    // Global.gc() is available when Node.js is run with --expose-gc
    if (global.gc) {
      global.gc();
    }
    
    const pauseTime = Date.now() - start;
    this.metrics.gcPauseTimeMs = (this.metrics.gcPauseTimeMs + pauseTime) / 2;
    this.metrics.gcFrequencyPerMin++;
    
    this.takeSnapshot();
  }

  /**
   * Update metrics from current memory state
   */
  private updateMetrics(): void {
    const memUsage = this.getNodeMemoryUsage();
    
    this.metrics.heapUsedBytes = memUsage.heapUsed;
    this.metrics.heapTotalBytes = memUsage.heapTotal;
    this.metrics.externalBytes = memUsage.external;
    this.metrics.rssBytes = memUsage.rss;
    this.metrics.totalUsageBytes = memUsage.heapUsed + memUsage.external;
    
    // Calculate pool utilization
    const totalObjects = this.getTotalPoolObjects();
    const maxObjects = this.pools.size * this.config.objectPool.maxSize;
    this.metrics.objectPoolUtilization = maxObjects > 0 ? totalObjects / maxObjects : 0;
  }

  /**
   * Get Node.js memory usage
   */
  private getNodeMemoryUsage(): { heapUsed: number; heapTotal: number; external: number; rss: number } {
    if (typeof process !== 'undefined' && process.memoryUsage) {
      const mem = process.memoryUsage();
      return {
        heapUsed: mem.heapUsed,
        heapTotal: mem.heapTotal,
        external: mem.external,
        rss: mem.rss
      };
    }
    return { heapUsed: 0, heapTotal: 0, external: 0, rss: 0 };
  }

  /**
   * Get maximum memory limit
   */
  private getMaxMemory(): number {
    // Default to 4GB if not specified
    return 4 * 1024 * 1024 * 1024;
  }

  /**
   * Get total objects in all pools
   */
  private getTotalPoolObjects(): number {
    let total = 0;
    for (const pool of this.pools.values()) {
      total += pool.objects.length;
    }
    return total;
  }

  /**
   * Log message with level
   */
  private log(message: string, level: string = 'info'): void {
    if (this.config.strategy === OptimizationStrategy.CONSERVATIVE && level === 'debug') return;
    _logger.info(`[MemoryManager][${level.toUpperCase()}] ${message}`);
  }
}

/**
 * Create a new MemoryManager instance
 */
export function createMemoryManager(config?: Partial<MemoryOptimizationConfig>): MemoryManager {
  return new MemoryManager(config);
}
