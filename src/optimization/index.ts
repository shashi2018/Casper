/**
 * Casper Performance Optimization System
 * 
 * Main entry point for the performance optimization module.
 * Provides cache optimization, query optimization, memory management,
 * and connection pooling for high-performance production deployment.
 * 
 * @module @casper/optimization
 */

// Types
export {
  OptimizationStrategy,
  CacheOptimizationConfig,
  QueryOptimizationConfig,
  MemoryOptimizationConfig,
  ConnectionPoolConfig,
  OptimizationMetrics,
  CacheMetrics,
  QueryMetrics,
  MemoryMetrics,
  ConnectionPoolMetrics,
  OptimizationRecommendation,
  OptimizationResult,
  PerformanceOptimizationConfig,
  DEFAULT_CACHE_OPTIMIZATION_CONFIG,
  DEFAULT_QUERY_OPTIMIZATION_CONFIG,
  DEFAULT_MEMORY_OPTIMIZATION_CONFIG,
  DEFAULT_CONNECTION_POOL_CONFIG,
  DEFAULT_PERFORMANCE_OPTIMIZATION_CONFIG
} from './types';

// Configuration
export {
  buildOptimizationConfig,
  validateOptimizationConfig,
  EnvironmentPresets
} from './config';

// Cache Optimizer
export {
  CacheOptimizer,
  createCacheOptimizer
} from './cache-optimizer';

// Query Optimizer
export {
  QueryOptimizer,
  createQueryOptimizer,
  QueryPlan,
  QueryExecutionResult,
  IndexSuggestion,
  QueryBatch
} from './query-optimizer';

// Memory Manager
export {
  MemoryManager,
  createMemoryManager
} from './memory-manager';

// Connection Pooler
export {
  ConnectionPooler,
  createConnectionPooler,
  ConnectionState,
  ConnectionFactory
} from './connection-pooler';

// Performance Optimizer
export {
  PerformanceOptimizer,
  createPerformanceOptimizer
} from './performance-optimizer';
