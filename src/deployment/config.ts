/**
 * Casper Deployment Orchestration System - Configuration
 * 
 * Configuration builder and validation utilities for the deployment orchestration system.
 * 
 * @module @casper/deployment/config
 */

import {
  DeploymentConfig,
  AutoScalingConfig,
  RollbackConfig,
  DeploymentStrategy,
  DEFAULT_DEPLOYMENT_CONFIG,
  DEFAULT_AUTO_SCALING_CONFIG,
  DEFAULT_ROLLBACK_CONFIG
} from './types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Environment variable names for deployment configuration
 */
const ENV_VARS = {
  DEPLOYMENT_NAME: 'DEPLOYMENT_NAME',
  DEPLOYMENT_VERSION: 'DEPLOYMENT_VERSION',
  DEPLOYMENT_STRATEGY: 'DEPLOYMENT_STRATEGY',
  DEPLOYMENT_ENVIRONMENT: 'DEPLOYMENT_ENVIRONMENT',
  DEPLOYMENT_REGION: 'DEPLOYMENT_REGION',
  DEPLOYMENT_IMAGE: 'DEPLOYMENT_IMAGE',
  DEPLOYMENT_REPLICAS: 'DEPLOYMENT_REPLICAS',
  DEPLOYMENT_MIN_REPLICAS: 'DEPLOYMENT_MIN_REPLICAS',
  DEPLOYMENT_MAX_REPLICAS: 'DEPLOYMENT_MAX_REPLICAS',
  AUTOSCALING_ENABLED: 'AUTOSCALING_ENABLED',
  AUTOSCALING_MIN: 'AUTOSCALING_MIN',
  AUTOSCALING_MAX: 'AUTOSCALING_MAX',
  ROLLBACK_ENABLED: 'ROLLBACK_ENABLED'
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
 * Parse deployment strategy from string
 */
function parseStrategy(name: string, def: DeploymentStrategy): DeploymentStrategy {
  const v = getEnv(name);
  if (v === undefined) return def;
  const lower = v.toLowerCase();
  switch (lower) {
    case 'blue-green': return DeploymentStrategy.BLUE_GREEN;
    case 'canary': return DeploymentStrategy.CANARY;
    case 'recreate': return DeploymentStrategy.RECREATE;
    default: return DeploymentStrategy.ROLLING;
  }
}

/**
 * Build deployment configuration from environment variables and overrides
 */
export function buildDeploymentConfig(
  overrides?: Partial<DeploymentConfig>
): DeploymentConfig {
  const base = DEFAULT_DEPLOYMENT_CONFIG;
  
  return {
    name: getEnv(ENV_VARS.DEPLOYMENT_NAME) || base.name,
    version: getEnv(ENV_VARS.DEPLOYMENT_VERSION) || base.version,
    strategy: parseStrategy(ENV_VARS.DEPLOYMENT_STRATEGY, base.strategy),
    environment: getEnv(ENV_VARS.DEPLOYMENT_ENVIRONMENT) || base.environment,
    region: getEnv(ENV_VARS.DEPLOYMENT_REGION) || base.region,
    image: getEnv(ENV_VARS.DEPLOYMENT_IMAGE) || base.image,
    replicas: parseInt_(ENV_VARS.DEPLOYMENT_REPLICAS, base.replicas),
    minReplicas: parseInt_(ENV_VARS.DEPLOYMENT_MIN_REPLICAS, base.minReplicas),
    maxReplicas: parseInt_(ENV_VARS.DEPLOYMENT_MAX_REPLICAS, base.maxReplicas),
    resources: base.resources,
    healthCheck: base.healthCheck,
    rollback: base.rollback,
    env: base.env,
    labels: base.labels,
    ...overrides
  };
}

/**
 * Build auto-scaling configuration
 */
export function buildAutoScalingConfig(
  overrides?: Partial<AutoScalingConfig>
): AutoScalingConfig {
  const base = DEFAULT_AUTO_SCALING_CONFIG;
  
  return {
    enabled: parseBool(ENV_VARS.AUTOSCALING_ENABLED, base.enabled),
    minReplicas: parseInt_(ENV_VARS.AUTOSCALING_MIN, base.minReplicas),
    maxReplicas: parseInt_(ENV_VARS.AUTOSCALING_MAX, base.maxReplicas),
    targetCpuUtilization: base.targetCpuUtilization,
    targetMemoryUtilization: base.targetMemoryUtilization,
    scaleUpCooldownSeconds: base.scaleUpCooldownSeconds,
    scaleDownCooldownSeconds: base.scaleDownCooldownSeconds,
    metricsIntervalSeconds: base.metricsIntervalSeconds,
    ...overrides
  };
}

/**
 * Build rollback configuration
 */
export function buildRollbackConfig(
  overrides?: Partial<RollbackConfig>
): RollbackConfig {
  const base = DEFAULT_ROLLBACK_CONFIG;
  
  return {
    enabled: parseBool(ENV_VARS.ROLLBACK_ENABLED, base.enabled),
    errorRateThreshold: base.errorRateThreshold,
    latencyThresholdMs: base.latencyThresholdMs,
    healthCheckFailureThreshold: base.healthCheckFailureThreshold,
    timeoutSeconds: base.timeoutSeconds,
    ...overrides
  };
}

/**
 * Validate deployment configuration
 */
export function validateDeploymentConfig(config: DeploymentConfig): string[] {
  const errors: string[] = [];

  if (!config.name) {
    errors.push('name is required');
  }
  if (!config.version) {
    errors.push('version is required');
  }
  if (config.replicas < config.minReplicas) {
    errors.push('replicas must be >= minReplicas');
  }
  if (config.maxReplicas < config.minReplicas) {
    errors.push('maxReplicas must be >= minReplicas');
  }
  if (config.healthCheck.intervalSeconds < 5) {
    errors.push('healthCheck.intervalSeconds must be >= 5');
  }
  if (config.rollback.errorRateThreshold < 0 || config.rollback.errorRateThreshold > 100) {
    errors.push('rollback.errorRateThreshold must be between 0 and 100');
  }

  return errors;
}

/**
 * Environment presets
 */
export const DeploymentEnvironmentPresets = {
  development: (): DeploymentConfig => ({
    ...DEFAULT_DEPLOYMENT_CONFIG,
    environment: 'development',
    replicas: 1,
    minReplicas: 1,
    maxReplicas: 3,
    strategy: DeploymentStrategy.RECREATE
  }),

  staging: (): DeploymentConfig => ({
    ...DEFAULT_DEPLOYMENT_CONFIG,
    environment: 'staging',
    replicas: 2,
    minReplicas: 1,
    maxReplicas: 5,
    strategy: DeploymentStrategy.ROLLING
  }),

  production: (): DeploymentConfig => ({
    ...DEFAULT_DEPLOYMENT_CONFIG,
    environment: 'production',
    replicas: 3,
    minReplicas: 2,
    maxReplicas: 20,
    strategy: DeploymentStrategy.BLUE_GREEN
  })
};
