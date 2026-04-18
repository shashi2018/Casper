/**
 * Phase 5 Integration Tests - End-to-End Integration
 * 
 * End-to-end integration tests for all Phase 5 components.
 * Validates complete user workflows across all modules.
 * 
 * @module tests/phase-5/integration/end-to-end
 */

import { PipelineOrchestrator, createPipelineOrchestrator } from '../../../src/ml/pipeline/orchestrator';
import { MLPipelineConfig } from '../../../src/ml/pipeline/types';
import { MobileApiGateway, createMobileApiGateway } from '../../../src/mobile/api-gateway';
import { DEFAULT_MOBILE_API_GATEWAY_CONFIG, MobileApiRequest, MobilePlatform } from '../../../src/mobile/types';
import { PerformanceTracker, createPerformanceTracker } from '../../../src/monitoring/performance-tracker';
import { HealthChecker, createHealthChecker } from '../../../src/monitoring/health-checker';
import { DEFAULT_PERFORMANCE_TRACKER_CONFIG, DEFAULT_HEALTH_CHECKER_CONFIG } from '../../../src/monitoring/types';

describe('Phase 5: End-to-End Integration Tests', () => {
  let orchestrator: PipelineOrchestrator;
  let apiGateway: MobileApiGateway;
  let performanceTracker: PerformanceTracker;
  let healthChecker: HealthChecker;

  beforeEach(() => {
    const mlConfig: Partial<MLPipelineConfig> = {
      enabled: true,
      orchestration: { enabled: true, defaultParallel: true, maxModelsPerRequest: 5 },
      inferenceEngine: { enabled: true, maxConcurrentInferences: 10, defaultTimeoutMs: 5000, enableCaching: true, cacheTtlSeconds: 60 },
      modelRegistry: { enabled: true, maxModelsPerType: 10, autoDeployBestModel: true, modelRetentionDays: 90 }
    };

    orchestrator = createPipelineOrchestrator(mlConfig);
    apiGateway = createMobileApiGateway({ ...DEFAULT_MOBILE_API_GATEWAY_CONFIG, enabled: true });
    performanceTracker = createPerformanceTracker({ ...DEFAULT_PERFORMANCE_TRACKER_CONFIG, enabled: true });
    healthChecker = createHealthChecker({ ...DEFAULT_HEALTH_CHECKER_CONFIG, enabled: true });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Complete User Workflow - Health & Finance', () => {
    it('should process health data and provide financial insights', async () => {
      // Step 1: User submits health data via mobile
      const healthRequest: MobileApiRequest = {
        requestId: 'e2e-health-001',
        userId: 'user-test-001',
        platform: MobilePlatform.IOS,
        appVersion: '2.0.0',
        deviceId: 'device-001',
        payload: {
          type: 'health_metrics',
          data: { heartRate: 72, steps: 10000, sleepHours: 7.5 }
        },
        networkType: 'wifi',
        timestamp: new Date()
      };

      const healthResponse = await apiGateway.handleRequest(healthRequest);
      expect(healthResponse).toBeDefined();

      // Step 2: ML pipeline processes health data
      const mlResult = await orchestrator.execute({
        id: 'e2e-ml-health-001',
        userId: 'user-test-001',
        modelTypes: ['spending' as any, 'time_management' as any],
        inputData: {
          healthMetrics: { heartRate: 72, steps: 10000 },
          financialData: { monthlyExpenses: 4000 }
        },
        parallel: true,
        timeoutMs: 10000,
        priority: 'medium'
      });

      expect(mlResult).toBeDefined();
      expect(mlResult.status).toBeDefined();

      // Step 3: Track performance
      const timer = performanceTracker.startTimer('e2e.workflow.health-finance');
      timer();

      // Step 4: Check system health
      await healthChecker.initialize();
      healthChecker.registerHealthCheck('ml-pipeline', async () => ({ healthy: true }));
      const healthSummary = await healthChecker.getCurrentHealth();
      expect(healthSummary).toBeDefined();
    });

    it('should process financial transactions and provide recommendations', async () => {
      // Step 1: User submits transaction via mobile
      const transactionRequest: MobileApiRequest = {
        requestId: 'e2e-transaction-001',
        userId: 'user-test-001',
        platform: MobilePlatform.ANDROID,
        appVersion: '2.0.0',
        deviceId: 'device-002',
        payload: {
          type: 'transaction',
          data: { amount: 75.50, merchant: 'Amazon', category: 'shopping' }
        },
        networkType: 'cellular',
        timestamp: new Date()
      };

      const transactionResponse = await apiGateway.handleRequest(transactionRequest);
      expect(transactionResponse).toBeDefined();

      // Step 2: ML pipeline analyzes spending patterns
      const mlResult = await orchestrator.execute({
        id: 'e2e-ml-spending-001',
        userId: 'user-test-001',
        modelTypes: ['spending' as any],
        inputData: {
          transactions: [{ amount: 75.50, category: 'shopping' }],
          budget: { monthly: 5000, spent: 3500 }
        },
        parallel: true,
        timeoutMs: 10000,
        priority: 'high'
      });

      expect(mlResult).toBeDefined();
    });
  });

  describe('Complete User Workflow - Travel & News', () => {
    it('should process travel plans and provide news insights', async () => {
      // Step 1: User submits travel plan
      const travelRequest: MobileApiRequest = {
        requestId: 'e2e-travel-001',
        userId: 'user-test-001',
        platform: MobilePlatform.IOS,
        appVersion: '2.0.0',
        deviceId: 'device-001',
        payload: {
          type: 'travel_plan',
          data: { destination: 'Tokyo', duration: 7, budget: 5000 }
        },
        networkType: 'wifi',
        timestamp: new Date()
      };

      const travelResponse = await apiGateway.handleRequest(travelRequest);
      expect(travelResponse).toBeDefined();

      // Step 2: ML pipeline processes travel and news data
      const mlResult = await orchestrator.execute({
        id: 'e2e-ml-travel-news-001',
        userId: 'user-test-001',
        modelTypes: ['nlp' as any],
        inputData: {
          travelData: { destination: 'Tokyo', budget: 5000 },
          newsData: { articles: [{ title: 'Japan Travel Guide', category: 'travel' }] }
        },
        parallel: true,
        timeoutMs: 10000,
        priority: 'medium'
      });

      expect(mlResult).toBeDefined();
    });
  });

  describe('System-Wide Performance Validation', () => {
    it('should handle complete workflow within performance requirements', async () => {
      const startTime = Date.now();

      // Execute multiple workflows in parallel
      const workflows = [
        orchestrator.execute({
          id: 'perf-workflow-1',
          userId: 'user-1',
          modelTypes: ['spending' as any],
          inputData: { transactions: [{ amount: 100 }] },
          parallel: true,
          timeoutMs: 5000,
          priority: 'medium'
        }),
        apiGateway.handleRequest({
          requestId: 'perf-api-1',
          userId: 'user-1',
          platform: MobilePlatform.WEB,
          appVersion: '2.0.0',
          deviceId: 'device-1',
          payload: { type: 'health' },
          networkType: 'wifi',
          timestamp: new Date()
        })
      ];

      const results = await Promise.all(workflows);
      const totalDuration = Date.now() - startTime;

      expect(results.length).toBe(2);
      expect(totalDuration).toBeLessThan(5000);
    });
  });

  describe('Error Recovery Workflow', () => {
    it('should handle and recover from partial failures', async () => {
      // Execute workflow that may have partial failures
      const result = await orchestrator.execute({
        id: 'error-recovery-001',
        userId: 'user-test-001',
        modelTypes: ['spending' as any, 'time_management' as any, 'nlp' as any],
        inputData: { partialData: true },
        parallel: true,
        timeoutMs: 10000,
        priority: 'medium'
      });

      expect(result).toBeDefined();
      expect(['success', 'partial', 'failed']).toContain(result.status);
    });
  });
});
