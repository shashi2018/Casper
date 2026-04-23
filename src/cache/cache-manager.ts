/**
 * Casper Caching Infrastructure - Cache Manager
 * 
 * Intelligent caching strategies with support for multiple cache types,
 * automatic invalidation, and statistics collection.
 * 
 * @module @casper/cache/cache-manager
 */

import { RedisClient, IRedisClient } from './redis-client';
import {
  CacheManagerConfig,
  CacheEntry,
  CacheOperationResult,
  BatchCacheResult,
  CacheStats,
  CacheStrategy,
  CacheTypeConfig,
  CacheEvent,
  CacheEventType,
  CacheListener,
  CacheInvalidationRule,
  CacheSerializer
} from './types';
import { getLogger } from '../bot/utils/logger';

/**
 * Default JSON serializer
 */
class JsonSerializer implements CacheSerializer {
  serialize(value: unknown): string {
    return JSON.stringify(value);
  }

  deserialize(data: string | Buffer): unknown {
    const str = typeof data === 'string' ? data : data.toString();
    return JSON.parse(str);
  }

  getFormat(): string {
    return 'json';
  }
}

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
 * Cache Manager - Manages caching strategies and operations
 */
export class CacheManager {
  private readonly config: CacheManagerConfig;
  private readonly logger: ServiceLogger;
  private readonly redisClient: IRedisClient;
  private readonly serializer: CacheSerializer;
  private readonly listeners: Map<string, CacheListener> = new Map();
  private statsCollectionInterval: NodeJS.Timeout | null = null;
  private isInitialized: boolean = false;

  /**
   * Create a new cache manager
   * 
   * @param config - Cache manager configuration
   * @param logger - Optional logger
   */
  constructor(config: CacheManagerConfig, logger?: ServiceLogger) {
    this.config = config;
    this.logger = logger || defaultLogger;
    this.serializer = new JsonSerializer();
    this.redisClient = new RedisClient(
      config.redis,
      config.pool,
      config.keyPrefix,
      logger
    );
  }

  /**
   * Initialize the cache manager
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    if (!this.config.enabled) {
      this.logger.info('Cache manager is disabled, skipping initialization');
      return;
    }

    this.logger.info('Initializing cache manager');

    try {
      await this.redisClient.initialize();
      this.isInitialized = true;

      // Start stats collection if enabled
      if (this.config.statsEnabled) {
        this.startStatsCollection();
      }

      // Prewarm caches if configured
      await this.prewarmCaches();

      this.logger.info('Cache manager initialized successfully');
    } catch (error) {
      this.logger.error('Failed to initialize cache manager', {
        error: (error as Error).message
      });
      throw error;
    }
  }

  /**
   * Start statistics collection
   */
  private startStatsCollection(): void {
    this.statsCollectionInterval = setInterval(() => {
      const stats = this.redisClient.getStats();
      this.logger.debug('Cache statistics', {
        hitRate: stats.hitRate,
        hits: stats.hits,
        misses: stats.misses,
        entryCount: stats.entryCount
      });
    }, this.config.statsIntervalMs);
  }

  /**
   * Prewarm configured caches
   */
  private async prewarmCaches(): Promise<void> {
    for (const [name, typeConfig] of Object.entries(this.config.typeConfigs)) {
      if (typeConfig.prewarm) {
        this.logger.info(`Prewarming cache for ${name}`);
        // Prewarming would be implemented based on specific use cases
      }
    }
  }

  /**
   * Build a cache key from pattern and values
   * 
   * @param typeConfig - Type configuration
   * @param values - Values to substitute in pattern
   * @returns Formatted cache key
   */
  buildKey(typeConfig: CacheTypeConfig, values: Record<string, string>): string {
    let key = typeConfig.keyPattern;
    for (const [param, value] of Object.entries(values)) {
      key = key.replace(`{${param}}`, value);
    }
    return key;
  }

  /**
   * Get a typed value from cache
   * 
   * @param key - Cache key
   * @param typeConfig - Type configuration
   * @returns Cached value or null
   */
  async get<T>(key: string, typeConfig?: CacheTypeConfig): Promise<T | null> {
    if (!this.isInitialized || !this.config.enabled) {
      return null;
    }

    const startTime = Date.now();

    try {
      const value = await this.redisClient.get(key);

      if (value === null) {
        this.emitEvent({
          type: CacheEventType.MISS,
          key,
          timestamp: new Date(),
          metadata: { typeConfig: typeConfig?.keyPattern }
        });
        return null;
      }

      const deserialized = this.serializer.deserialize(value) as T;

      this.emitEvent({
        type: CacheEventType.HIT,
        key,
        timestamp: new Date(),
        metadata: {
          durationMs: Date.now() - startTime,
          typeConfig: typeConfig?.keyPattern
        }
      });

      return deserialized;
    } catch (error) {
      this.logger.error('Cache GET error', {
        key,
        error: (error as Error).message
      });
      this.emitEvent({
        type: CacheEventType.ERROR,
        key,
        timestamp: new Date(),
        metadata: { error: (error as Error).message }
      });
      return null;
    }
  }

  /**
   * Set a typed value in cache
   * 
   * @param key - Cache key
   * @param value - Value to cache
   * @param typeConfig - Type configuration
   * @returns Operation result
   */
  async set<T>(key: string, value: T, typeConfig?: CacheTypeConfig): Promise<CacheOperationResult> {
    if (!this.isInitialized || !this.config.enabled) {
      return {
        success: false,
        key,
        operation: 'set',
        error: 'Cache not initialized or disabled',
        durationMs: 0
      };
    }

    const startTime = Date.now();
    const ttl = typeConfig?.defaultTtl ?? this.config.typeConfigs['default']?.defaultTtl ?? 300;

    try {
      const serialized = this.serializer.serialize(value) as string;
      await this.redisClient.set(key, serialized, ttl);

      const durationMs = Date.now() - startTime;

      this.emitEvent({
        type: CacheEventType.SET,
        key,
        timestamp: new Date(),
        metadata: {
          durationMs,
          ttl,
          typeConfig: typeConfig?.keyPattern
        }
      });

      return {
        success: true,
        key,
        operation: 'set',
        durationMs
      };
    } catch (error) {
      const durationMs = Date.now() - startTime;
      this.logger.error('Cache SET error', {
        key,
        error: (error as Error).message
      });

      return {
        success: false,
        key,
        operation: 'set',
        error: (error as Error).message,
        durationMs
      };
    }
  }

  /**
   * Delete a value from cache
   * 
   * @param key - Cache key
   * @returns Operation result
   */
  async delete(key: string): Promise<CacheOperationResult> {
    if (!this.isInitialized || !this.config.enabled) {
      return {
        success: false,
        key,
        operation: 'delete',
        error: 'Cache not initialized or disabled',
        durationMs: 0
      };
    }

    const startTime = Date.now();

    try {
      const deleted = await this.redisClient.delete(key);

      const durationMs = Date.now() - startTime;

      this.emitEvent({
        type: CacheEventType.DELETE,
        key,
        timestamp: new Date(),
        metadata: { durationMs, deleted }
      });

      return {
        success: true,
        key,
        operation: 'delete',
        durationMs
      };
    } catch (error) {
      const durationMs = Date.now() - startTime;
      this.logger.error('Cache DELETE error', {
        key,
        error: (error as Error).message
      });

      return {
        success: false,
        key,
        operation: 'delete',
        error: (error as Error).message,
        durationMs
      };
    }
  }

  /**
   * Get or set with a factory function (cache-aside pattern)
   * 
   * @param key - Cache key
   * @param factory - Factory function to generate value if not cached
   * @param typeConfig - Type configuration
   * @returns Cached or generated value
   */
  async getOrSet<T>(
    key: string,
    factory: () => Promise<T>,
    typeConfig?: CacheTypeConfig
  ): Promise<T> {
    const cached = await this.get<T>(key, typeConfig);
    if (cached !== null) {
      return cached;
    }

    const value = await factory();
    await this.set(key, value, typeConfig);
    return value;
  }

  /**
   * Batch get values
   * 
   * @param keys - Array of cache keys
   * @returns Batch result
   */
  async mget<T>(keys: string[]): Promise<BatchCacheResult> {
    if (!this.isInitialized || !this.config.enabled) {
      return {
        total: keys.length,
        successful: 0,
        failed: 0,
        results: [],
        totalDurationMs: 0
      };
    }

    const startTime = Date.now();

    try {
      const values = await this.redisClient.mget(keys);
      const results: CacheOperationResult[] = [];

      values.forEach((value: string | null, index: number) => {
        results.push({
          success: value !== null,
          key: keys[index],
          operation: 'get',
          hit: value !== null,
          durationMs: 0
        });
      });

      return {
        total: keys.length,
        successful: results.filter(r => r.success).length,
        failed: results.filter(r => !r.success).length,
        results,
        totalDurationMs: Date.now() - startTime
      };
    } catch (error) {
      this.logger.error('Cache MGET error', {
        error: (error as Error).message
      });

      return {
        total: keys.length,
        successful: 0,
        failed: keys.length,
        results: keys.map(k => ({
          success: false,
          key: k,
          operation: 'get',
          error: (error as Error).message,
          durationMs: 0
        })),
        totalDurationMs: Date.now() - startTime
      };
    }
  }

  /**
   * Batch set values
   * 
   * @param entries - Key-value pairs
   * @param typeConfig - Type configuration
   * @returns Batch result
   */
  async mset<T>(entries: Record<string, T>, typeConfig?: CacheTypeConfig): Promise<BatchCacheResult> {
    if (!this.isInitialized || !this.config.enabled) {
      return {
        total: Object.keys(entries).length,
        successful: 0,
        failed: 0,
        results: [],
        totalDurationMs: 0
      };
    }

    const startTime = Date.now();
    const serializedEntries: Record<string, string> = {};

    for (const [key, value] of Object.entries(entries)) {
      serializedEntries[key] = this.serializer.serialize(value) as string;
    }

    const ttl = typeConfig?.defaultTtl ?? 300;

    try {
      await this.redisClient.mset(serializedEntries, ttl);

      const results: CacheOperationResult[] = Object.keys(entries).map(key => ({
        success: true,
        key,
        operation: 'set',
        durationMs: 0
      }));

      return {
        total: Object.keys(entries).length,
        successful: results.length,
        failed: 0,
        results,
        totalDurationMs: Date.now() - startTime
      };
    } catch (error) {
      this.logger.error('Cache MSET error', {
        error: (error as Error).message
      });

      return {
        total: Object.keys(entries).length,
        successful: 0,
        failed: Object.keys(entries).length,
        results: Object.keys(entries).map(key => ({
          success: false,
          key,
          operation: 'set',
          error: (error as Error).message,
          durationMs: 0
        })),
        totalDurationMs: Date.now() - startTime
      };
    }
  }

  /**
   * Invalidate cache by pattern
   * 
   * @param pattern - Key pattern
   * @returns Number of keys invalidated
   */
  async invalidateByPattern(pattern: string): Promise<number> {
    if (!this.isInitialized || !this.config.enabled) {
      return 0;
    }

    try {
      const deleted = await this.redisClient.deleteByPattern(pattern);

      this.emitEvent({
        type: CacheEventType.INVALIDATE,
        key: pattern,
        timestamp: new Date(),
        metadata: { deleted, pattern }
      });

      return deleted;
    } catch (error) {
      this.logger.error('Cache invalidation error', {
        pattern,
        error: (error as Error).message
      });
      return 0;
    }
  }

  /**
   * Invalidate cache by tags
   * 
   * @param tags - Tags to invalidate
   */
  async invalidateByTags(tags: string[]): Promise<void> {
    if (!this.isInitialized || !this.config.enabled) return;

    // Check invalidation rules
    for (const rule of this.config.invalidationRules) {
      if (rule.triggerTags?.some(t => tags.includes(t))) {
        if (rule.immediate) {
          const deleted = await this.redisClient.deleteByPattern(rule.keyPattern);
          this.logger.info(`Invalidated ${deleted} keys by rule: ${rule.name}`);

          if (rule.onInvalidate) {
            await rule.onInvalidate([]);
          }
        }
      }
    }
  }

  /**
   * Get cache statistics
   */
  getStats(): CacheStats {
    return this.redisClient.getStats();
  }

  /**
   * Register a cache event listener
   * 
   * @param id - Listener ID
   * @param listener - Listener function
   */
  addListener(id: string, listener: CacheListener): void {
    this.listeners.set(id, listener);
  }

  /**
   * Remove a cache event listener
   * 
   * @param id - Listener ID
   */
  removeListener(id: string): void {
    this.listeners.delete(id);
  }

  /**
   * Emit a cache event
   */
  private emitEvent(event: CacheEvent): void {
    for (const listener of this.listeners.values()) {
      try {
        listener(event);
      } catch (error) {
        this.logger.error('Cache listener error', {
          error: (error as Error).message
        });
      }
    }
  }

  /**
   * Check if cache manager is connected
   */
  isConnected(): boolean {
    return this.isInitialized && this.redisClient.isConnected();
  }

  /**
   * Shutdown the cache manager
   */
  async shutdown(): Promise<void> {
    this.logger.info('Shutting down cache manager');

    if (this.statsCollectionInterval) {
      clearInterval(this.statsCollectionInterval);
      this.statsCollectionInterval = null;
    }

    this.listeners.clear();

    await this.redisClient.shutdown();
    this.isInitialized = false;

    this.logger.info('Cache manager shut down');
  }
}

/**
 * Factory function to create a cache manager
 * 
 * @param config - Cache manager configuration
 * @param logger - Optional logger
 * @returns Cache manager instance
 */
export function createCacheManager(
  config: CacheManagerConfig,
  logger?: ServiceLogger
): CacheManager {
  return new CacheManager(config, logger);
}

export default CacheManager;
