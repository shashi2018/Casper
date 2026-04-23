/**
 * Casper Enhanced ML Pipeline - Orchestrator
 * 
 * Orchestrates ML model execution across multiple models,
 * combining results into unified insights.
 * 
 * @module @casper/ml/pipeline/orchestrator
 */

import {
  PipelineOrchestrationRequest,
  PipelineOrchestrationResult,
  CombinedInsight,
  InferenceRequest,
  InferenceResponse,
  InferenceError,
  MLModelType,
  MLPipelineConfig,
  DEFAULT_ML_PIPELINE_CONFIG
} from './types';

import { buildMLPipelineConfig } from './config';
import { InferenceEngine, createInferenceEngine } from './inference-engine';
import { getLogger } from '../../bot/utils/logger';

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); },
  debug: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.debug(msg, meta ?? {}); }
};

/**
 * ML Pipeline Orchestrator
 * 
 * Coordinates execution of multiple ML models, combines results,
 * and generates unified insights.
 */
export class PipelineOrchestrator {
  private readonly config: MLPipelineConfig;
  private readonly logger: ServiceLogger;
  private readonly inferenceEngine: InferenceEngine;

  /**
   * Create a new pipeline orchestrator
   * 
   * @param config - Pipeline configuration
   * @param logger - Optional logger
   */
  constructor(
    config?: Partial<MLPipelineConfig>,
    logger?: ServiceLogger
  ) {
    this.config = buildMLPipelineConfig(config);
    this.logger = logger || defaultLogger;
    this.inferenceEngine = createInferenceEngine(config, logger);
  }

  /**
   * Execute an orchestration request
   * 
   * @param request - Orchestration request
   * @returns Orchestration result
   */
  async execute(request: PipelineOrchestrationRequest): Promise<PipelineOrchestrationResult> {
    if (!this.config.orchestration.enabled) {
      throw new Error('Pipeline orchestration is disabled');
    }

    // Validate model count
    if (request.modelTypes.length > this.config.orchestration.maxModelsPerRequest) {
      throw new Error(
        `Too many models requested: ${request.modelTypes.length}. Maximum: ${this.config.orchestration.maxModelsPerRequest}`
      );
    }

    this.logger.info('Executing pipeline orchestration', {
      requestId: request.id,
      modelCount: request.modelTypes.length,
      parallel: request.parallel
    });

    const startTime = Date.now();
    const modelResults: Record<string, InferenceResponse> = {};
    const errors: InferenceError[] = [];

    // Execute models
    if (request.parallel) {
      // Parallel execution
      const promises = request.modelTypes.map(async (modelType) => {
        try {
          const inferenceRequest: InferenceRequest = {
            id: `${request.id}-${modelType}`,
            userId: request.userId,
            modelType,
            inputData: request.inputData,
            timestamp: new Date(),
            priority: request.priority
          };

          const result = await this.inferenceEngine.runInference(inferenceRequest);
          return { modelType, result };
        } catch (error) {
          return {
            modelType,
            error: {
              code: 'ORCHESTRATION_ERROR',
              message: (error as Error).message
            }
          };
        }
      });

      const results = await Promise.all(promises);

      for (const item of results) {
        const { modelType } = item;
        const result = (item as any).result;
        const error = (item as any).error;
        if (result) {
          modelResults[modelType] = result;
        }
        if (error) {
          errors.push(error);
        }
      }
    } else {
      // Sequential execution
      for (const modelType of request.modelTypes) {
        try {
          const inferenceRequest: InferenceRequest = {
            id: `${request.id}-${modelType}`,
            userId: request.userId,
            modelType,
            inputData: request.inputData,
            timestamp: new Date(),
            priority: request.priority
          };

          const result = await this.inferenceEngine.runInference(inferenceRequest);
          modelResults[modelType] = result;
        } catch (error) {
          errors.push({
            code: 'ORCHESTRATION_ERROR',
            message: (error as Error).message
          });
        }
      }
    }

    // Generate combined insights
    const combinedInsights = this.generateCombinedInsights(modelResults);

    // Determine status
    const status = errors.length === 0
      ? 'success'
      : errors.length < request.modelTypes.length
        ? 'partial'
        : 'failed';

    const totalProcessingTimeMs = Date.now() - startTime;

    const result: PipelineOrchestrationResult = {
      requestId: request.id,
      userId: request.userId,
      modelResults,
      combinedInsights,
      totalProcessingTimeMs,
      status,
      errors,
      completedAt: new Date()
    };

    this.logger.info('Pipeline orchestration completed', {
      requestId: request.id,
      status,
      modelResults: Object.keys(modelResults).length,
      insights: combinedInsights.length,
      errors: errors.length,
      processingTimeMs: totalProcessingTimeMs
    });

    return result;
  }

  /**
   * Get inference engine
   */
  getInferenceEngine(): InferenceEngine {
    return this.inferenceEngine;
  }

  /**
   * Generate combined insights from model results
   */
  private generateCombinedInsights(
    modelResults: Record<string, InferenceResponse>
  ): CombinedInsight[] {
    const insights: CombinedInsight[] = [];

    // Extract insights from each model result
    for (const [modelType, result] of Object.entries(modelResults)) {
      const outputData = result.outputData;

      // Check for insights in output
      if (outputData.insights && Array.isArray(outputData.insights)) {
        for (const insight of outputData.insights) {
          insights.push({
            id: `insight-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            title: insight.title || `${modelType} insight`,
            description: insight.description || '',
            sourceModels: [modelType as MLModelType],
            confidence: insight.confidence || result.confidence,
            priority: insight.priority || 'medium',
            actions: insight.actions || []
          });
        }
      }

      // Check for recommendations
      if (outputData.recommendations && Array.isArray(outputData.recommendations)) {
        for (const rec of outputData.recommendations) {
          insights.push({
            id: `insight-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            title: rec.title || `${modelType} recommendation`,
            description: rec.description || '',
            sourceModels: [modelType as MLModelType],
            confidence: rec.confidence || result.confidence,
            priority: rec.priority || 'medium',
            actions: rec.actions || [rec.text || '']
          });
        }
      }

      // Check for predictions
      if (outputData.predictions && Array.isArray(outputData.predictions)) {
        insights.push({
          id: `insight-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          title: `${modelType} predictions available`,
          description: `${outputData.predictions.length} predictions generated`,
          sourceModels: [modelType as MLModelType],
          confidence: result.confidence,
          priority: 'medium',
          actions: ['Review predictions for actionable insights']
        });
      }
    }

    // Look for cross-model correlations
    const modelTypes = Object.keys(modelResults);
    if (modelTypes.length >= 2) {
      insights.push({
        id: `insight-cross-${Date.now()}`,
        title: 'Cross-model analysis available',
        description: `Results from ${modelTypes.length} models can be combined for deeper insights`,
        sourceModels: modelTypes as MLModelType[],
        confidence: 0.7,
        priority: 'high',
        actions: ['Run cross-domain analysis for holistic insights']
      });
    }

    return insights;
  }
}

/**
 * Factory function to create pipeline orchestrator
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns PipelineOrchestrator instance
 */
export function createPipelineOrchestrator(
  config?: Partial<MLPipelineConfig>,
  logger?: ServiceLogger
): PipelineOrchestrator {
  return new PipelineOrchestrator(config, logger);
}
