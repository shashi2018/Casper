/**
 * Casper Performance Optimization System - Configuration
 * 
 * Configuration builder and validation utilities for the performance optimization system.
 * 
 * @module @casper/optimization/config
 */

import {
  PerformanceOptimizationConfig,
  CacheOptimizationConfig,
  QueryOptimizationConfig,
  MemoryOptimizationConfig,
  ConnectionPoolConfig,
  OptimizationStrategy,
  DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG
} from './types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Environment variable names for optimization configuration
 */
const ENV_VARS = {
  OPTIMIZATION_ENABLED: 'OPTIMIZATION_ENABLED',
  OPTIMIZATION_STRATEGY: 'OPTIMIZATION_STRATEGY',
  CACHE_ENABLED: 'CACHE_OPTIMIZATION_ENABLED',
  CACHE_TARGET_HIT_RATE: 'CACHE_TARGET_HIT_RATE',
  CACHE_MAX_SIZE: 'CACHE_MAX_SIZE',
  QUERY_ENABLED: 'QUERY_OPTIMIZATION_ENABLED',
  QUERY_MAX_TIME: 'QUERY_MAX_TIME_MS',
  QUERY_CACHE_ENABLED: 'QUERY_CACHE_ENABLED',
  MEMORY_ENABLED: 'MEMORY_OPTIMIZATION_ENABLED',
  MEMORY_MAX_USAGE_PERCENT: 'MEMORY_MAX_USAGE_PERCENT',
  CONNECTION_ENABLED: 'CONNECTION_POOL_ENABLED',
  CONNECTION_MIN: 'CONNECTION_POOL_MIN',
  CONNECTION_MAX: 'CONNECTION_POOL_MAX'
} as const;

/**
 * Get environment variable value safely
 */
function getEnv(name: string): string | undefined {
  try {
    if (typeof process !== 'undefined' && process.env) {
      return process.env[name];
    }
  } catch {
    // Ignore errors accessing process
  }
  return undefined;
}

/**
 * Parse environment variable as boolean
 */
function parseBool(name: string, def: boolean): boolean {
  const v = getEnv(name);
  if (v === undefined) return def;
  return v.toLowerCase() === 'true' || v === '1';
}

/**
 * Parse environment variable as integer
 */
function parseInt_(name: string, def: number): number {
  const v = getEnv(name);
  if (v === undefined) return def;
  const n = Number.parseInt(v, 10);
  return Number.isNaN(n) ? def : n;
}

/**
 * Parse environment variable as float
 */
function parseFloat_(name: string, def: number): number {
  const v = getEnv(name);
  if (v === undefined) return def;
  const n = Number.parseFloat(v);
  return Number.isNaN(n) ? def : n;
}

/**
 * Parse optimization strategy from string
 */
function parseStrategy(name: string, def: OptimizationStrategy): OptimizationStrategy {
  const v = getEnv(name);
  if (v === undefined) return def;
  const lower = v.toLowerCase();
  if (lower === 'aggressive') return OptimizationStrategy.AGGRESSIVE;
  if (lower === 'conservative') return OptimizationStrategy.CONSERVATIVE;
  return OptimizationStrategy.BALANCED;
}

/**
 * Build performance optimization configuration from environment variables and overrides
 * 
 * @param overrides - Partial configuration to override defaults
 * @returns Complete performance optimization configuration
 */
export function buildOptimizationConfig(
  overrides?: Partial<PerformanceOptimizationConfig>
): PerformanceOptimizationConfig {
  const base = DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG;
  
  return {
    enabled: parseBool(ENV_VARS.OPTIMIZATION_ENABLED, base.enabled),
    strategy: parseStrategy(ENV_VARS.OPTIMIZATION_STRATEGY, base.strategy),
    cache: {
      enabled: parseBool(ENV_VARS.CACHE_ENABLED, base.cache.enabled),
      strategy: base.cache.strategy,
      targetHitRate: parseFloat_(ENV_VARS.CACHE_TARGET_HIT_RATE, base.cache.targetHitRate),
      maxCacheSize: parseInt_(ENV_VARS.CACHE_MAX_SIZE, base.cache.maxCacheSize),
      evictionPolicy: base.cache.evictionPolicy,
      prewarmEnabled: base.cache.prewarmEnabled,
      warmIntervalMs: base.cache.warmIntervalMs,
      adaptiveTtlEnabled: base.cache.adaptiveTtlEnabled,
      minTtlSeconds: base.cache.minTtlSeconds,
      maxTtlSeconds: base.cache.maxTtlSeconds,
      ...overrides?.cache
    },
    query: {
      enabled: parseBool(ENV_VARS.QUERY_ENABLED, base.query.enabled),
      strategy: base.query.strategy,
      maxQueryTimeMs: parseInt_(ENV_VARS.QUERY_MAX_TIME, base.query.maxQueryTimeMs),
      queryCacheEnabled: parseBool(ENV_VARS.QUERY_CACHE_ENABLED, base.query.queryCacheEnabled),
      queryCacheTtlSeconds: base.query.queryCacheTtlSeconds,
      planAnalysisEnabled: base.query.planAnalysisEnabled,
      maxComplexityScore: base.query.maxComplexityScore,
      autoIndexSuggestions: base.query.autoIndexSuggestions,
      queryTimeoutMs: base.query.queryTimeoutMs,
      batchingEnabled: base.query.batchingEnabled,
      maxBatchSize: base.query.maxBatchSize,
      ...overrides?.query
    },
    memory: {
      enabled: parseBool(ENV_VARS.MEMORY_ENABLED, base.memory.enabled),
      strategy: base.memory.strategy,
      maxMemoryUsagePercent: parseInt_(ENV_VARS.MEMORY_MAX_USAGE_PERCENT, base.memory.maxMemoryUsagePercent),
      warningThresholdPercent: base.memory.warningThresholdPercent,
      gcIntervalMs: base.memory.gcIntervalMs,
      leakDetectionEnabled: base.memory.leakDetectionEnabled,
      leakDetectionThresholdBytes: base.memory.leakDetectionThresholdBytes,
      objectPool: base.memory.objectPool,
      bufferPoolingEnabled: base.memory.bufferPoolingEnabled,
      maxBufferSize: base.memory.maxBufferSize,
      ...overrides?.memory
    },
    connectionPool: {
      enabled: parseBool(ENV_VARS.CONNECTION_ENABLED, base.connectionPool.enabled),
      strategy: base.connectionPool.strategy,
      minConnections: parseInt_(ENV_VARS.CONNECTION_MIN, base.connectionPool.minConnections),
      maxConnections: parseInt_(ENV_VARS.CONNECTION_MAX, base.connectionPool.maxConnections),
      acquireTimeoutMs: base.connectionPool.acquireTimeoutMs,
      idleTimeoutMs: base.connectionPool.idleTimeoutMs,
      maxLifetimeMs: base.connectionPool.maxLifetimeMs,
      healthCheckIntervalMs: base.connectionPool.healthCheckIntervalMs,
      validateOnBorrow: base.connectionPool.validateOnBorrow,
      validateOnReturn: base.connectionPool.validateOnReturn,
      evictionIntervalMs: base.connectionPool.evictionIntervalMs,
      ...overrides?.connectionPool
    },
    metricsIntervalMs: base.metricsIntervalMs,
    autoOptimizationEnabled: base.autoOptimizationEnabled,
    autoOptimizationThreshold: base.autoOptimizationThreshold,
    logLevel: base.logLevel,
    ...overrides
  };
}

/**
 * Validate performance optimization configuration
 * 
 * @param config - Configuration to validate
 * @returns Array of validation error messages (empty if valid)
 */
export function validateOptimizationConfig(config: PerformanceOptimizationConfig): string[] {
  const errors: string[] = [];

  // Cache validation
  if (config.cache.targetHitRate < 0 || config.cache.targetHitRate > 1) {
    errors.push('cache.targetHitRate must be between 0 and 1');
  }
  if (config.cache.maxCacheSize < 1024) {
    errors.push('cache.maxCacheSize must be at least 1024 bytes');
  }
  if (config.cache.minTtlSeconds >= config.cache.maxTtlSeconds) {
    errors.push('cache.minTtlSeconds must be less than cache.maxTtlSeconds');
  }

  // Query validation
  if (config.query.maxQueryTimeMs < 10) {
    errors.push('query.maxQueryTimeMs must be at least 10ms');
  }
  if (config.query.queryTimeoutMs < config.query.maxQueryTimeMs) {
    errors.push('query.queryTimeoutMs must be >= query.maxQueryTimeMs');
  }
  if (config.query.maxBatchSize < 1) {
    errors.push('query.maxBatchSize must be at least 1');
  }

  // Memory validation
  if (config.memory.maxMemoryUsagePercent < 10 || config.memory.maxMemoryUsagePercent > 100) {
    errors.push('memory.maxMemoryUsagePercent must be between 10 and 100');
  }
  if (config.memory.warningThresholdPercent >= config.memory.maxMemoryUsagePercent) {
    errors.push('memory.warningThresholdPercent must be less than memory.maxMemoryUsagePercent');
  }

  // Connection pool validation
  if (config.connectionPool.minConnections < 0) {
    errors.push('connectionPool.minConnections must be >= 0');
  }
  if (config.connectionPool.maxConnections < config.connectionPool.minConnections) {
    errors.push('connectionPool.maxConnections must be >= connectionPool.minConnections');
  }
  if (config.connectionPool.acquireTimeoutMs < 100) {
    errors.push('connectionPool.acquireTimeoutMs must be at least 100ms');
  }

  return errors;
}

/**
 * Create optimized configuration for different environments
 */
export const EnvironmentPresets = {
  /** Development environment - minimal optimization */
  development: (): PerformanceOptimizationConfig => ({
    ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG,
    enabled: true,
    strategy: OptimizationStrategy.CONSERVATIVE,
    cache: {
      ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG.cache,
      prewarmEnabled: false,
      maxCacheSize: 128 * 1024 * 1024 // 128MB
    },
    query: {
      ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG.query,
      maxQueryTimeMs: 5000
    },
    memory: {
      ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG.memory,
      maxMemoryUsagePercent: 90
    },
    connectionPool: {
      ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG.connectionPool,
      minConnections: 2,
      maxConnections: 10
    },
    logLevel: 'debug'
  }),

  /** Staging environment - balanced optimization */
  staging: (): PerformanceOptimizationConfig => ({
    ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG,
    enabled: true,
    strategy: OptimizationStrategy.BALANCED,
    cache: {
      ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG.cache,
      maxCacheSize: 256 * 1024 * 1024 // 256MB
    },
    connectionPool: {
      ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG.connectionPool,
      minConnections: 5,
      maxConnections: 25
    },
    logLevel: 'info'
  }),

  /** Production environment - aggressive optimization */
  production: (): PerformanceOptimizationConfig => ({
    ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG,
    enabled: true,
    strategy: OptimizationStrategy.AGGRESSIVE,
    cache: {
      ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG.cache,
      maxCacheSize: 1024 * 1024 * 1024, // 1GB
      targetHitRate: 0.95
    },
    query: {
      ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG.query,
      maxQueryTimeMs: 500,
      batchingEnabled: true,
      maxBatchSize: 200
    },
    memory: {
      ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG.memory,
      maxMemoryUsagePercent: 75,
      warningThresholdPercent: 65
    },
    connectionPool: {
      ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG.connectionPool,
      minConnections: 10,
      maxConnections: 100
    },
    logLevel: 'warn'
  }),

  /** High-throughput environment - maximum optimization */
  highThroughput: (): PerformanceOptimizationConfig => ({
    ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG,
    enabled: true,
    strategy: OptimizationStrategy.AGGRESSIVE,
    cache: {
      ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG.cache,
      maxCacheSize: 2048 * 1024 * 1024, // 2GB
      targetHitRate: 0.98,
      prewarmEnabled: true
    },
    query: {
      ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG.query,
      maxQueryTimeMs: 200,
      queryCacheEnabled: true,
      batchingEnabled: true,
      maxBatchSize: 500
    },
    memory: {
      ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG.memory,
      maxMemoryUsagePercent: 70,
      warningThresholdPercent: 60,
      objectPool: {
        enabled: true,
        maxSize: 5000,
        idleTimeoutMs: 120000
      }
    },
    connectionPool: {
      ...DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG.connectionPool,
      minConnections: 20,
      maxConnections: 200,
      healthCheckIntervalMs: 5000
    },
    autoOptimizationEnabled: true,
    autoOptimizationThreshold: 0.7,
    logLevel: 'error'
  })
};
