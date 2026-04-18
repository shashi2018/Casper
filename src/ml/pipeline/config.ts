/**
 * Casper Enhanced ML Pipeline - Configuration
 * 
 * Configuration builder and validation utilities for the ML pipeline.
 * 
 * @module @casper/ml/pipeline/config
 */

import {
  MLPipelineConfig,
  DEFAULT_ML_PIPELINE_CONFIG
} from './types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Environment variable names for ML pipeline configuration
 */
const ENV_VARS = {
  ML_PIPELINE_ENABLED: 'ML_PIPELINE_ENABLED',
  ML_REGISTRY_ENABLED: 'ML_REGISTRY_ENABLED',
  ML_REGISTRY_MAX_MODELS: 'ML_REGISTRY_MAX_MODELS',
  ML_REGISTRY_AUTO_DEPLOY: 'ML_REGISTRY_AUTO_DEPLOY',
  ML_INFERENCE_ENABLED: 'ML_INFERENCE_ENABLED',
  ML_INFERENCE_MAX_CONCURRENT: 'ML_INFERENCE_MAX_CONCURRENT',
  ML_INFERENCE_TIMEOUT: 'ML_INFERENCE_TIMEOUT',
  ML_INFERENCE_CACHE: 'ML_INFERENCE_CACHE',
  ML_INFERENCE_CACHE_TTL: 'ML_INFERENCE_CACHE_TTL',
  ML_ORCHESTRATION_ENABLED: 'ML_ORCHESTRATION_ENABLED',
  ML_ORCHESTRATION_PARALLEL: 'ML_ORCHESTRATION_PARALLEL',
  ML_ORCHESTRATION_MAX_MODELS: 'ML_ORCHESTRATION_MAX_MODELS'
} as const;

/**
 * Get environment variable value safely
 */
function getEnv(name: string): string | undefined {
  try {
    if (typeof process !== 'undefined' && process.env) {
      return process.env[name];
    }
  } catch {
    // Ignore errors accessing process
  }
  return undefined;
}

/**
 * Parse environment variable as boolean
 */
function parseBool(name: string, def: boolean): boolean {
  const v = getEnv(name);
  if (v === undefined) return def;
  return v.toLowerCase() === 'true' || v === '1';
}

/**
 * Parse environment variable as integer
 */
function parseInt_(name: string, def: number): number {
  const v = getEnv(name);
  if (v === undefined) return def;
  const n = Number.parseInt(v, 10);
  return Number.isNaN(n) ? def : n;
}

/**
 * Build ML pipeline configuration from environment variables and overrides
 * 
 * @param overrides - Partial configuration to override defaults
 * @returns Complete ML pipeline configuration
 */
export function buildMLPipelineConfig(
  overrides?: Partial<MLPipelineConfig>
): MLPipelineConfig {
  const base = DEFAULT_ML_PIPELINE_CONFIG;
  
  return {
    enabled: parseBool(ENV_VARS.ML_PIPELINE_ENABLED, base.enabled),
    modelRegistry: {
      enabled: parseBool(ENV_VARS.ML_REGISTRY_ENABLED, base.modelRegistry.enabled),
      maxModelsPerType: parseInt_(ENV_VARS.ML_REGISTRY_MAX_MODELS, base.modelRegistry.maxModelsPerType),
      autoDeployBestModel: parseBool(ENV_VARS.ML_REGISTRY_AUTO_DEPLOY, base.modelRegistry.autoDeployBestModel),
      modelRetentionDays: base.modelRegistry.modelRetentionDays,
      ...overrides?.modelRegistry
    },
    inferenceEngine: {
      enabled: parseBool(ENV_VARS.ML_INFERENCE_ENABLED, base.inferenceEngine.enabled),
      maxConcurrentInferences: parseInt_(ENV_VARS.ML_INFERENCE_MAX_CONCURRENT, base.inferenceEngine.maxConcurrentInferences),
      defaultTimeoutMs: parseInt_(ENV_VARS.ML_INFERENCE_TIMEOUT, base.inferenceEngine.defaultTimeoutMs),
      enableCaching: parseBool(ENV_VARS.ML_INFERENCE_CACHE, base.inferenceEngine.enableCaching),
      cacheTtlSeconds: parseInt_(ENV_VARS.ML_INFERENCE_CACHE_TTL, base.inferenceEngine.cacheTtlSeconds),
      ...overrides?.inferenceEngine
    },
    orchestration: {
      enabled: parseBool(ENV_VARS.ML_ORCHESTRATION_ENABLED, base.orchestration.enabled),
      defaultParallel: parseBool(ENV_VARS.ML_ORCHESTRATION_PARALLEL, base.orchestration.defaultParallel),
      maxModelsPerRequest: parseInt_(ENV_VARS.ML_ORCHESTRATION_MAX_MODELS, base.orchestration.maxModelsPerRequest),
      ...overrides?.orchestration
    }
  };
}

/**
 * Validate ML pipeline configuration
 * 
 * @param config - Configuration to validate
 * @returns Array of validation error messages (empty if valid)
 */
export function validateMLPipelineConfig(config: MLPipelineConfig): string[] {
  const errors: string[] = [];

  // Model registry validation
  if (config.modelRegistry.maxModelsPerType < 1) {
    errors.push('modelRegistry.maxModelsPerType must be at least 1');
  }
  if (config.modelRegistry.modelRetentionDays < 1) {
    errors.push('modelRegistry.modelRetentionDays must be at least 1');
  }

  // Inference engine validation
  if (config.inferenceEngine.maxConcurrentInferences < 1) {
    errors.push('inferenceEngine.maxConcurrentInferences must be at least 1');
  }
  if (config.inferenceEngine.defaultTimeoutMs < 1000) {
    errors.push('inferenceEngine.defaultTimeoutMs must be at least 1000');
  }
  if (config.inferenceEngine.cacheTtlSeconds < 1) {
    errors.push('inferenceEngine.cacheTtlSeconds must be at least 1');
  }

  // Orchestration validation
  if (config.orchestration.maxModelsPerRequest < 1) {
    errors.push('orchestration.maxModelsPerRequest must be at least 1');
  }

  return errors;
}
