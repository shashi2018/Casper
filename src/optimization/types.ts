/**
 * Casper Performance Optimization System - Type Definitions
 * 
 * Comprehensive type definitions for performance optimization including
 * cache optimization, query optimization, memory management, and connection pooling.
 * 
 * @module @casper/optimization/types
 */

/**
 * Optimization strategy types
 */
export enum OptimizationStrategy {
  /** Aggressive optimization for maximum performance */
  AGGRESSIVE = 'aggressive',
  /** Balanced optimization for performance and resource usage */
  BALANCED = 'balanced',
  /** Conservative optimization for stability */
  CONSERVATIVE = 'conservative'
}

/**
 * Cache optimization configuration
 */
export interface CacheOptimizationConfig {
  /** Enable cache optimization */
  enabled: boolean;
  /** Optimization strategy */
  strategy: OptimizationStrategy;
  /** Cache hit rate target (0-1) */
  targetHitRate: number;
  /** Maximum cache size in bytes */
  maxCacheSize: number;
  /** Cache eviction policy */
  evictionPolicy: 'lru' | 'lfu' | 'fifo' | 'ttl';
  /** Pre-warm cache on startup */
  prewarmEnabled: boolean;
  /** Cache warming interval in ms */
  warmIntervalMs: number;
  /** Adaptive TTL enabled */
  adaptiveTtlEnabled: boolean;
  /** Minimum TTL in seconds */
  minTtlSeconds: number;
  /** Maximum TTL in seconds */
  maxTtlSeconds: number;
}

/**
 * Query optimization configuration
 */
export interface QueryOptimizationConfig {
  /** Enable query optimization */
  enabled: boolean;
  /** Optimization strategy */
  strategy: OptimizationStrategy;
  /** Maximum query execution time in ms */
  maxQueryTimeMs: number;
  /** Enable query caching */
  queryCacheEnabled: boolean;
  /** Query cache TTL in seconds */
  queryCacheTtlSeconds: number;
  /** Enable query plan analysis */
  planAnalysisEnabled: boolean;
  /** Maximum query complexity score */
  maxComplexityScore: number;
  /** Enable automatic indexing suggestions */
  autoIndexSuggestions: boolean;
  /** Query timeout in ms */
  queryTimeoutMs: number;
  /** Enable query batching */
  batchingEnabled: boolean;
  /** Maximum batch size */
  maxBatchSize: number;
}

/**
 * Memory optimization configuration
 */
export interface MemoryOptimizationConfig {
  /** Enable memory optimization */
  enabled: boolean;
  /** Optimization strategy */
  strategy: OptimizationStrategy;
  /** Maximum memory usage percentage (0-100) */
  maxMemoryUsagePercent: number;
  /** Memory warning threshold percentage (0-100) */
  warningThresholdPercent: number;
  /** GC interval in ms */
  gcIntervalMs: number;
  /** Enable memory leak detection */
  leakDetectionEnabled: boolean;
  /** Memory leak detection threshold in bytes */
  leakDetectionThresholdBytes: number;
  /** Object pool configuration */
  objectPool: {
    enabled: boolean;
    maxSize: number;
    idleTimeoutMs: number;
  };
  /** Enable buffer pooling */
  bufferPoolingEnabled: boolean;
  /** Maximum buffer size in bytes */
  maxBufferSize: number;
}

/**
 * Connection pool configuration
 */
export interface ConnectionPoolConfig {
  /** Enable connection pooling */
  enabled: boolean;
  /** Optimization strategy */
  strategy: OptimizationStrategy;
  /** Minimum pool size */
  minConnections: number;
  /** Maximum pool size */
  maxConnections: number;
  /** Connection acquisition timeout in ms */
  acquireTimeoutMs: number;
  /** Connection idle timeout in ms */
  idleTimeoutMs: number;
  /** Connection max lifetime in ms */
  maxLifetimeMs: number;
  /** Health check interval in ms */
  healthCheckIntervalMs: number;
  /** Enable connection validation */
  validateOnBorrow: boolean;
  /** Validate on return */
  validateOnReturn: boolean;
  /** Pool eviction interval in ms */
  evictionIntervalMs: number;
}

/**
 * Performance optimization metrics
 */
export interface OptimizationMetrics {
  /** Timestamp */
  timestamp: Date;
  /** Cache metrics */
  cache: CacheMetrics;
  /** Query metrics */
  query: QueryMetrics;
  /** Memory metrics */
  memory: MemoryMetrics;
  /** Connection pool metrics */
  connectionPool: ConnectionPoolMetrics;
}

/**
 * Cache optimization metrics
 */
export interface CacheMetrics {
  /** Cache hit rate (0-1) */
  hitRate: number;
  /** Cache miss rate (0-1) */
  missRate: number;
  /** Total cache entries */
  totalEntries: number;
  /** Cache memory usage in bytes */
  memoryUsageBytes: number;
  /** Eviction count */
  evictionCount: number;
  /** Average get latency in ms */
  avgGetLatencyMs: number;
  /** Average set latency in ms */
  avgSetLatencyMs: number;
}

/**
 * Query optimization metrics
 */
export interface QueryMetrics {
  /** Total queries executed */
  totalQueries: number;
  /** Average query time in ms */
  avgQueryTimeMs: number;
  /** P95 query time in ms */
  p95QueryTimeMs: number;
  /** P99 query time in ms */
  p99QueryTimeMs: number;
  /** Slow query count */
  slowQueryCount: number;
  /** Cached query count */
  cachedQueryCount: number;
  /** Query cache hit rate (0-1) */
  cacheHitRate: number;
  /** Average complexity score */
  avgComplexityScore: number;
}

/**
 * Memory optimization metrics
 */
export interface MemoryMetrics {
  /** Total memory usage in bytes */
  totalUsageBytes: number;
  /** Heap used in bytes */
  heapUsedBytes: number;
  /** Heap total in bytes */
  heapTotalBytes: number;
  /** External memory in bytes */
  externalBytes: number;
  /** RSS in bytes */
  rssBytes: number;
  /** GC pause time in ms */
  gcPauseTimeMs: number;
  /** GC frequency per minute */
  gcFrequencyPerMin: number;
  /** Potential memory leaks detected */
  potentialLeaks: number;
  /** Object pool utilization (0-1) */
  objectPoolUtilization: number;
}

/**
 * Connection pool metrics
 */
export interface ConnectionPoolMetrics {
  /** Active connections */
  activeConnections: number;
  /** Idle connections */
  idleConnections: number;
  /** Total connections */
  totalConnections: number;
  /** Pending acquisition requests */
  pendingRequests: number;
  /** Connection acquisition time in ms (avg) */
  avgAcquireTimeMs: number;
  /** Connection errors */
  errorCount: number;
  /** Connection timeouts */
  timeoutCount: number;
  /** Pool utilization (0-1) */
  utilization: number;
}

/**
 * Optimization recommendation
 */
export interface OptimizationRecommendation {
  /** Recommendation ID */
  id: string;
  /** Recommendation type */
  type: 'cache' | 'query' | 'memory' | 'connection';
  /** Priority level */
  priority: 'low' | 'medium' | 'high' | 'critical';
  /** Recommendation title */
  title: string;
  /** Detailed description */
  description: string;
  /** Expected improvement percentage */
  expectedImprovementPercent: number;
  /** Implementation effort */
  effort: 'low' | 'medium' | 'high';
  /** Recommended action */
  action: string;
  /** Configuration changes needed */
  configChanges?: Record<string, unknown>;
}

/**
 * Performance optimization result
 */
export interface OptimizationResult {
  /** Optimization succeeded */
  success: boolean;
  /** Optimization type */
  type: 'cache' | 'query' | 'memory' | 'connection';
  /** Duration in ms */
  durationMs: number;
  /** Improvement metrics */
  improvements: Record<string, number>;
  /** Error message if failed */
  error?: string;
  /** Recommendations generated */
  recommendations: OptimizationRecommendation[];
}

/**
 * Performance optimization configuration
 */
export interface PerformanceOptimizationConfig {
  /** Enable performance optimization */
  enabled: boolean;
  /** Optimization strategy */
  strategy: OptimizationStrategy;
  /** Cache optimization configuration */
  cache: CacheOptimizationConfig;
  /** Query optimization configuration */
  query: QueryOptimizationConfig;
  /** Memory optimization configuration */
  memory: MemoryOptimizationConfig;
  /** Connection pool configuration */
  connectionPool: ConnectionPoolConfig;
  /** Metrics collection interval in ms */
  metricsIntervalMs: number;
  /** Enable automatic optimization */
  autoOptimizationEnabled: boolean;
  /** Auto optimization threshold */
  autoOptimizationThreshold: number;
  /** Optimization log level */
  logLevel: 'debug' | 'info' | 'warn' | 'error';
}

/**
 * Default cache optimization configuration
 */
export const DEFAULT_CACHE_OPTIMIZATION_CONFIG: CacheOptimizationConfig = {
  enabled: true,
  strategy: OptimizationStrategy.BALANCED,
  targetHitRate: 0.9,
  maxCacheSize: 512 * 1024 * 1024, // 512MB
  evictionPolicy: 'lru',
  prewarmEnabled: true,
  warmIntervalMs: 60000,
  adaptiveTtlEnabled: true,
  minTtlSeconds: 60,
  maxTtlSeconds: 3600
};

/**
 * Default query optimization configuration
 */
export const DEFAULT_QUERY_OPTIMIZATION_CONFIG: QueryOptimizationConfig = {
  enabled: true,
  strategy: OptimizationStrategy.BALANCED,
  maxQueryTimeMs: 1000,
  queryCacheEnabled: true,
  queryCacheTtlSeconds: 300,
  planAnalysisEnabled: true,
  maxComplexityScore: 100,
  autoIndexSuggestions: true,
  queryTimeoutMs: 5000,
  batchingEnabled: true,
  maxBatchSize: 100
};

/**
 * Default memory optimization configuration
 */
export const DEFAULT_MEMORY_OPTIMIZATION_CONFIG: MemoryOptimizationConfig = {
  enabled: true,
  strategy: OptimizationStrategy.BALANCED,
  maxMemoryUsagePercent: 80,
  warningThresholdPercent: 70,
  gcIntervalMs: 30000,
  leakDetectionEnabled: true,
  leakDetectionThresholdBytes: 10 * 1024 * 1024, // 10MB
  objectPool: {
    enabled: true,
    maxSize: 1000,
    idleTimeoutMs: 60000
  },
  bufferPoolingEnabled: true,
  maxBufferSize: 1024 * 1024 // 1MB
};

/**
 * Default connection pool configuration
 */
export const DEFAULT_CONNECTION_POOL_CONFIG: ConnectionPoolConfig = {
  enabled: true,
  strategy: OptimizationStrategy.BALANCED,
  minConnections: 5,
  maxConnections: 50,
  acquireTimeoutMs: 5000,
  idleTimeoutMs: 30000,
  maxLifetimeMs: 3600000,
  healthCheckIntervalMs: 10000,
  validateOnBorrow: true,
  validateOnReturn: false,
  evictionIntervalMs: 60000
};

/**
 * Default performance optimization configuration
 */
export const DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG: PerformanceOptimizationConfig = {
  enabled: true,
  strategy: OptimizationStrategy.BALANCED,
  cache: DEFAULT_CACHE_OPTIMIZATION_CONFIG,
  query: DEFAULT_QUERY_OPTIMIZATION_CONFIG,
  memory: DEFAULT_MEMORY_OPTIMIZATION_CONFIG,
  connectionPool: DEFAULT_CONNECTION_POOL_CONFIG,
  metricsIntervalMs: 15000,
  autoOptimizationEnabled: true,
  autoOptimizationThreshold: 0.8,
  logLevel: 'info'
};
