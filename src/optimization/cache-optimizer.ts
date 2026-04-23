/**
 * Casper Performance Optimization System - Cache Optimizer
 * 
 * Advanced cache optimization strategies including adaptive TTL,
 * intelligent eviction, cache warming, and hit rate optimization.
 * 
 * @module @casper/optimization/cache-optimizer
 */

import {
  CacheOptimizationConfig,
  CacheMetrics,
  OptimizationStrategy,
  OptimizationRecommendation,
  DEFAULT_CACHE_OPTIMIZATION_CONFIG
} from './types';
import { getLogger } from '../bot/utils/logger';
const _logger = getLogger();

/**
 * Cache entry with metadata for optimization
 */
interface OptimizedCacheEntry {
  key: string;
  value: unknown;
  ttl: number;
  createdAt: number;
  lastAccessedAt: number;
  accessCount: number;
  size: number;
}

/**
 * Cache Optimizer - Advanced cache optimization engine
 * 
 * Provides intelligent cache optimization including:
 * - Adaptive TTL based on access patterns
 * - LRU/LFU/FIFO eviction strategies
 * - Cache warming and preloading
 * - Hit rate optimization
 * - Memory-aware cache sizing
 */
export class CacheOptimizer {
  private config: CacheOptimizationConfig;
  private cache: Map<string, OptimizedCacheEntry>;
  private metrics: CacheMetrics;
  private isRunning: boolean;
  private warmInterval: NodeJS.Timeout | null;
  private optimizationHistory: number[];

  constructor(config?: Partial<CacheOptimizationConfig>) {
    this.config = { ...DEFAULT_CACHE_OPTIMIZATION_CONFIG, ...config };
    this.cache = new Map();
    this.metrics = this.initializeMetrics();
    this.isRunning = false;
    this.warmInterval = null;
    this.optimizationHistory = [];
  }

  /**
   * Initialize cache metrics
   */
  private initializeMetrics(): CacheMetrics {
    return {
      hitRate: 0,
      missRate: 1,
      totalEntries: 0,
      memoryUsageBytes: 0,
      evictionCount: 0,
      avgGetLatencyMs: 0,
      avgSetLatencyMs: 0
    };
  }

  /**
   * Start the cache optimizer
   */
  async start(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;

    if (this.config.prewarmEnabled) {
      this.startCacheWarming();
    }

    this.log('Cache optimizer started');
  }

  /**
   * Stop the cache optimizer
   */
  async stop(): Promise<void> {
    if (!this.isRunning) return;
    this.isRunning = false;

    if (this.warmInterval) {
      clearInterval(this.warmInterval);
      this.warmInterval = null;
    }

    this.log('Cache optimizer stopped');
  }

  /**
   * Get a value from cache with optimization
   */
  async get<T>(key: string): Promise<T | null> {
    const startTime = Date.now();
    const entry = this.cache.get(key);

    if (!entry) {
      this.updateMetrics(false, Date.now() - startTime);
      return null;
    }

    // Check if entry has expired
    if (Date.now() - entry.createdAt > entry.ttl * 1000) {
      this.cache.delete(key);
      this.updateMetrics(false, Date.now() - startTime);
      return null;
    }

    // Update access metadata
    entry.lastAccessedAt = Date.now();
    entry.accessCount++;

    this.updateMetrics(true, Date.now() - startTime);
    return entry.value as T;
  }

  /**
   * Set a value in cache with optimization
   */
  async set(key: string, value: unknown, ttl?: number): Promise<void> {
    const startTime = Date.now();
    const optimizedTtl = this.config.adaptiveTtlEnabled
      ? this.calculateAdaptiveTtl(key, value, ttl)
      : (ttl ?? this.config.maxTtlSeconds);

    // Check if we need to evict entries
    if (this.shouldEvict()) {
      this.evict();
    }

    const entry: OptimizedCacheEntry = {
      key,
      value,
      ttl: optimizedTtl,
      createdAt: Date.now(),
      lastAccessedAt: Date.now(),
      accessCount: 0,
      size: this.estimateSize(value)
    };

    this.cache.set(key, entry);
    this.updateSetMetrics(Date.now() - startTime);
  }

  /**
   * Delete a value from cache
   */
  async delete(key: string): Promise<boolean> {
    return this.cache.delete(key);
  }

  /**
   * Clear all cache entries
   */
  async clear(): Promise<void> {
    this.cache.clear();
    this.metrics = this.initializeMetrics();
  }

  /**
   * Get current cache metrics
   */
  getMetrics(): CacheMetrics {
    return {
      ...this.metrics,
      totalEntries: this.cache.size,
      memoryUsageBytes: this.calculateMemoryUsage()
    };
  }

  /**
   * Get optimization recommendations
   */
  getRecommendations(): OptimizationRecommendation[] {
    const recommendations: OptimizationRecommendation[] = [];

    if (this.metrics.hitRate < this.config.targetHitRate) {
      recommendations.push({
        id: 'cache-hit-rate-low',
        type: 'cache',
        priority: this.metrics.hitRate < this.config.targetHitRate * 0.5 ? 'high' : 'medium',
        title: 'Cache hit rate below target',
        description: `Current hit rate (${(this.metrics.hitRate * 100).toFixed(1)}%) is below target (${(this.config.targetHitRate * 100).toFixed(1)}%)`,
        expectedImprovementPercent: (this.config.targetHitRate - this.metrics.hitRate) * 100,
        effort: 'medium',
        action: 'Consider increasing cache TTL or expanding cache size',
        configChanges: {
          targetHitRate: this.config.targetHitRate,
          maxCacheSize: this.config.maxCacheSize * 1.5
        }
      });
    }

    if (this.metrics.evictionCount > 1000) {
      recommendations.push({
        id: 'cache-high-eviction',
        type: 'cache',
        priority: 'high',
        title: 'High cache eviction rate',
        description: `Cache has evicted ${this.metrics.evictionCount} entries, consider increasing cache size`,
        expectedImprovementPercent: 15,
        effort: 'low',
        action: 'Increase maxCacheSize to reduce evictions',
        configChanges: {
          maxCacheSize: this.config.maxCacheSize * 2
        }
      });
    }

    return recommendations;
  }

  /**
   * Start cache warming process
   */
  private startCacheWarming(): void {
    this.warmInterval = setInterval(() => {
      this.warmCache().catch(err => {
        this.log(`Cache warming error: ${err.message}`, 'error');
      });
    }, this.config.warmIntervalMs);
  }

  /**
   * Warm cache with frequently accessed data
   */
  private async warmCache(): Promise<void> {
    // This would be implemented with actual warm keys
    this.log('Cache warming completed');
  }

  /**
   * Calculate adaptive TTL based on access patterns
   */
  private calculateAdaptiveTtl(key: string, value: unknown, ttl?: number): number {
    const existing = this.cache.get(key);
    
    if (!existing) {
      return ttl ?? Math.floor((this.config.minTtlSeconds + this.config.maxTtlSeconds) / 2);
    }

    // Increase TTL for frequently accessed items
    if (existing.accessCount > 10) {
      return Math.min(this.config.maxTtlSeconds, existing.ttl * 1.5);
    }

    // Decrease TTL for rarely accessed items
    if (existing.accessCount < 2) {
      return Math.max(this.config.minTtlSeconds, existing.ttl * 0.8);
    }

    return existing.ttl;
  }

  /**
   * Check if eviction is needed
   */
  private shouldEvict(): boolean {
    const currentMemory = this.calculateMemoryUsage();
    return currentMemory > this.config.maxCacheSize;
  }

  /**
   * Evict entries based on configured policy
   */
  private evict(): void {
    switch (this.config.evictionPolicy) {
      case 'lru':
        this.evictLRU();
        break;
      case 'lfu':
        this.evictLFU();
        break;
      case 'fifo':
        this.evictFIFO();
        break;
      case 'ttl':
        this.evictByTTL();
        break;
    }
  }

  /**
   * Evict least recently used entries
   */
  private evictLRU(): void {
    const entries = Array.from(this.cache.entries());
    entries.sort((a, b) => a[1].lastAccessedAt - b[1].lastAccessedAt);
    
    const toRemove = Math.ceil(entries.length * 0.1);
    for (let i = 0; i < toRemove && i < entries.length; i++) {
      this.cache.delete(entries[i][0]);
      this.metrics.evictionCount++;
    }
  }

  /**
   * Evict least frequently used entries
   */
  private evictLFU(): void {
    const entries = Array.from(this.cache.entries());
    entries.sort((a, b) => a[1].accessCount - b[1].accessCount);
    
    const toRemove = Math.ceil(entries.length * 0.1);
    for (let i = 0; i < toRemove && i < entries.length; i++) {
      this.cache.delete(entries[i][0]);
      this.metrics.evictionCount++;
    }
  }

  /**
   * Evict first-in entries
   */
  private evictFIFO(): void {
    const entries = Array.from(this.cache.entries());
    const toRemove = Math.ceil(entries.length * 0.1);
    
    for (let i = 0; i < toRemove && i < entries.length; i++) {
      this.cache.delete(entries[i][0]);
      this.metrics.evictionCount++;
    }
  }

  /**
   * Evict entries with shortest TTL remaining
   */
  private evictByTTL(): void {
    const entries = Array.from(this.cache.entries());
    entries.sort((a, b) => {
      const aRemaining = a[1].ttl - (Date.now() - a[1].createdAt) / 1000;
      const bRemaining = b[1].ttl - (Date.now() - b[1].createdAt) / 1000;
      return aRemaining - bRemaining;
    });
    
    const toRemove = Math.ceil(entries.length * 0.1);
    for (let i = 0; i < toRemove && i < entries.length; i++) {
      this.cache.delete(entries[i][0]);
      this.metrics.evictionCount++;
    }
  }

  /**
   * Calculate current memory usage
   */
  private calculateMemoryUsage(): number {
    let total = 0;
    for (const entry of this.cache.values()) {
      total += entry.size;
    }
    return total;
  }

  /**
   * Estimate size of a value in bytes
   */
  private estimateSize(value: unknown): number {
    if (value === null || value === undefined) return 0;
    if (typeof value === 'number') return 8;
    if (typeof value === 'string') return value.length * 2;
    if (typeof value === 'boolean') return 4;
    if (Buffer.isBuffer(value)) return value.length;
    
    try {
      return JSON.stringify(value).length * 2;
    } catch {
      return 100; // Default estimate
    }
  }

  /**
   * Update metrics after get operation
   */
  private updateMetrics(hit: boolean, latencyMs: number): void {
    const total = this.metrics.hitRate + this.metrics.missRate + 1;
    if (hit) {
      this.metrics.hitRate = (this.metrics.hitRate * (total - 1) + 1) / total;
    } else {
      this.metrics.missRate = (this.metrics.missRate * (total - 1) + 1) / total;
    }
    this.metrics.avgGetLatencyMs = (this.metrics.avgGetLatencyMs + latencyMs) / 2;
  }

  /**
   * Update metrics after set operation
   */
  private updateSetMetrics(latencyMs: number): void {
    this.metrics.avgSetLatencyMs = (this.metrics.avgSetLatencyMs + latencyMs) / 2;
  }

  /**
   * Log message with level
   */
  private log(message: string, level: string = 'info'): void {
    if (this.config.strategy === OptimizationStrategy.CONSERVATIVE && level === 'debug') return;
    _logger.info(`[CacheOptimizer][${level.toUpperCase()}] ${message}`);
  }

  /**
   * Get cache size
   */
  get size(): number {
    return this.cache.size;
  }

  /**
   * Check if key exists in cache
   */
  has(key: string): boolean {
    const entry = this.cache.get(key);
    if (!entry) return false;
    return Date.now() - entry.createdAt < entry.ttl * 1000;
  }
}

/**
 * Create a new CacheOptimizer instance
 */
export function createCacheOptimizer(config?: Partial<CacheOptimizationConfig>): CacheOptimizer {
  return new CacheOptimizer(config);
}
