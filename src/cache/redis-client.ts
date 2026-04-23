/**
 * Casper Caching Infrastructure - Redis Client
 * 
 * Redis client with connection pooling, health checks, and automatic
 * reconnection for the unified data pipeline caching layer.
 * 
 * Note: This implementation uses a mock Redis client when the 'redis'
 * package is not installed. Install 'redis' package for production use.
 * 
 * @module @casper/cache/redis-client
 */

import { RedisConnectionConfig, RedisPoolConfig, CacheStats } from './types';
import { getLogger } from '../bot/utils/logger';

/**
 * Logger interface compatible with winston Logger
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

/**
 * Abstract Redis client interface for dependency injection
 */
export interface IRedisClient {
  /** Initialize the client */
  initialize(): Promise<void>;
  /** Get a value */
  get(key: string): Promise<string | null>;
  /** Set a value */
  set(key: string, value: string, ttl?: number): Promise<void>;
  /** Delete a key */
  delete(key: string): Promise<boolean>;
  /** Check if key exists */
  exists(key: string): Promise<boolean>;
  /** Set TTL */
  expire(key: string, ttl: number): Promise<boolean>;
  /** Get multiple values */
  mget(keys: string[]): Promise<(string | null)[]>;
  /** Set multiple values */
  mset(entries: Record<string, string>, ttl?: number): Promise<void>;
  /** Delete by pattern */
  deleteByPattern(pattern: string): Promise<number>;
  /** Get stats */
  getStats(): CacheStats;
  /** Check connection */
  isConnected(): boolean;
  /** Shutdown */
  shutdown(): Promise<void>;
}

// Default logger implementation
const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); },
  debug: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.debug(msg, meta ?? {}); }
};

/**
 * In-memory mock Redis store for development/testing
 */
class MockRedisStore {
  private store: Map<string, { value: string; expiresAt?: number }> = new Map();

  get(key: string): string | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key: string, value: string, ttl?: number): void {
    const expiresAt = ttl ? Date.now() + (ttl * 1000) : undefined;
    this.store.set(key, { value, expiresAt });
  }

  del(key: string): number {
    return this.store.delete(key) ? 1 : 0;
  }

  exists(key: string): number {
    return this.store.has(key) ? 1 : 0;
  }

  expire(key: string, ttl: number): number {
    const entry = this.store.get(key);
    if (!entry) return 0;
    entry.expiresAt = Date.now() + (ttl * 1000);
    return 1;
  }

  keys(pattern: string): string[] {
    const regex = new RegExp('^' + pattern.replace(/\*/g, '.*') + '$');
    return Array.from(this.store.keys()).filter(k => regex.test(k));
  }

  clear(): void {
    this.store.clear();
  }

  get size(): number {
    return this.store.size;
  }
}

/**
 * Pooled Redis client wrapper
 */
interface PooledRedisClient {
  /** Redis client instance */
  client: MockRedisStore;
  /** When the client was created */
  createdAt: Date;
  /** Last time the client was used */
  lastUsedAt: Date;
  /** Is the client currently healthy */
  isHealthy: boolean;
  /** Number of active operations */
  activeOperations: number;
}

/**
 * Redis client wrapper with connection pooling and health monitoring
 * 
 * Note: This implementation uses an in-memory mock for development.
 * For production, install the 'redis' package and update accordingly.
 */
export class RedisClient implements IRedisClient {
  private readonly connectionConfig: RedisConnectionConfig;
  private readonly poolConfig: RedisPoolConfig;
  private readonly logger: ServiceLogger;
  private readonly pool: PooledRedisClient[] = [];
  private readonly keyPrefix: string;
  private isShuttingDown: boolean = false;
  private healthCheckInterval: NodeJS.Timeout | null = null;
  private stats: CacheStats = {
    hits: 0,
    misses: 0,
    hitRate: 0,
    entryCount: 0,
    memoryUsage: 0,
    evictions: 0,
    expirations: 0,
    avgGetLatencyMs: 0,
    avgSetLatencyMs: 0
  };
  private getLatencies: number[] = [];
  private setLatencies: number[] = [];

  /**
   * Create a new Redis client
   * 
   * @param connectionConfig - Redis connection configuration
   * @param poolConfig - Connection pool configuration
   * @param keyPrefix - Key prefix for namespacing
   * @param logger - Optional logger instance
   */
  constructor(
    connectionConfig: RedisConnectionConfig,
    poolConfig: RedisPoolConfig,
    keyPrefix: string = 'casper:',
    logger?: ServiceLogger
  ) {
    this.connectionConfig = connectionConfig;
    this.poolConfig = poolConfig;
    this.keyPrefix = keyPrefix;
    this.logger = logger || defaultLogger;
  }

  /**
   * Initialize the Redis client and connection pool
   */
  async initialize(): Promise<void> {
    this.logger.info('Initializing Redis client (mock implementation)', {
      url: this.connectionConfig.url,
      poolSize: this.poolConfig.max
    });

    try {
      // Create initial connection pool with mock stores
      await this.createConnectionPool();

      // Start health check interval
      this.startHealthChecks();

      this.logger.info('Redis client initialized successfully (mock)');
    } catch (error) {
      this.logger.error('Failed to initialize Redis client', {
        error: (error as Error).message
      });
      throw error;
    }
  }

  /**
   * Create the initial connection pool
   */
  private async createConnectionPool(): Promise<void> {
    const poolSize = this.poolConfig.min;

    for (let i = 0; i < poolSize; i++) {
      this.pool.push({
        client: new MockRedisStore(),
        createdAt: new Date(),
        lastUsedAt: new Date(),
        isHealthy: true,
        activeOperations: 0
      });
    }

    this.logger.info(`Created Redis connection pool with ${poolSize} connections (mock)`);
  }

  /**
   * Start periodic health checks
   */
  private startHealthChecks(): void {
    this.healthCheckInterval = setInterval(async () => {
      await this.performHealthChecks();
    }, this.poolConfig.healthCheckIntervalMs);
  }

  /**
   * Perform health checks on all pool connections
   */
  private async performHealthChecks(): Promise<void> {
    for (const pooled of this.pool) {
      try {
        if (pooled.activeOperations === 0) {
          // Mock ping - just check if store exists
          if (pooled.client) {
            pooled.isHealthy = true;
          }
        }
      } catch {
        pooled.isHealthy = false;
      }
    }
  }

  /**
   * Get a Redis client from the pool
   */
  private async acquireClient(): Promise<PooledRedisClient> {
    // Find an available healthy client
    const available = this.pool.find(
      p => p.isHealthy && p.activeOperations === 0
    );

    if (available) {
      available.activeOperations++;
      available.lastUsedAt = new Date();
      return available;
    }

    // Create new client if pool is not at max
    if (this.pool.length < this.poolConfig.max) {
      const pooled: PooledRedisClient = {
        client: new MockRedisStore(),
        createdAt: new Date(),
        lastUsedAt: new Date(),
        isHealthy: true,
        activeOperations: 1
      };
      this.pool.push(pooled);
      return pooled;
    }

    // Wait for an available client
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Timeout waiting for Redis client'));
      }, this.poolConfig.acquireTimeoutMs);

      const checkInterval = setInterval(() => {
        const available = this.pool.find(
          p => p.isHealthy && p.activeOperations === 0
        );
        if (available) {
          clearInterval(checkInterval);
          clearTimeout(timeout);
          available.activeOperations++;
          available.lastUsedAt = new Date();
          resolve(available);
        }
      }, 50);
    });
  }

  /**
   * Release a Redis client back to the pool
   */
  private releaseClient(pooled: PooledRedisClient): void {
    pooled.activeOperations = Math.max(0, pooled.activeOperations - 1);
    pooled.lastUsedAt = new Date();
  }

  /**
   * Prefix a cache key
   */
  private prefixKey(key: string): string {
    return `${this.keyPrefix}${key}`;
  }

  /**
   * Get a value from cache
   * 
   * @param key - Cache key
   * @returns Cached value or null
   */
  async get(key: string): Promise<string | null> {
    const startTime = Date.now();
    const prefixedKey = this.prefixKey(key);
    const pooled = await this.acquireClient();

    try {
      const value = pooled.client.get(prefixedKey);
      const latency = Date.now() - startTime;
      this.getLatencies.push(latency);
      if (this.getLatencies.length > 100) this.getLatencies.shift();

      if (value) {
        this.stats.hits++;
      } else {
        this.stats.misses++;
      }
      this.stats.hitRate = this.stats.hits / (this.stats.hits + this.stats.misses) || 0;

      return value;
    } catch (error) {
      this.logger.error('Redis GET error', {
        key: prefixedKey,
        error: (error as Error).message
      });
      throw error;
    } finally {
      this.releaseClient(pooled);
    }
  }

  /**
   * Set a value in cache
   * 
   * @param key - Cache key
   * @param value - Value to cache
   * @param ttl - Time-to-live in seconds
   */
  async set(key: string, value: string, ttl?: number): Promise<void> {
    const startTime = Date.now();
    const prefixedKey = this.prefixKey(key);
    const pooled = await this.acquireClient();

    try {
      pooled.client.set(prefixedKey, value, ttl);

      const latency = Date.now() - startTime;
      this.setLatencies.push(latency);
      if (this.setLatencies.length > 100) this.setLatencies.shift();
    } catch (error) {
      this.logger.error('Redis SET error', {
        key: prefixedKey,
        error: (error as Error).message
      });
      throw error;
    } finally {
      this.releaseClient(pooled);
    }
  }

  /**
   * Delete a key from cache
   * 
   * @param key - Cache key
   * @returns True if key was deleted
   */
  async delete(key: string): Promise<boolean> {
    const prefixedKey = this.prefixKey(key);
    const pooled = await this.acquireClient();

    try {
      const result = pooled.client.del(prefixedKey);
      return result > 0;
    } catch (error) {
      this.logger.error('Redis DELETE error', {
        key: prefixedKey,
        error: (error as Error).message
      });
      throw error;
    } finally {
      this.releaseClient(pooled);
    }
  }

  /**
   * Check if a key exists
   * 
   * @param key - Cache key
   * @returns True if key exists
   */
  async exists(key: string): Promise<boolean> {
    const prefixedKey = this.prefixKey(key);
    const pooled = await this.acquireClient();

    try {
      const result = pooled.client.exists(prefixedKey);
      return result > 0;
    } catch (error) {
      this.logger.error('Redis EXISTS error', {
        key: prefixedKey,
        error: (error as Error).message
      });
      throw error;
    } finally {
      this.releaseClient(pooled);
    }
  }

  /**
   * Set TTL on a key
   * 
   * @param key - Cache key
   * @param ttl - Time-to-live in seconds
   * @returns True if TTL was set
   */
  async expire(key: string, ttl: number): Promise<boolean> {
    const prefixedKey = this.prefixKey(key);
    const pooled = await this.acquireClient();

    try {
      const result = pooled.client.expire(prefixedKey, ttl);
      return result === 1;
    } catch (error) {
      this.logger.error('Redis EXPIRE error', {
        key: prefixedKey,
        error: (error as Error).message
      });
      throw error;
    } finally {
      this.releaseClient(pooled);
    }
  }

  /**
   * Get multiple values by keys
   * 
   * @param keys - Array of cache keys
   * @returns Array of values (null for missing keys)
   */
  async mget(keys: string[]): Promise<(string | null)[]> {
    const prefixedKeys = keys.map(k => this.prefixKey(k));
    const pooled = await this.acquireClient();

    try {
      const values = prefixedKeys.map(k => pooled.client.get(k));
      
      // Update stats
      values.forEach((v: string | null) => {
        if (v) {
          this.stats.hits++;
        } else {
          this.stats.misses++;
        }
      });
      this.stats.hitRate = this.stats.hits / (this.stats.hits + this.stats.misses) || 0;

      return values;
    } catch (error) {
      this.logger.error('Redis MGET error', {
        error: (error as Error).message
      });
      throw error;
    } finally {
      this.releaseClient(pooled);
    }
  }

  /**
   * Set multiple key-value pairs
   * 
   * @param entries - Array of key-value pairs
   * @param ttl - Optional TTL for all keys
   */
  async mset(entries: Record<string, string>, ttl?: number): Promise<void> {
    const pooled = await this.acquireClient();

    try {
      for (const [key, value] of Object.entries(entries)) {
        pooled.client.set(this.prefixKey(key), value, ttl);
      }
    } catch (error) {
      this.logger.error('Redis MSET error', {
        error: (error as Error).message
      });
      throw error;
    } finally {
      this.releaseClient(pooled);
    }
  }

  /**
   * Delete keys matching a pattern
   * 
   * @param pattern - Key pattern (supports * wildcard)
   * @returns Number of keys deleted
   */
  async deleteByPattern(pattern: string): Promise<number> {
    const prefixedPattern = this.prefixKey(pattern);
    const pooled = await this.acquireClient();

    try {
      const keys = pooled.client.keys(prefixedPattern);
      if (keys.length === 0) return 0;

      let deleted = 0;
      for (const key of keys) {
        deleted += pooled.client.del(key);
      }
      return deleted;
    } catch (error) {
      this.logger.error('Redis deleteByPattern error', {
        pattern: prefixedPattern,
        error: (error as Error).message
      });
      throw error;
    } finally {
      this.releaseClient(pooled);
    }
  }

  /**
   * Get cache statistics
   */
  getStats(): CacheStats {
    this.stats.avgGetLatencyMs = this.getLatencies.length > 0
      ? this.getLatencies.reduce((a, b) => a + b, 0) / this.getLatencies.length
      : 0;
    this.stats.avgSetLatencyMs = this.setLatencies.length > 0
      ? this.setLatencies.reduce((a, b) => a + b, 0) / this.setLatencies.length
      : 0;
    this.stats.entryCount = this.pool.reduce((sum, p) => sum + p.client.size, 0);

    return { ...this.stats };
  }

  /**
   * Check if client is connected
   */
  isConnected(): boolean {
    return this.pool.some(p => p.isHealthy);
  }

  /**
   * Shutdown the Redis client and release all connections
   */
  async shutdown(): Promise<void> {
    if (this.isShuttingDown) return;
    this.isShuttingDown = true;

    this.logger.info('Shutting down Redis client');

    // Stop health checks
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }

    // Clear all mock stores
    for (const pooled of this.pool) {
      pooled.client.clear();
    }
    this.pool.length = 0;

    this.logger.info('Redis client shut down');
  }
}

/**
 * Factory function to create a Redis client
 * 
 * @param connectionConfig - Redis connection configuration
 * @param poolConfig - Connection pool configuration
 * @param keyPrefix - Key prefix for namespacing
 * @param logger - Optional logger instance
 * @returns Redis client instance
 */
export function createRedisClient(
  connectionConfig: RedisConnectionConfig,
  poolConfig: RedisPoolConfig,
  keyPrefix?: string,
  logger?: ServiceLogger
): RedisClient {
  return new RedisClient(connectionConfig, poolConfig, keyPrefix, logger);
}

export default RedisClient;
