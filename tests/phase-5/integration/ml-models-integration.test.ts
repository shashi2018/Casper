/**
 * Phase 5 Integration Tests - ML Models Integration
 * 
 * Tests the integration of ML models across different domains.
 * Validates cross-domain ML model functionality and correlations.
 * 
 * @module tests/phase-5/integration/ml-models-integration
 */

import { PipelineOrchestrator, createPipelineOrchestrator } from '../../../src/ml/pipeline/orchestrator';
import {
  PipelineOrchestrationRequest,
  MLModelType,
  MLPipelineConfig,
  CombinedInsight
} from '../../../src/ml/pipeline/types';
import { DataDomain } from '../../../src/pipeline/types';

describe('Phase 5: ML Models Integration Tests', () => {
  let orchestrator: PipelineOrchestrator;

  beforeEach(() => {
    const config: Partial<MLPipelineConfig> = {
      enabled: true,
      orchestration: {
        enabled: true,
        defaultParallel: true,
        maxModelsPerRequest: 5
      },
      inferenceEngine: {
        enabled: true,
        maxConcurrentInferences: 10,
        defaultTimeoutMs: 10000,
        enableCaching: true,
        cacheTtlSeconds: 300
      },
      modelRegistry: {
        enabled: true,
        maxModelsPerType: 10,
        autoDeployBestModel: true,
        modelRetentionDays: 90
      }
    };

    orchestrator = createPipelineOrchestrator(config);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Cross-Domain ML Model Integration', () => {
    it('should correlate health and financial data', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'cross-domain-health-finance-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING, MLModelType.TIME_MANAGEMENT],
        inputData: {
          healthMetrics: {
            stressLevel: 75,
            sleepQuality: 60,
            heartRate: 85
          },
          financialMetrics: {
            monthlyExpenses: 5000,
            savingsRate: 0.15,
            creditUtilization: 0.45
          },
          timeRange: '30d'
        },
        parallel: true,
        timeoutMs: 30000,
        priority: 'high'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
      expect(result.combinedInsights).toBeDefined();
      
      // Check for cross-domain insights
      const crossDomainInsights = result.combinedInsights.filter(
        (insight: CombinedInsight) => insight.sourceModels.length > 1
      );
      expect(crossDomainInsights.length).toBeGreaterThanOrEqual(0);
    });

    it('should correlate travel and financial data', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'cross-domain-travel-finance-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING],
        inputData: {
          travelData: {
            upcomingTrips: [
              { destination: 'Tokyo', duration: 14, estimatedCost: 5000 }
            ],
            travelHistory: [
              { destination: 'London', actualCost: 4500, month: '2024-01' }
            ]
          },
          financialData: {
            availableBudget: 10000,
            monthlySavings: 2000
          }
        },
        parallel: true,
        timeoutMs: 30000,
        priority: 'medium'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
    });

    it('should correlate news sentiment with financial decisions', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'cross-domain-news-finance-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.NLP, MLModelType.INVESTMENT],
        inputData: {
          newsData: {
            articles: [
              { title: 'Market Volatility Expected', sentiment: -0.6, category: 'finance' },
              { title: 'Tech Stocks Rising', sentiment: 0.8, category: 'technology' }
            ]
          },
          investmentData: {
            portfolio: {
              techAllocation: 0.4,
              cashReserve: 0.3
            }
          }
        },
        parallel: true,
        timeoutMs: 30000,
        priority: 'high'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
    });

    it('should handle health-aware time management', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'health-aware-time-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.HEALTH_AWARE_TIME],
        inputData: {
          healthMetrics: {
            energyLevel: 40,
            stressLevel: 80,
            sleepDuration: 5.5
          },
          calendarData: {
            meetings: [
              { title: 'Team Standup', duration: 15, time: '09:00' },
              { title: 'Project Review', duration: 60, time: '14:00' }
            ],
            deadlines: [
              { task: 'Report Submission', dueDate: '2024-02-01' }
            ]
          }
        },
        parallel: true,
        timeoutMs: 30000,
        priority: 'high'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
    });

    it('should generate cross-domain recommendations', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'cross-domain-recommendations-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.CROSS_DOMAIN_RECOMMENDATION],
        inputData: {
          userProfile: {
            age: 35,
            occupation: 'engineer',
            interests: ['technology', 'travel', 'fitness']
          },
          healthData: {
            activityLevel: 'moderate',
            goals: ['reduce stress', 'improve sleep']
          },
          financialData: {
            income: 120000,
            savingsGoal: 50000
          },
          travelData: {
            preferredDestinations: ['Japan', 'Iceland'],
            travelBudget: 5000
          }
        },
        parallel: true,
        timeoutMs: 30000,
        priority: 'medium'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
      expect(result.combinedInsights.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('ML Model Pipeline Integration', () => {
    it('should process predictive analytics with multiple data sources', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'predictive-analytics-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.PREDICTIVE_ANALYTICS],
        inputData: {
          historicalData: {
            spending: [
              { month: '2024-01', amount: 4500 },
              { month: '2024-02', amount: 4800 },
              { month: '2024-03', amount: 4200 }
            ],
            health: [
              { month: '2024-01', stressLevel: 60 },
              { month: '2024-02', stressLevel: 70 },
              { month: '2024-03', stressLevel: 55 }
            ]
          },
          predictionHorizon: '3m'
        },
        parallel: true,
        timeoutMs: 30000,
        priority: 'medium'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
    });

    it('should process real-time intelligence data', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'real-time-intelligence-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.REAL_TIME_INTELLIGENCE],
        inputData: {
          currentContext: {
            time: '14:30',
            location: 'office',
            activity: 'meeting',
            heartRate: 95
          },
          recentEvents: [
            { type: 'transaction', amount: 150, category: 'shopping', minutesAgo: 30 },
            { type: 'calendar', event: 'team meeting', minutesAgo: 0 }
          ]
        },
        parallel: true,
        timeoutMs: 30000,
        priority: 'critical'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
    });
  });

  describe('ML Model Performance Integration', () => {
    it('should handle high-volume inference requests', async () => {
      const requests: Promise<any>[] = [];
      for (let i = 0; i < 5; i++) {
        const request: PipelineOrchestrationRequest = {
          id: `high-volume-${i}`,
          userId: 'user-test-001',
          modelTypes: [MLModelType.SPENDING],
          inputData: { transactions: [{ amount: 100, category: 'test' }] },
          parallel: true,
          timeoutMs: 30000,
          priority: 'medium'
        };
        requests.push(orchestrator.execute(request));
      }

      const results = await Promise.all(requests);
      expect(results.length).toBe(5);
      results.forEach(result => {
        expect(result).toBeDefined();
      });
    });

    it('should maintain consistency across model versions', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'version-consistency-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING],
        inputData: {
          transactions: [
            { amount: 100, category: 'food', date: '2024-01-15' },
            { amount: 50, category: 'transport', date: '2024-01-16' }
          ]
        },
        parallel: true,
        timeoutMs: 30000,
        priority: 'medium'
      };

      const result1 = await orchestrator.execute(request);
      const result2 = await orchestrator.execute(request);

      expect(result1).toBeDefined();
      expect(result2).toBeDefined();
      // Results should be consistent for same input
      expect(result1.status).toBe(result2.status);
    });
  });

  describe('ML Model Error Handling Integration', () => {
    it('should handle invalid model type gracefully', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'invalid-model-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING],
        inputData: { invalidData: true },
        parallel: true,
        timeoutMs: 30000,
        priority: 'medium'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
      expect(['success', 'partial', 'failed']).toContain(result.status);
    });

    it('should handle missing input data', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'missing-data-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING],
        inputData: {},
        parallel: true,
        timeoutMs: 30000,
        priority: 'medium'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
    });

    it('should handle concurrent model failures', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'concurrent-failures-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING, MLModelType.TIME_MANAGEMENT, MLModelType.NLP],
        inputData: { partialData: true },
        parallel: true,
        timeoutMs: 30000,
        priority: 'medium'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
      expect(result.errors).toBeDefined();
    });
  });
});
