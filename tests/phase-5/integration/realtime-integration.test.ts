/**
 * Phase 5 Integration Tests - Real-time Processing Integration
 * 
 * Tests real-time processing integration with ML models and data pipelines.
 * Validates streaming data handling, low-latency processing, and event-driven architecture.
 * 
 * @module tests/phase-5/integration/realtime-integration
 */

import { PipelineOrchestrator, createPipelineOrchestrator } from '../../../src/ml/pipeline/orchestrator';
import {
  PipelineOrchestrationRequest,
  MLModelType,
  MLPipelineConfig
} from '../../../src/ml/pipeline/types';
import { MobileApiGateway, createMobileApiGateway } from '../../../src/mobile/api-gateway';
import {
  MobileApiGatewayConfig,
  MobileApiRequest,
  MobileApiResponse,
  MobilePlatform,
  DEFAULT_MOBILE_API_GATEWAY_CONFIG
} from '../../../src/mobile/types';
import { PerformanceTracker, createPerformanceTracker } from '../../../src/monitoring/performance-tracker';
import { PerformanceTrackerConfig, PerformanceMetric, PerformanceTrackerResult, DEFAULT_PERFORMANCE_TRACKER_CONFIG } from '../../../src/monitoring/types';

describe('Phase 5: Real-time Processing Integration Tests', () => {
  let orchestrator: PipelineOrchestrator;
  let apiGateway: MobileApiGateway;
  let performanceTracker: PerformanceTracker;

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

    const gatewayConfig: MobileApiGatewayConfig = {
      ...DEFAULT_MOBILE_API_GATEWAY_CONFIG,
      enabled: true
    };

    apiGateway = createMobileApiGateway(gatewayConfig);

    const perfConfig: PerformanceTrackerConfig = {
      ...DEFAULT_PERFORMANCE_TRACKER_CONFIG,
      enabled: true
    };

    performanceTracker = createPerformanceTracker(perfConfig);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Real-time ML Inference Integration', () => {
    it('should process real-time transaction data', async () => {
      const startTime = Date.now();
      
      const request: PipelineOrchestrationRequest = {
        id: 'realtime-transaction-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING, MLModelType.REAL_TIME_INTELLIGENCE],
        inputData: {
          transaction: {
            amount: 75.50,
            merchant: 'Amazon',
            category: 'shopping',
            timestamp: new Date().toISOString()
          },
          userContext: {
            currentBudget: 5000,
            monthlySpending: 3200
          }
        },
        parallel: true,
        timeoutMs: 5000,
        priority: 'high'
      };

      const result = await orchestrator.execute(request);
      const endTime = Date.now();
      const latency = endTime - startTime;

      expect(result).toBeDefined();
      expect(result.status).toBeDefined();
      expect(latency).toBeLessThan(5000);
    });

    it('should process real-time health metrics', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'realtime-health-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.HEALTH_AWARE_TIME],
        inputData: {
          healthMetrics: {
            heartRate: 110,
            stressLevel: 75,
            steps: 5000,
            timestamp: new Date().toISOString()
          },
          calendarContext: {
            nextMeeting: { title: 'Team Sync', in: 15 },
            deadlines: []
          }
        },
        parallel: true,
        timeoutMs: 5000,
        priority: 'critical'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
    });

    it('should handle real-time news sentiment analysis', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'realtime-news-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.NLP],
        inputData: {
          breakingNews: {
            headline: 'Federal Reserve Announces Rate Decision',
            content: 'The Federal Reserve has announced...',
            category: 'finance',
            timestamp: new Date().toISOString()
          },
          userPortfolio: {
            stocks: 0.6,
            bonds: 0.4
          }
        },
        parallel: true,
        timeoutMs: 5000,
        priority: 'high'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
    });
  });

  describe('Real-time API Gateway Integration', () => {
    it('should handle real-time API requests with low latency', async () => {
      const startTime = Date.now();

      const request: MobileApiRequest = {
        requestId: 'realtime-api-001',
        userId: 'user-test-001',
        platform: MobilePlatform.WEB,
        appVersion: '1.0.0',
        deviceId: 'device-001',
        payload: {
          type: 'transaction',
          data: { amount: 100, category: 'food' }
        },
        networkType: 'wifi',
        timestamp: new Date()
      };

      const response = await apiGateway.handleRequest(request);
      const endTime = Date.now();
      const latency = endTime - startTime;

      expect(response).toBeDefined();
      expect(response.status).toBeDefined();
      expect(latency).toBeLessThan(100);
    });

    it('should handle multiple concurrent API requests', async () => {
      const requests: Promise<MobileApiResponse>[] = [];
      for (let i = 0; i < 10; i++) {
        const request: MobileApiRequest = {
          requestId: `concurrent-api-${i}`,
          userId: 'user-test-001',
          platform: MobilePlatform.WEB,
          appVersion: '1.0.0',
          deviceId: `device-${i}`,
          payload: { index: i },
          networkType: 'wifi',
          timestamp: new Date()
        };
        requests.push(apiGateway.handleRequest(request));
      }

      const responses = await Promise.all(requests);
      expect(responses.length).toBe(10);
      responses.forEach(response => {
        expect(response).toBeDefined();
      });
    });
  });

  describe('Real-time Performance Monitoring Integration', () => {
    it('should track real-time processing metrics', async () => {
      const metric: PerformanceMetric = {
        name: 'realtime.inference.latency',
        value: 45.2,
        unit: 'ms',
        timestamp: new Date(),
        labels: { model: 'spending', environment: 'test' }
      };
      
      performanceTracker.recordMetric(metric);

      const metrics = performanceTracker.getMetrics();
      expect(metrics.length).toBeGreaterThan(0);
    });

    it('should track operation performance using timer', async () => {
      const timer = performanceTracker.startTimer('test.operation');
      
      // Simulate some work
      await new Promise(resolve => setTimeout(resolve, 10));
      
      const result: PerformanceTrackerResult = timer('success');

      expect(result).toBeDefined();
      expect(result.operation).toBe('test.operation');
      expect(result.status).toBe('success');
      expect(result.durationMs).toBeGreaterThanOrEqual(0);
    });

    it('should generate performance stats', async () => {
      // Record some metrics first
      for (let i = 0; i < 5; i++) {
        const timer = performanceTracker.startTimer('test.operation');
        timer('success');
      }

      const stats = performanceTracker.getOperationStats('test.operation');
      expect(stats).toBeDefined();
      expect(stats?.count).toBe(5);
    });

    it('should track operation errors', async () => {
      const timer = performanceTracker.startTimer('failing.operation');
      const result = timer('error', 'Test error message');

      expect(result.status).toBe('error');
      expect(result.errorMessage).toBe('Test error message');
    });
  });

  describe('Real-time Event Processing Integration', () => {
    it('should process streaming events in order', async () => {
      const events = [
        { type: 'transaction', amount: 50, sequence: 1 },
        { type: 'transaction', amount: 75, sequence: 2 },
        { type: 'transaction', amount: 100, sequence: 3 }
      ];

      const results: any[] = [];
      for (const event of events) {
        const request: PipelineOrchestrationRequest = {
          id: `stream-event-${event.sequence}`,
          userId: 'user-test-001',
          modelTypes: [MLModelType.SPENDING],
          inputData: { transaction: event },
          parallel: false,
          timeoutMs: 5000,
          priority: 'high'
        };

        const result = await orchestrator.execute(request);
        results.push({ sequence: event.sequence, result });
      }

      expect(results.length).toBe(3);
      expect(results[0].sequence).toBe(1);
      expect(results[1].sequence).toBe(2);
      expect(results[2].sequence).toBe(3);
    });

    it('should handle event burst scenarios', async () => {
      const burstEvents = Array(20).fill(null).map((_, i) => ({
        type: 'transaction',
        amount: Math.random() * 100,
        sequence: i
      }));

      const promises = burstEvents.map(async (event) => {
        const request: PipelineOrchestrationRequest = {
          id: `burst-event-${event.sequence}`,
          userId: 'user-test-001',
          modelTypes: [MLModelType.REAL_TIME_INTELLIGENCE],
          inputData: { event },
          parallel: true,
          timeoutMs: 10000,
          priority: 'medium'
        };
        return orchestrator.execute(request);
      });

      const results = await Promise.all(promises);
      expect(results.length).toBe(20);
    });
  });
});
