/**
 * Casper Health-Aware Time Management Model - Configuration
 * 
 * Configuration builder and validation utilities for the health-aware
 * time management system.
 * 
 * @module @casper/ml/models/health-aware-time/config
 */

import {
  HealthAwareTimeModelConfig,
  DEFAULT_HEALTH_AWARE_TIME_CONFIG,
  Chronotype,
  OptimizationObjective
} from './types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Environment variable names for health-aware time model configuration
 */
const ENV_VARS = {
  HAT_CIRCADIAN_ENABLED: 'HAT_CIRCADIAN_ENABLED',
  HAT_CIRCADIAN_DEFAULT_CHRONOTYPE: 'HAT_CIRCADIAN_DEFAULT_CHRONOTYPE',
  HAT_CIRCADIAN_MIN_DATA_HOURS: 'HAT_CIRCADIAN_MIN_DATA_HOURS',
  HAT_CIRCADIAN_PROFILE_UPDATE_INTERVAL: 'HAT_CIRCADIAN_PROFILE_UPDATE_INTERVAL',
  HAT_ENERGY_ENABLED: 'HAT_ENERGY_ENABLED',
  HAT_ENERGY_PREDICTION_HORIZON: 'HAT_ENERGY_PREDICTION_HORIZON',
  HAT_ENERGY_MIN_CONFIDENCE: 'HAT_ENERGY_MIN_CONFIDENCE',
  HAT_ENERGY_DECAY: 'HAT_ENERGY_DECAY',
  HAT_SCHEDULING_ENABLED: 'HAT_SCHEDULING_ENABLED',
  HAT_SCHEDULING_MAX_ITERATIONS: 'HAT_SCHEDULING_MAX_ITERATIONS',
  HAT_SCHEDULING_DEFAULT_OBJECTIVE: 'HAT_SCHEDULING_DEFAULT_OBJECTIVE',
  HAT_THRESHOLD_SLEEP_QUALITY: 'HAT_THRESHOLD_SLEEP_QUALITY',
  HAT_THRESHOLD_MAX_STRESS: 'HAT_THRESHOLD_MAX_STRESS',
  HAT_THRESHOLD_MIN_ENERGY_COMPLEX: 'HAT_THRESHOLD_MIN_ENERGY_COMPLEX',
  HAT_THRESHOLD_MAX_CONTINUOUS_HOURS: 'HAT_THRESHOLD_MAX_CONTINUOUS_HOURS',
  HAT_THRESHOLD_MIN_REST_HOURS: 'HAT_THRESHOLD_MIN_REST_HOURS'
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
 * Parse environment variable as float
 */
function parseFloat_(name: string, def: number): number {
  const v = getEnv(name);
  if (v === undefined) return def;
  const n = Number.parseFloat(v);
  return Number.isNaN(n) ? def : n;
}

/**
 * Parse chronotype from string
 */
function parseChronotype(name: string, def: Chronotype): Chronotype {
  const v = getEnv(name);
  if (v === undefined) return def;
  const chronotype = Chronotype[v.toUpperCase() as keyof typeof Chronotype];
  return chronotype || def;
}

/**
 * Parse optimization objective from string
 */
function parseOptimizationObjective(name: string, def: OptimizationObjective): OptimizationObjective {
  const v = getEnv(name);
  if (v === undefined) return def;
  const objective = OptimizationObjective[v.toUpperCase() as keyof typeof OptimizationObjective];
  return objective || def;
}

/**
 * Build health-aware time model configuration from environment variables and overrides
 * 
 * @param overrides - Partial configuration to override defaults
 * @returns Complete health-aware time model configuration
 */
// Re-export types and default from types.ts for convenience
export {
  HealthAwareTimeModelConfig,
  DEFAULT_HEALTH_AWARE_TIME_CONFIG,
  Chronotype,
  OptimizationObjective
} from './types';

/**
 * Build health-aware time model configuration from environment variables and overrides
 *
 * @param overrides - Partial configuration to override defaults
 * @returns Complete health-aware time model configuration
 */
export function buildHealthAwareTimeModelConfig(
  overrides?: Partial<HealthAwareTimeModelConfig>
): HealthAwareTimeModelConfig {
  const base = DEFAULT_HEALTH_AWARE_TIME_CONFIG;
  
  return {
    circadian: {
      enabled: parseBool(ENV_VARS.HAT_CIRCADIAN_ENABLED, base.circadian.enabled),
      defaultChronotype: parseChronotype(ENV_VARS.HAT_CIRCADIAN_DEFAULT_CHRONOTYPE, base.circadian.defaultChronotype),
      minDataHours: parseInt_(ENV_VARS.HAT_CIRCADIAN_MIN_DATA_HOURS, base.circadian.minDataHours),
      profileUpdateIntervalMs: parseInt_(ENV_VARS.HAT_CIRCADIAN_PROFILE_UPDATE_INTERVAL, base.circadian.profileUpdateIntervalMs),
      ...overrides?.circadian
    },
    energyPrediction: {
      enabled: parseBool(ENV_VARS.HAT_ENERGY_ENABLED, base.energyPrediction.enabled),
      predictionHorizonHours: parseInt_(ENV_VARS.HAT_ENERGY_PREDICTION_HORIZON, base.energyPrediction.predictionHorizonHours),
      minConfidenceThreshold: parseFloat_(ENV_VARS.HAT_ENERGY_MIN_CONFIDENCE, base.energyPrediction.minConfidenceThreshold),
      historicalDataDecay: parseFloat_(ENV_VARS.HAT_ENERGY_DECAY, base.energyPrediction.historicalDataDecay),
      ...overrides?.energyPrediction
    },
    scheduleOptimization: {
      enabled: parseBool(ENV_VARS.HAT_SCHEDULING_ENABLED, base.scheduleOptimization.enabled),
      maxIterations: parseInt_(ENV_VARS.HAT_SCHEDULING_MAX_ITERATIONS, base.scheduleOptimization.maxIterations),
      convergenceThreshold: base.scheduleOptimization.convergenceThreshold,
      defaultObjective: parseOptimizationObjective(ENV_VARS.HAT_SCHEDULING_DEFAULT_OBJECTIVE, base.scheduleOptimization.defaultObjective),
      ...overrides?.scheduleOptimization
    },
    healthThresholds: {
      minSleepQuality: parseInt_(ENV_VARS.HAT_THRESHOLD_SLEEP_QUALITY, base.healthThresholds.minSleepQuality),
      maxStressLevel: parseInt_(ENV_VARS.HAT_THRESHOLD_MAX_STRESS, base.healthThresholds.maxStressLevel),
      minEnergyForComplexTasks: parseInt_(ENV_VARS.HAT_THRESHOLD_MIN_ENERGY_COMPLEX, base.healthThresholds.minEnergyForComplexTasks),
      maxContinuousWorkHours: parseFloat_(ENV_VARS.HAT_THRESHOLD_MAX_CONTINUOUS_HOURS, base.healthThresholds.maxContinuousWorkHours),
      minRestHours: parseFloat_(ENV_VARS.HAT_THRESHOLD_MIN_REST_HOURS, base.healthThresholds.minRestHours),
      ...overrides?.healthThresholds
    }
  };
}

/**
 * Validate health-aware time model configuration
 * 
 * @param config - Configuration to validate
 * @returns Array of validation error messages (empty if valid)
 */
export function validateHealthAwareTimeModelConfig(config: HealthAwareTimeModelConfig): string[] {
  const errors: string[] = [];

  // Circadian validation
  if (config.circadian.minDataHours < 24) {
    errors.push('circadian.minDataHours must be at least 24 (1 day)');
  }
  if (config.circadian.profileUpdateIntervalMs < 60 * 60 * 1000) {
    errors.push('circadian.profileUpdateIntervalMs must be at least 1 hour');
  }

  // Energy prediction validation
  if (config.energyPrediction.predictionHorizonHours < 1 || config.energyPrediction.predictionHorizonHours > 168) {
    errors.push('energyPrediction.predictionHorizonHours must be between 1 and 168');
  }
  if (config.energyPrediction.minConfidenceThreshold < 0 || config.energyPrediction.minConfidenceThreshold > 1) {
    errors.push('energyPrediction.minConfidenceThreshold must be between 0 and 1');
  }
  if (config.energyPrediction.historicalDataDecay < 0 || config.energyPrediction.historicalDataDecay > 1) {
    errors.push('energyPrediction.historicalDataDecay must be between 0 and 1');
  }

  // Schedule optimization validation
  if (config.scheduleOptimization.maxIterations < 10) {
    errors.push('scheduleOptimization.maxIterations must be at least 10');
  }
  if (config.scheduleOptimization.convergenceThreshold <= 0) {
    errors.push('scheduleOptimization.convergenceThreshold must be positive');
  }

  // Health thresholds validation
  if (config.healthThresholds.minSleepQuality < 0 || config.healthThresholds.minSleepQuality > 100) {
    errors.push('healthThresholds.minSleepQuality must be between 0 and 100');
  }
  if (config.healthThresholds.maxStressLevel < 0 || config.healthThresholds.maxStressLevel > 100) {
    errors.push('healthThresholds.maxStressLevel must be between 0 and 100');
  }
  if (config.healthThresholds.minEnergyForComplexTasks < 0 || config.healthThresholds.minEnergyForComplexTasks > 100) {
    errors.push('healthThresholds.minEnergyForComplexTasks must be between 0 and 100');
  }
  if (config.healthThresholds.maxContinuousWorkHours < 1 || config.healthThresholds.maxContinuousWorkHours > 12) {
    errors.push('healthThresholds.maxContinuousWorkHours must be between 1 and 12');
  }
  if (config.healthThresholds.minRestHours < 4 || config.healthThresholds.minRestHours > 12) {
    errors.push('healthThresholds.minRestHours must be between 4 and 12');
  }

  return errors;
}

/**
 * Create a productivity-focused preset configuration
 * 
 * @param overrides - Additional overrides
 * @returns Productivity-focused configuration preset
 */
export function createProductivityPreset(
  overrides?: Partial<HealthAwareTimeModelConfig>
): HealthAwareTimeModelConfig {
  const base = DEFAULT_HEALTH_AWARE_TIME_CONFIG;
  return buildHealthAwareTimeModelConfig({
    circadian: {
      ...base.circadian,
      ...(overrides?.circadian ?? {})
    },
    energyPrediction: {
      ...base.energyPrediction,
      predictionHorizonHours: 48,
      minConfidenceThreshold: 0.7,
      ...(overrides?.energyPrediction ?? {})
    },
    scheduleOptimization: {
      ...base.scheduleOptimization,
      defaultObjective: 'maximize_productivity' as any,
      maxIterations: 2000,
      ...(overrides?.scheduleOptimization ?? {})
    },
    healthThresholds: {
      ...base.healthThresholds,
      minSleepQuality: 50,
      maxStressLevel: 80,
      minEnergyForComplexTasks: 50,
      maxContinuousWorkHours: 6,
      minRestHours: 6,
      ...(overrides?.healthThresholds ?? {})
    }
  });
}

/**
 * Create a health-focused preset configuration
 * 
 * @param overrides - Additional overrides
 * @returns Health-focused configuration preset
 */
export function createHealthPreset(
  overrides?: Partial<HealthAwareTimeModelConfig>
): HealthAwareTimeModelConfig {
  const base = DEFAULT_HEALTH_AWARE_TIME_CONFIG;
  return buildHealthAwareTimeModelConfig({
    circadian: {
      ...base.circadian,
      minDataHours: 336, // 2 weeks
      ...(overrides?.circadian ?? {})
    },
    energyPrediction: {
      ...base.energyPrediction,
      predictionHorizonHours: 24,
      minConfidenceThreshold: 0.8,
      ...(overrides?.energyPrediction ?? {})
    },
    scheduleOptimization: {
      ...base.scheduleOptimization,
      defaultObjective: 'minimize_health_impact' as any,
      maxIterations: 1500,
      ...(overrides?.scheduleOptimization ?? {})
    },
    healthThresholds: {
      ...base.healthThresholds,
      minSleepQuality: 75,
      maxStressLevel: 50,
      minEnergyForComplexTasks: 70,
      maxContinuousWorkHours: 3,
      minRestHours: 9,
      ...(overrides?.healthThresholds ?? {})
    }
  });
}

/**
 * Create a balanced preset configuration
 * 
 * @param overrides - Additional overrides
 * @returns Balanced configuration preset
 */
export function createBalancedPreset(
  overrides?: Partial<HealthAwareTimeModelConfig>
): HealthAwareTimeModelConfig {
  const base = DEFAULT_HEALTH_AWARE_TIME_CONFIG;
  return buildHealthAwareTimeModelConfig({
    circadian: {
      ...base.circadian,
      ...(overrides?.circadian ?? {})
    },
    energyPrediction: {
      ...base.energyPrediction,
      ...(overrides?.energyPrediction ?? {})
    },
    scheduleOptimization: {
      ...base.scheduleOptimization,
      ...(overrides?.scheduleOptimization ?? {})
    },
    healthThresholds: {
      ...base.healthThresholds,
      ...(overrides?.healthThresholds ?? {})
    }
  });
}
