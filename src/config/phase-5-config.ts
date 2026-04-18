/**
 * Phase 5 Unified Configuration
 * 
 * Centralized configuration management for all Phase 5 components.
 * 
 * @module @casper/config/phase-5-config
 */

/**
 * Phase 5 configuration interface
 */
export interface Phase5Config {
  /** Pipeline configuration */
  pipeline: {
    enabled: boolean;
    maxConcurrentPipelines: number;
    defaultTimeoutMs: number;
    enableCaching: boolean;
    cacheTtlSeconds: number;
  };
  /** ML Models configuration */
  mlModels: {
    enabled: boolean;
    maxModelsPerRequest: number;
    parallelExecution: boolean;
    modelRegistryEnabled: boolean;
  };
  /** Real-time processing configuration */
  realtime: {
    enabled: boolean;
    maxLatencyMs: number;
    eventBufferSize: number;
    enableStreaming: boolean;
  };
  /** Mobile API configuration */
  mobile: {
    enabled: boolean;
    compressionEnabled: boolean;
    offlineSyncEnabled: boolean;
    maxResponseTimeMs: number;
  };
  /** Performance monitoring configuration */
  monitoring: {
    enabled: boolean;
    metricsEnabled: boolean;
    healthCheckIntervalMs: number;
    alertingEnabled: boolean;
  };
  /** Environment */
  environment: 'development' | 'staging' | 'production';
}

/**
 * Default Phase 5 configuration
 */
export const DEFAULT_PHASE5_CONFIG: Phase5Config = {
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
    healthCheckIntervalMs: 30000,
    alertingEnabled: true
  },
  environment: 'development'
};

/**
 * Build Phase 5 configuration
 */
export function buildPhase5Config(overrides?: Partial<Phase5Config>): Phase5Config {
  return { ...DEFAULT_PHASE5_CONFIG, ...overrides };
}
