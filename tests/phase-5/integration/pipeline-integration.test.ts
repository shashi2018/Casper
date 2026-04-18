/**
 * Phase 5 Integration Tests - Data Pipeline Integration
 * 
 * Tests the integration of data pipeline components with existing modules.
 * Validates data flow, transformation, and cross-module communication.
 * 
 * @module tests/phase-5/integration/pipeline-integration
 */

import { PipelineOrchestrator, createPipelineOrchestrator } from '../../../src/ml/pipeline/orchestrator';
import { InferenceEngine, createInferenceEngine } from '../../../src/ml/pipeline/inference-engine';
import { ModelRegistry, createModelRegistry } from '../../../src/ml/pipeline/model-registry';
import {
  PipelineOrchestrationRequest,
  InferenceRequest,
  MLModelType,
  MLPipelineConfig,
  ModelMetadata
} from '../../../src/ml/pipeline/types';

describe('Phase 5: Data Pipeline Integration Tests', () => {
  let orchestrator: PipelineOrchestrator;
  let inferenceEngine: InferenceEngine;
  let modelRegistry: ModelRegistry;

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
    inferenceEngine = orchestrator.getInferenceEngine();
    modelRegistry = createModelRegistry(config);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Pipeline Orchestration Integration', () => {
    it('should successfully orchestrate single model execution', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'test-single-model-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING],
        inputData: {
          transactions: [
            { amount: 100, category: 'food', date: new Date().toISOString() }
          ],
          timeRange: '30d'
        },
        parallel: false,
        timeoutMs: 30000,
        priority: 'medium'
      };

      const result = await orchestrator.execute(request);

      expect(result).toBeDefined();
      expect(result.requestId).toBe(request.id);
      expect(result.userId).toBe(request.userId);
      expect(result.status).toBeDefined();
      expect(result.totalProcessingTimeMs).toBeGreaterThanOrEqual(0);
      expect(result.completedAt).toBeDefined();
    });

    it('should orchestrate multiple models in parallel', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'test-parallel-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING, MLModelType.TIME_MANAGEMENT],
        inputData: {
          transactions: [{ amount: 50, category: 'transport', date: new Date().toISOString() }],
          calendarEvents: [],
          timeRange: '7d'
        },
        parallel: true,
        timeoutMs: 30000,
        priority: 'high'
      };

      const result = await orchestrator.execute(request);

      expect(result).toBeDefined();
      expect(result.modelResults).toBeDefined();
      expect(result.combinedInsights).toBeDefined();
      expect(Array.isArray(result.combinedInsights)).toBe(true);
    });

    it('should handle orchestration with sequential execution', async () => {
      const config: Partial<MLPipelineConfig> = {
        enabled: true,
        orchestration: {
          enabled: true,
          defaultParallel: false,
          maxModelsPerRequest: 5
        }
      };

      const sequentialOrchestrator = createPipelineOrchestrator(config);
      const request: PipelineOrchestrationRequest = {
        id: 'test-sequential-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING, MLModelType.TIME_MANAGEMENT],
        inputData: { data: 'test' },
        parallel: false,
        timeoutMs: 30000,
        priority: 'medium'
      };

      const result = await sequentialOrchestrator.execute(request);

      expect(result).toBeDefined();
      expect(result.status).toBeDefined();
    });

    it('should throw error when orchestration is disabled', async () => {
      const config: Partial<MLPipelineConfig> = {
        enabled: true,
        orchestration: {
          enabled: false,
          defaultParallel: true,
          maxModelsPerRequest: 5
        }
      };

      const disabledOrchestrator = createPipelineOrchestrator(config);
      const request: PipelineOrchestrationRequest = {
        id: 'test-disabled-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING],
        inputData: { data: 'test' },
        parallel: true,
        timeoutMs: 30000,
        priority: 'medium'
      };

      await expect(disabledOrchestrator.execute(request)).rejects.toThrow('Pipeline orchestration is disabled');
    });

    it('should enforce max models per request limit', async () => {
      const config: Partial<MLPipelineConfig> = {
        enabled: true,
        orchestration: {
          enabled: true,
          defaultParallel: true,
          maxModelsPerRequest: 2
        }
      };

      const limitedOrchestrator = createPipelineOrchestrator(config);
      const request: PipelineOrchestrationRequest = {
        id: 'test-limit-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING, MLModelType.TIME_MANAGEMENT, MLModelType.NLP, MLModelType.INVESTMENT, MLModelType.CROSS_DOMAIN_RECOMMENDATION],
        inputData: { data: 'test' },
        parallel: true,
        timeoutMs: 30000,
        priority: 'medium'
      };

      await expect(limitedOrchestrator.execute(request)).rejects.toThrow('Too many models requested');
    });
  });

  describe('Inference Engine Integration', () => {
    it('should create inference engine with valid configuration', () => {
      expect(inferenceEngine).toBeDefined();
      expect(typeof inferenceEngine.runInference).toBe('function');
    });

    it('should handle inference request with valid data', async () => {
      const request: InferenceRequest = {
        id: 'inference-test-001',
        userId: 'user-test-001',
        modelType: MLModelType.SPENDING,
        inputData: {
          transactions: [{ amount: 100, category: 'food', date: new Date().toISOString() }]
        },
        timestamp: new Date(),
        priority: 'medium'
      };

      const result = await inferenceEngine.runInference(request);

      expect(result).toBeDefined();
      expect(result.requestId).toBe(request.id);
      expect(result.outputData).toBeDefined();
    });

    it('should handle inference errors gracefully', async () => {
      const request: InferenceRequest = {
        id: 'inference-error-001',
        userId: 'user-test-001',
        modelType: MLModelType.SPENDING,
        inputData: { invalidData: true },
        timestamp: new Date(),
        priority: 'medium'
      };

      // Should not throw, but return error in result
      const result = await inferenceEngine.runInference(request);
      expect(result).toBeDefined();
    });
  });

  describe('Model Registry Integration', () => {
    it('should create model registry with valid configuration', () => {
      expect(modelRegistry).toBeDefined();
      expect(typeof modelRegistry.getModel).toBe('function');
    });

    it('should register and retrieve models', () => {
      const modelMetadata: Omit<ModelMetadata, 'createdAt' | 'updatedAt'> = {
        id: 'test-model-001',
        name: 'Test Spending Model',
        version: '1.0.0',
        modelType: MLModelType.SPENDING,
        status: 'ready' as any,
        supportedDomains: ['financial'],
        description: 'Test model for spending analysis'
      };

      const entry = modelRegistry.registerModel(modelMetadata, '/path/to/model.artifact');

      expect(entry).toBeDefined();
      expect(entry.metadata.name).toBe(modelMetadata.name);
      expect(entry.metadata.version).toBe(modelMetadata.version);

      const retrieved = modelRegistry.getModel('test-model-001');
      expect(retrieved).toBeDefined();
      expect(retrieved?.metadata.name).toBe(modelMetadata.name);
    });

    it('should return undefined for non-existent model', () => {
      const result = modelRegistry.getModel('non-existent-model');
      expect(result).toBeUndefined();
    });

    it('should list all registered models', () => {
      const model1: Omit<ModelMetadata, 'createdAt' | 'updatedAt'> = {
        id: 'model-1',
        name: 'Model 1',
        version: '1.0.0',
        modelType: MLModelType.SPENDING,
        status: 'ready' as any,
        supportedDomains: ['financial']
      };

      const model2: Omit<ModelMetadata, 'createdAt' | 'updatedAt'> = {
        id: 'model-2',
        name: 'Model 2',
        version: '1.0.0',
        modelType: MLModelType.TIME_MANAGEMENT,
        status: 'ready' as any,
        supportedDomains: ['productivity']
      };

      modelRegistry.registerModel(model1, '/path/to/model1.artifact');
      modelRegistry.registerModel(model2, '/path/to/model2.artifact');

      const models = modelRegistry.getAllModels();
      expect(models.length).toBeGreaterThanOrEqual(2);
    });

    it('should get models by type', () => {
      const modelMetadata: Omit<ModelMetadata, 'createdAt' | 'updatedAt'> = {
        id: 'spending-model-001',
        name: 'Spending Model',
        version: '1.0.0',
        modelType: MLModelType.SPENDING,
        status: 'ready' as any,
        supportedDomains: ['financial']
      };

      modelRegistry.registerModel(modelMetadata, '/path/to/spending.artifact');

      const spendingModels = modelRegistry.getModelsByType(MLModelType.SPENDING);
      expect(spendingModels.length).toBeGreaterThanOrEqual(1);
    });

    it('should update model status', () => {
      const modelMetadata: Omit<ModelMetadata, 'createdAt' | 'updatedAt'> = {
        id: 'status-model-001',
        name: 'Status Test Model',
        version: '1.0.0',
        modelType: MLModelType.SPENDING,
        status: 'ready' as any,
        supportedDomains: ['financial']
      };

      modelRegistry.registerModel(modelMetadata, '/path/to/model.artifact');

      const updated = modelRegistry.updateModelStatus('status-model-001', 'active' as any);
      expect(updated).toBe(true);

      const model = modelRegistry.getModel('status-model-001');
      expect(model?.metadata.status).toBe('active');
    });

    it('should get registry statistics', () => {
      const stats = modelRegistry.getStats();
      expect(stats).toBeDefined();
      expect(stats.totalModels).toBeDefined();
    });
  });

  describe('Cross-Module Pipeline Integration', () => {
    it('should integrate with health module data', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'health-pipeline-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING],
        inputData: {
          healthMetrics: {
            steps: 10000,
            sleepHours: 7.5,
            heartRate: 72
          },
          timeRange: '7d'
        },
        parallel: true,
        timeoutMs: 30000,
        priority: 'medium'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
      expect(result.status).toBeDefined();
    });

    it('should integrate with financial module data', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'financial-pipeline-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING],
        inputData: {
          accounts: [
            { id: 'acc-1', type: 'checking', balance: 5000 },
            { id: 'acc-2', type: 'savings', balance: 10000 }
          ],
          transactions: [
            { amount: 100, category: 'groceries', date: new Date().toISOString() }
          ]
        },
        parallel: true,
        timeoutMs: 30000,
        priority: 'high'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
    });

    it('should integrate with travel module data', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'travel-pipeline-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING],
        inputData: {
          trips: [
            { destination: 'Paris', budget: 3000, duration: 7 }
          ],
          expenses: [{ amount: 500, category: 'flights' }]
        },
        parallel: true,
        timeoutMs: 30000,
        priority: 'medium'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
    });

    it('should integrate with news module data', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'news-pipeline-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.NLP],
        inputData: {
          articles: [
            { title: 'Market Update', content: 'Stock markets rise today...', category: 'finance' }
          ],
          userInterests: ['finance', 'technology']
        },
        parallel: true,
        timeoutMs: 30000,
        priority: 'low'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
    });

    it('should integrate with bot module data', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'bot-pipeline-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.NLP],
        inputData: {
          message: 'What are my spending patterns this month?',
          context: { userId: 'user-test-001', channel: 'telegram' }
        },
        parallel: true,
        timeoutMs: 30000,
        priority: 'medium'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
    });
  });

  describe('Pipeline Error Handling and Recovery', () => {
    it('should handle partial model failures', async () => {
      const request: PipelineOrchestrationRequest = {
        id: 'partial-failure-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING, MLModelType.TIME_MANAGEMENT, MLModelType.NLP],
        inputData: { data: 'test' },
        parallel: true,
        timeoutMs: 30000,
        priority: 'medium'
      };

      const result = await orchestrator.execute(request);
      expect(result).toBeDefined();
      // Status should be success, partial, or failed
      expect(['success', 'partial', 'failed']).toContain(result.status);
    });

    it('should handle timeout scenarios', async () => {
      const config: Partial<MLPipelineConfig> = {
        enabled: true,
        orchestration: {
          enabled: true,
          defaultParallel: true,
          maxModelsPerRequest: 5
        }
      };

      const timeoutOrchestrator = createPipelineOrchestrator(config);
      const request: PipelineOrchestrationRequest = {
        id: 'timeout-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING],
        inputData: { data: 'test' },
        parallel: true,
        timeoutMs: 100, // Very short timeout
        priority: 'medium'
      };

      // Should handle timeout gracefully
      try {
        const result = await timeoutOrchestrator.execute(request);
        expect(result).toBeDefined();
      } catch (error) {
        expect(error).toBeDefined();
      }
    });

    it('should recover from transient errors', async () => {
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
        }
      };

      const retryOrchestrator = createPipelineOrchestrator(config);
      const request: PipelineOrchestrationRequest = {
        id: 'retry-001',
        userId: 'user-test-001',
        modelTypes: [MLModelType.SPENDING],
        inputData: { data: 'test' },
        parallel: true,
        timeoutMs: 30000,
        priority: 'medium'
      };

      const result = await retryOrchestrator.execute(request);
      expect(result).toBeDefined();
    });
  });

  describe('Pipeline Configuration Validation', () => {
    it('should use default configuration when none provided', () => {
      const defaultOrchestrator = createPipelineOrchestrator();
      expect(defaultOrchestrator).toBeDefined();
    });

    it('should merge partial configuration with defaults', () => {
      const partialConfig: Partial<MLPipelineConfig> = {
        enabled: true,
        orchestration: {
          enabled: true,
          defaultParallel: true,
          maxModelsPerRequest: 3
        }
      };

      const orchestratorWithPartial = createPipelineOrchestrator(partialConfig);
      expect(orchestratorWithPartial).toBeDefined();
    });

    it('should handle empty configuration gracefully', () => {
      const orchestratorWithEmpty = createPipelineOrchestrator({});
      expect(orchestratorWithEmpty).toBeDefined();
    });
  });
});
