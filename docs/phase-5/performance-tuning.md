# Casper Phase 5 - Performance Tuning Guide

## Overview

This guide provides detailed instructions for tuning the performance of the Casper system using the Phase 5 optimization engine.

## Performance Optimization Engine

### Cache Optimization

#### Configuration

```typescript
import { createCacheOptimizer, CacheOptimizationConfig } from '@casper/optimization';

const config: CacheOptimizationConfig = {
  enabled: true,
  strategy: OptimizationStrategy.AGGRESSIVE,
  targetHitRate: 0.95,
  maxCacheSize: 1024 * 1024 * 1024, // 1GB
  evictionPolicy: 'lru',
  prewarmEnabled: true,
  adaptiveTtlEnabled: true,
  minTtlSeconds: 60,
  maxTtlSeconds: 3600
};

const cacheOptimizer = createCacheOptimizer(config);
await cacheOptimizer.start();
```

#### Tuning Tips

1. **Target Hit Rate**: Set to 0.95 for production, 0.90 for staging
2. **Cache Size**: Monitor memory usage and adjust accordingly
3. **Eviction Policy**: Use LRU for general workloads, LFU for read-heavy workloads
4. **Adaptive TTL**: Enable for dynamic workloads

### Query Optimization

#### Configuration

```typescript
import { createQueryOptimizer } from '@casper/optimization';

const queryOptimizer = createQueryOptimizer({
  enabled: true,
  maxQueryTimeMs: 500,
  queryCacheEnabled: true,
  queryCacheTtlSeconds: 300,
  batchingEnabled: true,
  maxBatchSize: 200
});
```

#### Tuning Tips

1. **Query Cache**: Enable for read-heavy workloads
2. **Batch Size**: Increase for bulk operations, decrease for latency-sensitive operations
3. **Complexity Score**: Set based on your database capabilities

### Memory Optimization

#### Configuration

```typescript
import { createMemoryManager } from '@casper/optimization';

const memoryManager = createMemoryManager({
  enabled: true,
  maxMemoryUsagePercent: 75,
  warningThresholdPercent: 65,
  gcIntervalMs: 30000,
  leakDetectionEnabled: true,
  objectPool: {
    enabled: true,
    maxSize: 1000,
    idleTimeoutMs: 60000
  }
});
```

#### Tuning Tips

1. **Memory Limit**: Set to 75% of available memory for production
2. **GC Interval**: Adjust based on allocation rate
3. **Object Pool**: Enable for frequently created/destroyed objects

### Connection Pooling

#### Configuration

```typescript
import { createConnectionPooler } from '@casper/optimization';

const pooler = createConnectionPooler({
  enabled: true,
  minConnections: 10,
  maxConnections: 100,
  acquireTimeoutMs: 5000,
  idleTimeoutMs: 30000,
  maxLifetimeMs: 3600000,
  healthCheckIntervalMs: 10000
}, connectionFactory);
```

#### Tuning Tips

1. **Min Connections**: Set to expected baseline load
2. **Max Connections**: Set based on database capacity
3. **Health Check**: Enable for production environments

## Load Balancing Optimization

### Strategy Selection

| Strategy | Best For | Notes |
|----------|----------|-------|
| Round-Robin | General workloads | Default, good for most cases |
| Weighted | Heterogeneous servers | Set weights based on capacity |
| Least Connections | Long-lived connections | Good for WebSocket/Streaming |
| IP Hash | Session affinity | Requires sticky sessions |

### Configuration

```typescript
import { createLoadBalancer } from '@casper/load-balancer';

const balancer = createLoadBalancer({
  strategy: LoadBalancingStrategy.ROUND_ROBIN,
  healthCheck: {
    enabled: true,
    intervalMs: 10000,
    timeoutMs: 5000,
    unhealthyThreshold: 3
  },
  circuitBreaker: {
    enabled: true,
    failureThreshold: 5,
    timeoutMs: 30000
  }
});
```

## Mobile API Optimization

### Compression

```typescript
import { createDataCompressor } from '@casper/mobile';

const compressor = createDataCompressor({
  enabled: true,
  algorithm: CompressionAlgorithm.BROTLI,
  level: 6,
  minSizeBytes: 1024
});
```

#### Tuning Tips

1. **Algorithm**: Use Brotli for best compression, Gzip for compatibility
2. **Level**: 4-6 for production balance
3. **Min Size**: Don't compress small payloads

## Performance Monitoring

### Metrics Collection

```typescript
import { createPerformanceOptimizer } from '@casper/optimization';

const optimizer = createPerformanceOptimizer();
await optimizer.start();

// Get metrics
const metrics = optimizer.getMetrics();
console.log('Cache hit rate:', metrics.cache.hitRate);
console.log('Query avg time:', metrics.query.avgQueryTimeMs);
console.log('Memory usage:', metrics.memory.rssBytes);
```

### Optimization Recommendations

```typescript
const recommendations = optimizer.getRecommendations();
for (const rec of recommendations) {
  console.log(`[${rec.priority}] ${rec.title}: ${rec.action}`);
}
```

## Benchmarking

### Running Benchmarks

```typescript
import { createBenchmarkRunner } from '@casper/testing';

const runner = createBenchmarkRunner({
  iterations: 10000,
  warmupIterations: 1000
});

const result = await runner.runBenchmark('api-test', async () => {
  await fetch('https://api.casper.app/health');
});

console.log('Avg latency:', result.avgLatencyMs, 'ms');
console.log('P99 latency:', result.p99LatencyMs, 'ms');
console.log('Ops/sec:', result.avgOpsPerSecond);
```

## Performance Targets

| Metric | Target | Notes |
|--------|--------|-------|
| API Response Time | < 100ms | P95 |
| Cache Hit Rate | > 95% | Production |
| Query Time | < 500ms | P95 |
| Memory Usage | < 75% | Of available |
| Error Rate | < 0.1% | Production |
| Uptime | > 99.9% | Production |
