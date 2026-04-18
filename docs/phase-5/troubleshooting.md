# Casper Phase 5 - Troubleshooting Guide

## Overview

This guide provides solutions for common issues encountered when deploying and operating the Casper Phase 5 system.

## Common Issues

### 1. Deployment Failures

#### Issue: Deployment stuck in progress

**Symptoms:**
- Deployment status remains `IN_PROGRESS` for extended period
- No new instances being created

**Solutions:**
1. Check deployment logs:
```bash
kubectl logs -l app=casper-api --tail=100
```

2. Verify resource availability:
```bash
kubectl describe deployment casper-api
```

3. Check for pending pods:
```bash
kubectl get pods -l app=casper-api
```

4. Force cancel and retry:
```typescript
await orchestrator.stop();
await orchestrator.deploy();
```

#### Issue: Health check failures

**Symptoms:**
- Deployment fails with `HEALTH_CHECK_FAILURE`
- Rollback triggered automatically

**Solutions:**
1. Verify health endpoint:
```bash
curl -v https://api.casper.app/health
```

2. Check health check configuration:
```typescript
const config = {
  healthCheck: {
    endpoint: '/health',
    intervalSeconds: 30,
    timeoutSeconds: 5,
    unhealthyThreshold: 3
  }
};
```

3. Increase timeout for slow startups:
```typescript
healthCheck: {
  ...config.healthCheck,
  timeoutSeconds: 15,
  unhealthyThreshold: 5
}
```

### 2. Performance Issues

#### Issue: High API latency

**Symptoms:**
- P95 latency > 1000ms
- User complaints about slow responses

**Solutions:**
1. Check cache hit rate:
```typescript
const metrics = optimizer.getMetrics();
console.log('Cache hit rate:', metrics.cache.hitRate);
```

2. Increase cache size:
```typescript
const cacheOptimizer = createCacheOptimizer({
  maxCacheSize: 2 * 1024 * 1024 * 1024 // 2GB
});
```

3. Enable query optimization:
```typescript
const queryOptimizer = createQueryOptimizer({
  enabled: true,
  queryCacheEnabled: true,
  batchingEnabled: true
});
```

4. Check database connections:
```typescript
const poolMetrics = pooler.getMetrics();
console.log('Pool utilization:', poolMetrics.utilization);
```

#### Issue: Memory leaks

**Symptoms:**
- Memory usage continuously increasing
- OOM kills occurring

**Solutions:**
1. Enable leak detection:
```typescript
const memoryManager = createMemoryManager({
  leakDetectionEnabled: true,
  leakDetectionThresholdBytes: 10 * 1024 * 1024
});
```

2. Check for unclosed connections:
```typescript
// Ensure connections are released
try {
  const conn = await pooler.acquire();
  // use connection
} finally {
  await pooler.release(conn);
}
```

3. Enable object pooling:
```typescript
const memoryManager = createMemoryManager({
  objectPool: {
    enabled: true,
    maxSize: 5000,
    idleTimeoutMs: 120000
  }
});
```

### 3. Load Balancing Issues

#### Issue: Uneven traffic distribution

**Symptoms:**
- Some backends overloaded, others idle
- High variance in response times

**Solutions:**
1. Check load balancing strategy:
```typescript
balancer.updateStrategy(LoadBalancingStrategy.LEAST_CONNECTIONS);
```

2. Verify backend health:
```typescript
const healthyBackends = balancer.getHealthyBackends();
console.log('Healthy backends:', healthyBackends.length);
```

3. Check circuit breaker state:
```typescript
const state = circuitBreaker.getState(backendId);
if (state === CircuitState.OPEN) {
  circuitBreaker.reset(backendId);
}
```

#### Issue: Backend marked unhealthy

**Symptoms:**
- Backends frequently marked as UNHEALTHY
- Traffic not being routed to healthy backends

**Solutions:**
1. Adjust health check thresholds:
```typescript
const healthChecker = createHealthChecker({
  unhealthyThreshold: 5,
  healthyThreshold: 3,
  intervalMs: 15000
});
```

2. Check backend logs for errors:
```bash
kubectl logs <backend-pod-name> --tail=50
```

3. Verify health endpoint response:
```bash
curl -f http://<backend-ip>:8080/health
```

### 4. Mobile API Issues

#### Issue: High mobile response times

**Symptoms:**
- Mobile API responses > 500ms
- Compression not helping

**Solutions:**
1. Verify compression is enabled:
```typescript
const compressor = createDataCompressor({
  enabled: true,
  algorithm: CompressionAlgorithm.BROTLI,
  minSizeBytes: 512
});
```

2. Check compression ratio:
```typescript
const result = await compressor.compress(data);
console.log('Compression ratio:', result.ratio);
```

3. Enable response caching:
```typescript
const gateway = createMobileApiGateway({
  responseCache: {
    enabled: true,
    defaultTtl: 300,
    maxTtl: 3600
  }
});
```

#### Issue: Offline sync failures

**Symptoms:**
- Operations stuck in PENDING state
- Sync not completing

**Solutions:**
1. Check sync status:
```typescript
const status = syncManager.getSyncStatus();
console.log('Pending:', status.pending, 'Failed:', status.failed);
```

2. Increase retry limits:
```typescript
const syncManager = createOfflineSyncManager({
  retry: {
    maxRetries: 10,
    backoffMultiplier: 2,
    initialDelayMs: 2000,
    maxDelayMs: 120000
  }
});
```

3. Resolve conflicts manually:
```typescript
await syncManager.resolveConflict(operationId, 'client-wins');
```

### 5. Push Notification Issues

#### Issue: Notifications not delivered

**Symptoms:**
- Users not receiving push notifications
- High error rate in delivery

**Solutions:**
1. Check device registration:
```typescript
const stats = pushManager.getDeliveryStats();
console.log('Success rate:', stats.successRate);
```

2. Verify FCM/APNs credentials:
```typescript
const pushManager = createPushNotificationManager({
  fcm: {
    projectId: 'correct-project-id',
    credentials: 'valid-credentials'
  }
});
```

3. Check rate limits:
```typescript
// Rate limit: 100/hour, 1000/day
// Implement batching for bulk sends
```

### 6. Testing Issues

#### Issue: Load tests failing

**Symptoms:**
- Load tests showing high error rates
- Tests timing out

**Solutions:**
1. Increase test timeout:
```typescript
const tester = createLoadTester({
  durationSeconds: 120,
  rampUpSeconds: 30
});
```

2. Reduce virtual users:
```typescript
const result = await tester.runTest('api-test', {
  virtualUsers: 50,
  requestsPerSecond: 500
});
```

3. Check target system capacity:
```bash
kubectl top pods -l app=casper-api
```

## Emergency Procedures

### System Outage

1. Check overall system health:
```bash
kubectl get pods
kubectl get nodes
```

2. Check recent deployments:
```typescript
const deployments = orchestrator.getDeployments();
const latest = deployments[deployments.length - 1];
```

3. Rollback if needed:
```typescript
await rollbackManager.executeRollback(
  latest.id,
  latest.previousVersion,
  RollbackReason.MANUAL
);
```

### Database Issues

1. Check connection pool:
```typescript
const metrics = pooler.getMetrics();
if (metrics.utilization > 0.9) {
  // Increase pool size or investigate connections
}
```

2. Check for slow queries:
```typescript
const recommendations = queryOptimizer.getRecommendations();
console.log(recommendations);
```

## Getting Help

- **Documentation**: See other guides in `docs/phase-5/`
- **GitHub Issues**: Report bugs at the project repository
- **On-Call**: Contact the on-call engineer via PagerDuty
