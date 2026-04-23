/**
 * Casper Enhanced ML Pipeline - Model Registry
 * 
 * Manages ML model registration, versioning, and lifecycle.
 * 
 * @module @casper/ml/pipeline/model-registry
 */

import {
  ModelMetadata,
  ModelRegistryEntry,
  ModelPerformanceMetrics,
  ModelStatus,
  MLModelType,
  MLPipelineConfig,
  DEFAULT_ML_PIPELINE_CONFIG
} from './types';

import { buildMLPipelineConfig } from './config';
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
 * ML Model Registry
 * 
 * Manages model registration, versioning, deployment, and lifecycle.
 */
export class ModelRegistry {
  private readonly config: MLPipelineConfig;
  private readonly logger: ServiceLogger;
  private readonly models: Map<string, ModelRegistryEntry> = new Map();
  private readonly modelVersions: Map<string, ModelRegistryEntry[]> = new Map();

  /**
   * Create a new model registry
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
  }

  /**
   * Register a new model
   * 
   * @param metadata - Model metadata
   * @param artifactPath - Path to model artifact
   * @param modelConfig - Model configuration
   * @returns Registered model entry
   */
  registerModel(
    metadata: Omit<ModelMetadata, 'createdAt' | 'updatedAt'>,
    artifactPath: string,
    modelConfig: Record<string, unknown> = {}
  ): ModelRegistryEntry {
    if (!this.config.modelRegistry.enabled) {
      this.logger.warn('Model registry is disabled');
      throw new Error('Model registry is disabled');
    }

    const now = new Date();
    const entry: ModelRegistryEntry = {
      metadata: {
        ...metadata,
        createdAt: now,
        updatedAt: now
      },
      artifactPath,
      config: modelConfig,
      performanceMetrics: {
        totalPredictions: 0,
        averageLatencyMs: 0,
        p95LatencyMs: 0,
        p99LatencyMs: 0,
        errorRate: 0
      },
      trafficWeight: 0
    };

    // Check model count limit
    const existingModels = this.getModelsByType(metadata.modelType);
    if (existingModels.length >= this.config.modelRegistry.maxModelsPerType) {
      this.logger.warn('Model limit reached for type', {
        modelType: metadata.modelType,
        limit: this.config.modelRegistry.maxModelsPerType
      });
    }

    // Store model
    this.models.set(metadata.id, entry);

    // Store version
    const versions = this.modelVersions.get(metadata.modelType) || [];
    versions.push(entry);
    this.modelVersions.set(metadata.modelType, versions);

    this.logger.info('Model registered', {
      modelId: metadata.id,
      modelType: metadata.modelType,
      version: metadata.version
    });

    return entry;
  }

  /**
   * Get a model by ID
   * 
   * @param modelId - Model ID
   * @returns Model entry or undefined
   */
  getModel(modelId: string): ModelRegistryEntry | undefined {
    return this.models.get(modelId);
  }

  /**
   * Get the active model for a type
   * 
   * @param modelType - Model type
   * @returns Active model entry or undefined
   */
  getActiveModel(modelType: MLModelType): ModelRegistryEntry | undefined {
    const models = this.getModelsByType(modelType);
    return models.find(m => m.metadata.status === ModelStatus.ACTIVE);
  }

  /**
   * Get all models for a type
   * 
   * @param modelType - Model type
   * @returns Array of model entries
   */
  getModelsByType(modelType: MLModelType): ModelRegistryEntry[] {
    return this.modelVersions.get(modelType) || [];
  }

  /**
   * Get all registered models
   * 
   * @returns Array of model entries
   */
  getAllModels(): ModelRegistryEntry[] {
    return Array.from(this.models.values());
  }

  /**
   * Update model status
   * 
   * @param modelId - Model ID
   * @param status - New status
   * @returns True if model was found and updated
   */
  updateModelStatus(modelId: string, status: ModelStatus): boolean {
    const model = this.models.get(modelId);
    if (!model) return false;

    model.metadata.status = status;
    model.metadata.updatedAt = new Date();

    if (status === ModelStatus.ACTIVE) {
      model.metadata.deployedAt = new Date();
    }

    this.logger.info('Model status updated', { modelId, status });
    return true;
  }

  /**
   * Update model performance metrics
   * 
   * @param modelId - Model ID
   * @param metrics - Performance metrics
   */
  updatePerformanceMetrics(modelId: string, metrics: Partial<ModelPerformanceMetrics>): void {
    const model = this.models.get(modelId);
    if (!model) return;

    model.performanceMetrics = {
      ...model.performanceMetrics,
      ...metrics
    };

    this.logger.debug('Model performance metrics updated', { modelId });
  }

  /**
   * Deploy a model
   * 
   * @param modelId - Model ID
   * @param trafficWeight - Traffic weight (0-1)
   * @returns True if model was found and deployed
   */
  deployModel(modelId: string, trafficWeight: number = 1.0): boolean {
    const model = this.models.get(modelId);
    if (!model) return false;

    // Set other models of same type to lower weight
    const modelsOfType = this.getModelsByType(model.metadata.modelType);
    for (const m of modelsOfType) {
      if (m.metadata.id !== modelId) {
        m.trafficWeight = Math.max(0, m.trafficWeight - trafficWeight);
        if (m.trafficWeight === 0 && m.metadata.status === ModelStatus.ACTIVE) {
          m.metadata.status = ModelStatus.READY;
        }
      }
    }

    model.metadata.status = ModelStatus.ACTIVE;
    model.metadata.deployedAt = new Date();
    model.trafficWeight = trafficWeight;
    model.metadata.updatedAt = new Date();

    this.logger.info('Model deployed', { modelId, trafficWeight });
    return true;
  }

  /**
   * Deprecate a model
   * 
   * @param modelId - Model ID
   * @returns True if model was found and deprecated
   */
  deprecateModel(modelId: string): boolean {
    return this.updateModelStatus(modelId, ModelStatus.DEPRECATED);
  }

  /**
   * Delete a model
   * 
   * @param modelId - Model ID
   * @returns True if model was found and deleted
   */
  deleteModel(modelId: string): boolean {
    const deleted = this.models.delete(modelId);

    if (deleted) {
      // Remove from versions
      for (const [type, versions] of this.modelVersions) {
        const filtered = versions.filter(v => v.metadata.id !== modelId);
        this.modelVersions.set(type, filtered);
      }

      this.logger.info('Model deleted', { modelId });
    }

    return deleted;
  }

  /**
   * Get registry statistics
   */
  getStats(): Record<string, unknown> {
    const modelsByType: Record<string, number> = {};
    const modelsByStatus: Record<string, number> = {};

    for (const model of this.models.values()) {
      const type = model.metadata.modelType;
      const status = model.metadata.status;

      modelsByType[type] = (modelsByType[type] || 0) + 1;
      modelsByStatus[status] = (modelsByStatus[status] || 0) + 1;
    }

    return {
      totalModels: this.models.size,
      modelsByType,
      modelsByStatus,
      enabled: this.config.modelRegistry.enabled
    };
  }
}

/**
 * Factory function to create model registry
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns ModelRegistry instance
 */
export function createModelRegistry(
  config?: Partial<MLPipelineConfig>,
  logger?: ServiceLogger
): ModelRegistry {
  return new ModelRegistry(config, logger);
}
