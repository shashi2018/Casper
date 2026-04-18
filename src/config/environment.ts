/**
 * Environment-specific Configurations
 * 
 * Environment-specific configuration presets for Phase 5.
 * 
 * @module @casper/config/environment
 */

import { Phase5Config } from './phase-5-config';

/**
 * Development environment preset
 */
export const developmentConfig: Phase5Config = {
  pipeline: {
    enabled: true,
    maxConcurrentPipelines: 5,
    defaultTimeoutMs: 30000,
    enableCaching: true,
    cacheTtlSeconds: 60
  },
  mlModels: {
    enabled: true,
    maxModelsPerRequest: 3,
    parallelExecution: true,
    modelRegistryEnabled: true
  },
  realtime: {
    enabled: true,
    maxLatencyMs: 200,
    eventBufferSize: 1000,
    enableStreaming: true
  },
  mobile: {
    enabled: true,
    compressionEnabled: true,
    offlineSyncEnabled: true,
    maxResponseTimeMs: 200
  },
  monitoring: {
    enabled: true,
    metricsEnabled: true,
    healthCheckIntervalMs: 60000,
    alertingEnabled: false
  },
  environment: 'development'
};

/**
 * Staging environment preset
 */
export const stagingConfig: Phase5Config = {
  pipeline: {
    enabled: true,
    maxConcurrentPipelines: 10,
    defaultTimeoutMs: 30000,
    enableCaching: true,
    cacheTtlSeconds: 300
  },
  mlModels: {
    enabled: true,
    maxModelsPerRequest: 5,
    parallelExecution: true,
    modelRegistryEnabled: true
  },
  realtime: {
    enabled: true,
    maxLatencyMs: 150,
    eventBufferSize: 5000,
    enableStreaming: true
  },
  mobile: {
    enabled: true,
    compressionEnabled: true,
    offlineSyncEnabled: true,
    maxResponseTimeMs: 150
  },
  monitoring: {
    enabled: true,
    metricsEnabled: true,
    healthCheckIntervalMs: 30000,
    alertingEnabled: true
  },
  environment: 'staging'
};

/**
 * Production environment preset
 */
export const productionConfig: Phase5Config = {
  pipeline: {
    enabled: true,
    maxConcurrentPipelines: 20,
    defaultTimeoutMs: 30000,
    enableCaching: true,
    cacheTtlSeconds: 600
  },
  mlModels: {
    enabled: true,
    maxModelsPerRequest: 5,
    parallelExecution: true,
    modelRegistryEnabled: true
  },
  realtime: {
    enabled: true,
    maxLatencyMs: 100,
    eventBufferSize: 10000,
    enableStreaming: true
  },
  mobile: {
    enabled: true,
    compressionEnabled: true,
    offlineSyncEnabled: true,
    maxResponseTimeMs: 100
  },
  monitoring: {
    enabled: true,
    metricsEnabled: true,
    healthCheckIntervalMs: 15000,
    alertingEnabled: true
  },
  environment: 'production'
};

/**
 * Get configuration for environment
 */
export function getConfigForEnvironment(env: 'development' | 'staging' | 'production'): Phase5Config {
  switch (env) {
    case 'development':
      return developmentConfig;
    case 'staging':
      return stagingConfig;
    case 'production':
      return productionConfig;
    default:
      return developmentConfig;
  }
}
