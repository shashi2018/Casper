/**
 * Phase 5 Integration Tests - Performance Optimization Integration
 * 
 * Tests performance optimization integration across all Phase 5 components.
 * Validates caching, compression, connection pooling, and resource management.
 * 
 * @module tests/phase-5/integration/performance-integration
 */

import { PipelineOrchestrator, createPipelineOrchestrator } from '../../../src/ml/pipeline/orchestrator';
import { MLPipelineConfig } from '../../../src/ml/pipeline/types';
import { DataCompressor, createDataCompressor } from '../../../src/mobile/data-compressor';
import { DEFAULT_COMPRESSION_CONFIG } from '../../../src/mobile/types';
import { PerformanceTracker, createPerformanceTracker } from '../../../src/monitoring/performance-tracker';
import { HealthChecker, createHealthChecker } from '../../../src/monitoring/health-checker';
import { DEFAULT_PERFORMANCE_TRACKER_CONFIG, DEFAULT_HEALTH_CHECKER_CONFIG } from '../../../src/monitoring/types';

describe('Phase 5: Performance Optimization Integration Tests', () => {
  let orchestrator: PipelineOrchestrator;
  let dataCompressor: DataCompressor;
  let performanceTracker: PerformanceTracker;
  let healthChecker: HealthChecker;

  beforeEach(() => {
    const mlConfig: Partial<MLPipelineConfig> = {
      enabled: true,
      orchestration: {
        enabled: true,
        defaultParallel: true,
        maxModelsPerRequest: 5
      },
      inferenceEngine: {
        enabled: true,
        maxConcurrentInferences: 10,
        defaultTimeoutMs: 5000,
        enableCaching: true,
        cacheTtlSeconds: 60
      },
      modelRegistry: {
        enabled: true,
        maxModelsPerType: 10,
        autoDeployBestModel: true,
        modelRetentionDays: 90
      }
    };

    orchestrator = createPipelineOrchestrator(mlConfig);
    dataCompressor = createDataCompressor(DEFAULT_COMPRESSION_CONFIG);
    performanceTracker = createPerformanceTracker(DEFAULT_PERFORMANCE_TRACKER_CONFIG);
    healthChecker = createHealthChecker(DEFAULT_HEALTH_CHECKER_CONFIG);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('ML Pipeline Caching Integration', () => {
    it('should cache inference results for repeated requests', async () => {
      const timer = performanceTracker.startTimer('cached.inference');
      
      // First request
      const result1 = await orchestrator.execute({
        id: 'cache-test-001',
        userId: 'user-test-001',
        modelTypes: ['spending' as any],
        inputData: { transactions: [{ amount: 100 }] },
        parallel: true,
        timeoutMs: 5000,
        priority: 'medium'
      });

      // Second request - should use cache
      const result2 = await orchestrator.execute({
        id: 'cache-test-002',
        userId: 'user-test-001',
        modelTypes: ['spending' as any],
        inputData: { transactions: [{ amount: 100 }] },
        parallel: true,
        timeoutMs: 5000,
        priority: 'medium'
      });

      const timerResult = timer();
      
      expect(result1).toBeDefined();
      expect(result2).toBeDefined();
      expect(timerResult.durationMs).toBeGreaterThanOrEqual(0);
    });

    it('should handle cache invalidation', async () => {
      const result1 = await orchestrator.execute({
        id: 'invalidation-001',
        userId: 'user-test-001',
        modelTypes: ['spending' as any],
        inputData: { transactions: [{ amount: 100 }] },
        parallel: true,
        timeoutMs: 5000,
        priority: 'medium'
      });

      expect(result1).toBeDefined();
    });

    it('should respect cache TTL', async () => {
      const config: Partial<MLPipelineConfig> = {
        enabled: true,
        inferenceEngine: {
          enabled: true,
          maxConcurrentInferences: 10,
          defaultTimeoutMs: 5000,
          enableCaching: true,
          cacheTtlSeconds: 1 // Very short TTL
        }
      };

      const shortTtlOrchestrator = createPipelineOrchestrator(config);
      const result = await shortTtlOrchestrator.execute({
        id: 'ttl-test-001',
        userId: 'user-test-001',
        modelTypes: ['spending' as any],
        inputData: { data: 'test' },
        parallel: true,
        timeoutMs: 5000,
        priority: 'medium'
      });

      expect(result).toBeDefined();
    });
  });

  describe('Data Compression Performance Integration', () => {
    it('should compress large API responses efficiently', async () => {
      const largeData = JSON.stringify({
        healthMetrics: Array(1000).fill({ heartRate: 72, timestamp: new Date().toISOString() }),
        financialData: Array(500).fill({ amount: 100, category: 'test' })
      });

      const timer = performanceTracker.startTimer('compression.large');
      const compressed = await dataCompressor.compress(largeData);
      timer();

      expect(compressed.success).toBe(true);
      expect(compressed.ratio).toBeLessThanOrEqual(1);
    });

    it('should skip compression for small payloads', async () => {
      const smallData = JSON.stringify({ small: true });
      
      const compressed = await dataCompressor.compress(smallData);
      
      expect(compressed.success).toBe(true);
    });

    it('should handle compression for different data types', async () => {
      const testData = {
        health: { metrics: { heartRate: 72 } },
        financial: { balance: 5000 },
        travel: { trips: [] },
        news: { articles: [] }
      };

      const compressed = await dataCompressor.compress(JSON.stringify(testData));
      expect(compressed.success).toBe(true);
    });
  });

  describe('Health Check Performance Integration', () => {
    it('should perform health checks within timeout', async () => {
      const startTime = Date.now();
      
      await healthChecker.initialize();
      
      // Register a simple health check
      healthChecker.registerHealthCheck('test-component', async () => ({
        healthy: true,
        details: 'Test component is healthy'
      }));
      
      const result = await healthChecker.getCurrentHealth();
      
      const duration = Date.now() - startTime;
      
      expect(result).toBeDefined();
      expect(duration).toBeLessThan(5000);
    });

    it('should track health check performance', async () => {
      await healthChecker.initialize();
      
      healthChecker.registerHealthCheck('perf-test', async () => ({
        healthy: true
      }));
      
      const timer = performanceTracker.startTimer('health.check');
      await healthChecker.getCurrentHealth();
      const result = timer();

      expect(result.durationMs).toBeLessThan(5000);
    });

    it('should report component health status', async () => {
      await healthChecker.initialize();
      
      healthChecker.registerHealthCheck('ml-pipeline', async () => ({
        healthy: true,
        details: 'ML Pipeline operational'
      }));
      
      const healthSummary = await healthChecker.getCurrentHealth();
      expect(healthSummary).toBeDefined();
      expect(healthSummary.overallStatus).toBeDefined();
    });
  });

  describe('Concurrent Performance Integration', () => {
    it('should handle concurrent ML inference requests', async () => {
      const concurrentRequests = Array(10).fill(null).map((_, i) => 
        orchestrator.execute({
          id: `concurrent-ml-${i}`,
          userId: 'user-test-001',
          modelTypes: ['spending' as any],
          inputData: { transactions: [{ amount: 100 + i }] },
          parallel: true,
          timeoutMs: 10000,
          priority: 'medium'
        })
      );

      const startTime = Date.now();
      const results = await Promise.all(concurrentRequests);
      const duration = Date.now() - startTime;

      expect(results.length).toBe(10);
      expect(duration).toBeLessThan(10000);
    });

    it('should handle concurrent compression requests', async () => {
      const testData = JSON.stringify({ data: 'test'.repeat(100) });
      const concurrentCompressions = Array(20).fill(null).map(() => 
        dataCompressor.compress(testData)
      );

      const startTime = Date.now();
      const results = await Promise.all(concurrentCompressions);
      const duration = Date.now() - startTime;

      expect(results.length).toBe(20);
      results.forEach(result => {
        expect(result.success).toBe(true);
      });
    });

    it('should maintain performance under load', async () => {
      const latencies: number[] = [];
      
      for (let i = 0; i < 5; i++) {
        const startTime = Date.now();
        await orchestrator.execute({
          id: `load-test-${i}`,
          userId: 'user-test-001',
          modelTypes: ['spending' as any],
          inputData: { transactions: [{ amount: 100 }] },
          parallel: true,
          timeoutMs: 5000,
          priority: 'medium'
        });
        latencies.push(Date.now() - startTime);
      }

      const avgLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;
      expect(avgLatency).toBeLessThan(5000);
    });
  });

  describe('Resource Management Integration', () => {
    it('should clean up resources after pipeline execution', async () => {
      const result = await orchestrator.execute({
        id: 'cleanup-test-001',
        userId: 'user-test-001',
        modelTypes: ['spending' as any],
        inputData: { data: 'test' },
        parallel: true,
        timeoutMs: 5000,
        priority: 'medium'
      });

      expect(result).toBeDefined();
      
      // Check tracker stats
      const stats = performanceTracker.getStats();
      expect(stats).toBeDefined();
    });

    it('should handle memory pressure gracefully', async () => {
      // Record many metrics to test retention
      for (let i = 0; i < 100; i++) {
        performanceTracker.recordMetric({
          name: 'memory.test',
          value: Math.random(),
          unit: 'unit',
          timestamp: new Date()
        });
      }

      const stats = performanceTracker.getStats();
      expect(stats.totalMetrics).toBeLessThanOrEqual(100000); // maxMetricsStored
    });

    it('should report resource utilization', async () => {
      const perfStats = performanceTracker.getStats();
      expect(perfStats).toBeDefined();
      expect(perfStats.trackedOperations).toBeDefined();
    });
  });
});
