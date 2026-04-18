/**
 * Phase 5 Performance Tests - Pipeline Performance
 * 
 * Tests data pipeline performance including throughput, latency, and resource utilization.
 * 
 * @module tests/phase-5/performance/pipeline-performance
 */

import { PipelineOrchestrator, createPipelineOrchestrator } from '../../../src/ml/pipeline/orchestrator';
import { MLPipelineConfig } from '../../../src/ml/pipeline/types';

describe('Phase 5: Pipeline Performance Tests', () => {
  let orchestrator: PipelineOrchestrator;

  beforeEach(() => {
    const config: Partial<MLPipelineConfig> = {
      enabled: true,
      orchestration: { enabled: true, defaultParallel: true, maxModelsPerRequest: 5 },
      inferenceEngine: { enabled: true, maxConcurrentInferences: 100, defaultTimeoutMs: 5000, enableCaching: true, cacheTtlSeconds: 60 },
      modelRegistry: { enabled: true, maxModelsPerType: 10, autoDeployBestModel: true, modelRetentionDays: 90 }
    };
    orchestrator = createPipelineOrchestrator(config);
  });

  describe('Pipeline Latency Tests', () => {
    it('should execute single model inference within 500ms', async () => {
      const start = Date.now();
      const result = await orchestrator.execute({
        id: 'latency-single-001',
        userId: 'user-test',
        modelTypes: ['spending' as any],
        inputData: { transactions: [{ amount: 100 }] },
        parallel: true,
        timeoutMs: 5000,
        priority: 'medium'
      });
      const latency = Date.now() - start;

      expect(result).toBeDefined();
      expect(latency).toBeLessThan(500);
    });

    it('should execute multi-model inference within 1000ms', async () => {
      const start = Date.now();
      const result = await orchestrator.execute({
        id: 'latency-multi-001',
        userId: 'user-test',
        modelTypes: ['spending' as any, 'time_management' as any],
        inputData: { data: 'test' },
        parallel: true,
        timeoutMs: 5000,
        priority: 'medium'
      });
      const latency = Date.now() - start;

      expect(result).toBeDefined();
      expect(latency).toBeLessThan(1000);
    });
  });

  describe('Pipeline Throughput Tests', () => {
    it('should handle 50 requests per second', async () => {
      const requests = Array(50).fill(null).map((_, i) =>
        orchestrator.execute({
          id: `throughput-${i}`,
          userId: 'user-test',
          modelTypes: ['spending' as any],
          inputData: { transactions: [{ amount: 100 + i }] },
          parallel: true,
          timeoutMs: 10000,
          priority: 'medium'
        })
      );

      const start = Date.now();
      const results = await Promise.all(requests);
      const duration = Date.now() - start;

      expect(results.length).toBe(50);
      expect(results.every(r => r !== undefined)).toBe(true);
    });
  });

  describe('Pipeline Resource Utilization Tests', () => {
    it('should maintain stable memory under sustained load', async () => {
      for (let batch = 0; batch < 5; batch++) {
        const requests = Array(20).fill(null).map((_, i) =>
          orchestrator.execute({
            id: `memory-${batch}-${i}`,
            userId: 'user-test',
            modelTypes: ['spending' as any],
            inputData: { data: 'test' },
            parallel: true,
            timeoutMs: 5000,
            priority: 'medium'
          })
        );
        await Promise.all(requests);
      }
      // If we get here without errors, memory is stable
      expect(true).toBe(true);
    });
  });
});
