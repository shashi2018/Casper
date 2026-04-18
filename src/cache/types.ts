/**
 * Casper Caching Infrastructure - Type Definitions
 * 
 * Type definitions for the Redis-based caching system used by the unified
 * data pipeline for real-time data access and correlation caching.
 * 
 * @module @casper/cache/types
 */

/**
 * Cache strategy types
 */
export enum CacheStrategy {
  /** Cache-aside (lazy loading) */
  CACHE_ASIDE = 'cache_aside',
  /** Write-through caching */
  WRITE_THROUGH = 'write_through',
  /** Write-behind caching */
  WRITE_BEHIND = 'write_behind',
  /** Refresh-ahead caching */
  REFRESH_AHEAD = 'refresh_ahead'
}

/**
 * Cache key patterns
 */
export enum CacheKeyPattern {
  /** Unified data point cache */
  DATA_POINT = 'dp:{domain}:{userId}:{id}',
  /** Correlation results cache */
  CORRELATION = 'corr:{domainA}:{domainB}:{userId}',
  /** Cross-domain insights cache */
  INSIGHT = 'insight:{userId}:{category}',
  /** User profile cache */
  USER_PROFILE = 'profile:{userId}',
  /** Pipeline state cache */
  PIPELINE_STATE = 'pipeline:{pipelineName}:state',
  /** Aggregated metrics cache */
  METRICS = 'metrics:{domain}:{userId}:{period}',
  /** Real-time data cache */
  REALTIME = 'rt:{domain}:{userId}',
  /** Configuration cache */
  CONFIG = 'config:{key}'
}

/**
 * Cache entry metadata
 */
export interface CacheEntry<T = unknown> {
  /** Cache key */
  key: string;
  /** Cached value */
  value: T;
  /** Time-to-live in seconds */
  ttl: number;
  /** When the entry was created */
  createdAt: Date;
  /** When the entry expires */
  expiresAt: Date;
  /** Last access time */
  lastAccessedAt?: Date;
  /** Access count */
  accessCount: number;
  /** Cache tags for invalidation */
  tags?: string[];
  /** Serialization format */
  format: 'json' | 'msgpack' | 'raw';
}

/**
 * Cache configuration for a specific data type
 */
export interface CacheTypeConfig {
  /** Cache key pattern */
  keyPattern: string;
  /** Default TTL in seconds */
  defaultTtl: number;
  /** Maximum TTL in seconds */
  maxTtl: number;
  /** Cache strategy */
  strategy: CacheStrategy;
  /** Enable compression for large values */
  compressLarge: boolean;
  /** Maximum value size in bytes */
  maxValueSize?: number;
  /** Tags for group invalidation */
  invalidationTags?: string[];
  /** Pre-warm cache on startup */
  prewarm?: boolean;
}

/**
 * Cache statistics
 */
export interface CacheStats {
  /** Total cache hits */
  hits: number;
  /** Total cache misses */
  misses: number;
  /** Hit rate (0-1) */
  hitRate: number;
  /** Total entries in cache */
  entryCount: number;
  /** Memory usage in bytes */
  memoryUsage: number;
  /** Eviction count */
  evictions: number;
  /** Keys expired */
  expirations: number;
  /** Average get latency (ms) */
  avgGetLatencyMs: number;
  /** Average set latency (ms) */
  avgSetLatencyMs: number;
}

/**
 * Cache invalidation rule
 */
export interface CacheInvalidationRule {
  /** Rule ID */
  id: string;
  /** Rule name */
  name: string;
  /** Pattern to match keys for invalidation */
  keyPattern: string;
  /** Tags that trigger invalidation */
  triggerTags?: string[];
  /** Event types that trigger invalidation */
  triggerEvents?: string[];
  /** Invalidate immediately or on next access */
  immediate: boolean;
  /** Callback after invalidation */
  onInvalidate?: (keys: string[]) => Promise<void>;
}

/**
 * Redis connection configuration
 */
export interface RedisConnectionConfig {
  /** Redis URL (redis://host:port/db) */
  url: string;
  /** Connection timeout in ms */
  connectionTimeoutMs: number;
  /** Command timeout in ms */
  commandTimeoutMs: number;
  /** Maximum retries on connection failure */
  maxRetries: number;
  /** Retry delay in ms */
  retryDelayMs: number;
  /** Enable TLS */
  tls?: boolean;
  /** TLS options */
  tlsOptions?: Record<string, unknown>;
}

/**
 * Redis connection pool configuration
 */
export interface RedisPoolConfig {
  /** Minimum pool size */
  min: number;
  /** Maximum pool size */
  max: number;
  /** Idle timeout in ms */
  idleTimeoutMs: number;
  /** Connection acquisition timeout */
  acquireTimeoutMs: number;
  /** Health check interval */
  healthCheckIntervalMs: number;
}

/**
 * Cache manager configuration
 */
export interface CacheManagerConfig {
  /** Redis connection configuration */
  redis: RedisConnectionConfig;
  /** Connection pool configuration */
  pool: RedisPoolConfig;
  /** Cache type configurations */
  typeConfigs: Record<string, CacheTypeConfig>;
  /** Invalidation rules */
  invalidationRules: CacheInvalidationRule[];
  /** Enable cache statistics collection */
  statsEnabled: boolean;
  /** Statistics collection interval */
  statsIntervalMs: number;
  /** Global cache enable/disable */
  enabled: boolean;
  /** Key prefix for namespacing */
  keyPrefix: string;
}

/**
 * Cache operation result
 */
export interface CacheOperationResult {
  /** Operation succeeded */
  success: boolean;
  /** Cache key involved */
  key: string;
  /** Operation type */
  operation: 'get' | 'set' | 'delete' | 'invalidate';
  /** Cache hit (for get operations) */
  hit?: boolean;
  /** Error message if failed */
  error?: string;
  /** Operation duration in ms */
  durationMs: number;
}

/**
 * Batch cache operation result
 */
export interface BatchCacheResult {
  /** Total operations attempted */
  total: number;
  /** Successful operations */
  successful: number;
  /** Failed operations */
  failed: number;
  /** Individual results */
  results: CacheOperationResult[];
  /** Total duration in ms */
  totalDurationMs: number;
}

/**
 * Cache warming configuration
 */
export interface CacheWarmingConfig {
  /** Enable cache warming */
  enabled: boolean;
  /** Keys to pre-warm */
  keys: string[];
  /** Warming interval in ms */
  intervalMs: number;
  /** Maximum concurrent warming operations */
  maxConcurrent: number;
  /** Warming function */
  warmFunction: (key: string) => Promise<unknown>;
}

/**
 * Cache event types
 */
export enum CacheEventType {
  HIT = 'cache:hit',
  MISS = 'cache:miss',
  SET = 'cache:set',
  DELETE = 'cache:delete',
  INVALIDATE = 'cache:invalidate',
  EXPIRE = 'cache:expire',
  EVICT = 'cache:evict',
  ERROR = 'cache:error',
  WARM = 'cache:warm'
}

/**
 * Cache event
 */
export interface CacheEvent {
  /** Event type */
  type: CacheEventType;
  /** Cache key */
  key: string;
  /** Event timestamp */
  timestamp: Date;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Cache listener function
 */
export type CacheListener = (event: CacheEvent) => void;

/**
 * Cache serializer interface
 */
export interface CacheSerializer {
  /** Serialize value for storage */
  serialize(value: unknown): string | Buffer;
  /** Deserialize value from storage */
  deserialize(data: string | Buffer): unknown;
  /** Get serialization format name */
  getFormat(): string;
}
