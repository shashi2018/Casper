/**
 * Casper Enhanced ML Pipeline
 *
 * Main entry point for the ML pipeline integration system.
 * Re-exports all modules for convenient imports.
 *
 * @module @casper/ml/pipeline
 *
 * @example
 * ```typescript
 * import {
 *   PipelineOrchestrator,
 *   createPipelineOrchestrator,
 *   MLModelType,
 *   ModelStatus
 * } from '@casper/ml/pipeline';
 *
 * const orchestrator = createPipelineOrchestrator();
 *
 * const result = await orchestrator.execute({
 *   id: 'req-1',
 *   userId: 'user-123',
 *   modelTypes: [MLModelType.HEALTH_AWARE_TIME, MLModelType.CROSS_DOMAIN_RECOMMENDATION],
 *   inputData: { healthMetrics: {}, schedule: {} },
 *   parallel: true,
 *   timeoutMs: 30000,
 *   priority: 'high'
 * });
 * ```
 */

// Types
export {
  ModelStatus,
  MLModelType,
  InferenceRequest,
  InferenceResponse,
  InferenceError,
  ModelMetadata,
  ModelRegistryEntry,
  ModelPerformanceMetrics,
  PipelineOrchestrationRequest,
  PipelineOrchestrationResult,
  CombinedInsight,
  MLPipelineConfig,
  DEFAULT_ML_PIPELINE_CONFIG
} from './types';

// Configuration
export {
  buildMLPipelineConfig,
  validateMLPipelineConfig
} from './config';

// Model Registry
export {
  ModelRegistry,
  createModelRegistry
} from './model-registry';

// Inference Engine
export {
  InferenceEngine,
  createInferenceEngine
} from './inference-engine';

// Pipeline Orchestrator
export {
  PipelineOrchestrator,
  createPipelineOrchestrator
} from './orchestrator';
