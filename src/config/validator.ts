/**
 * Configuration Validator
 * 
 * Validates Phase 5 configuration for correctness and completeness.
 * 
 * @module @casper/config/validator
 */

import { Phase5Config } from './phase-5-config';

/**
 * Validation result
 */
export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Validate Phase 5 configuration
 */
export function validatePhase5Config(config: Phase5Config): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Validate pipeline config
  if (config.pipeline.maxConcurrentPipelines <= 0) {
    errors.push('pipeline.maxConcurrentPipelines must be greater than 0');
  }
  if (config.pipeline.defaultTimeoutMs <= 0) {
    errors.push('pipeline.defaultTimeoutMs must be greater than 0');
  }
  if (config.pipeline.cacheTtlSeconds <= 0) {
    warnings.push('pipeline.cacheTtlSeconds is 0 or negative, caching may be ineffective');
  }

  // Validate ML models config
  if (config.mlModels.maxModelsPerRequest <= 0) {
    errors.push('mlModels.maxModelsPerRequest must be greater than 0');
  }
  if (config.mlModels.maxModelsPerRequest > 10) {
    warnings.push('mlModels.maxModelsPerRequest is high, may impact performance');
  }

  // Validate realtime config
  if (config.realtime.maxLatencyMs <= 0) {
    errors.push('realtime.maxLatencyMs must be greater than 0');
  }
  if (config.realtime.maxLatencyMs > 500) {
    warnings.push('realtime.maxLatencyMs is high for real-time processing');
  }

  // Validate mobile config
  if (config.mobile.maxResponseTimeMs <= 0) {
    errors.push('mobile.maxResponseTimeMs must be greater than 0');
  }
  if (config.mobile.maxResponseTimeMs > 200) {
    warnings.push('mobile.maxResponseTimeMs is high for mobile API');
  }

  // Validate monitoring config
  if (config.monitoring.healthCheckIntervalMs <= 0) {
    errors.push('monitoring.healthCheckIntervalMs must be greater than 0');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}
