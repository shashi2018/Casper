/**
 * Casper Predictive Analytics Engine - Configuration
 * 
 * Configuration builder and validation utilities for the predictive
 * analytics engine.
 * 
 * @module @casper/ml/models/predictive/config
 */

import {
  PredictiveModelConfig,
  DEFAULT_PREDICTIVE_CONFIG,
  PredictionModelType
} from './types';

import { DataDomain } from '../../../pipeline/types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Environment variable names for predictive model configuration
 */
const ENV_VARS = {
  PRED_LOP_ENABLED: 'PRED_LOP_ENABLED',
  PRED_LOP_MODEL_TYPE: 'PRED_LOP_MODEL_TYPE',
  PRED_LOP_MIN_DATA_POINTS: 'PRED_LOP_MIN_DATA_POINTS',
  PRED_LOP_MAX_HORIZON: 'PRED_LOP_MAX_HORIZON',
  PRED_LOP_MONTE_CARLO: 'PRED_LOP_MONTE_CARLO',
  PRED_LOP_MC_SIMULATIONS: 'PRED_LOP_MC_SIMULATIONS',
  PRED_TA_ENABLED: 'PRED_TA_ENABLED',
  PRED_TA_MIN_DATA_POINTS: 'PRED_TA_MIN_DATA_POINTS',
  PRED_TA_SENSITIVITY: 'PRED_TA_SENSITIVITY',
  PRED_TA_ANOMALY_THRESHOLD: 'PRED_TA_ANOMALY_THRESHOLD',
  PRED_RA_ENABLED: 'PRED_RA_ENABLED',
  PRED_RA_METHOD: 'PRED_RA_METHOD',
  PRED_RA_MIN_FACTORS: 'PRED_RA_MIN_FACTORS',
  PRED_RA_PREDICTIVE: 'PRED_RA_PREDICTIVE'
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
 * Parse prediction model type from string
 */
function parseModelType(name: string, def: PredictionModelType): PredictionModelType {
  const v = getEnv(name);
  if (v === undefined) return def;
  const type = PredictionModelType[v.toUpperCase() as keyof typeof PredictionModelType];
  return type || def;
}

/**
 * Build predictive model configuration from environment variables and overrides
 * 
 * @param overrides - Partial configuration to override defaults
 * @returns Complete predictive model configuration
 */
export function buildPredictiveModelConfig(
  overrides?: Partial<PredictiveModelConfig>
): PredictiveModelConfig {
  const base = DEFAULT_PREDICTIVE_CONFIG;
  
  return {
    lifeOutcomePrediction: {
      enabled: parseBool(ENV_VARS.PRED_LOP_ENABLED, base.lifeOutcomePrediction.enabled),
      defaultModelType: parseModelType(ENV_VARS.PRED_LOP_MODEL_TYPE, base.lifeOutcomePrediction.defaultModelType),
      minDataPoints: parseInt_(ENV_VARS.PRED_LOP_MIN_DATA_POINTS, base.lifeOutcomePrediction.minDataPoints),
      maxHorizonDays: parseInt_(ENV_VARS.PRED_LOP_MAX_HORIZON, base.lifeOutcomePrediction.maxHorizonDays),
      enableMonteCarlo: parseBool(ENV_VARS.PRED_LOP_MONTE_CARLO, base.lifeOutcomePrediction.enableMonteCarlo),
      monteCarloSimulations: parseInt_(ENV_VARS.PRED_LOP_MC_SIMULATIONS, base.lifeOutcomePrediction.monteCarloSimulations),
      ...overrides?.lifeOutcomePrediction
    },
    trendAnalysis: {
      enabled: parseBool(ENV_VARS.PRED_TA_ENABLED, base.trendAnalysis.enabled),
      minDataPoints: parseInt_(ENV_VARS.PRED_TA_MIN_DATA_POINTS, base.trendAnalysis.minDataPoints),
      sensitivity: parseFloat_(ENV_VARS.PRED_TA_SENSITIVITY, base.trendAnalysis.sensitivity),
      enableSeasonalityDetection: base.trendAnalysis.enableSeasonalityDetection,
      enableAnomalyDetection: base.trendAnalysis.enableAnomalyDetection,
      anomalyThreshold: parseFloat_(ENV_VARS.PRED_TA_ANOMALY_THRESHOLD, base.trendAnalysis.anomalyThreshold),
      ...overrides?.trendAnalysis
    },
    riskAssessment: {
      enabled: parseBool(ENV_VARS.PRED_RA_ENABLED, base.riskAssessment.enabled),
      calculationMethod: base.riskAssessment.calculationMethod,
      minRiskFactors: parseInt_(ENV_VARS.PRED_RA_MIN_FACTORS, base.riskAssessment.minRiskFactors),
      riskThresholds: base.riskAssessment.riskThresholds,
      enablePredictiveRisk: parseBool(ENV_VARS.PRED_RA_PREDICTIVE, base.riskAssessment.enablePredictiveRisk),
      ...overrides?.riskAssessment
    },
    domainWeights: overrides?.domainWeights || base.domainWeights
  };
}

/**
 * Validate predictive model configuration
 * 
 * @param config - Configuration to validate
 * @returns Array of validation error messages (empty if valid)
 */
export function validatePredictiveModelConfig(config: PredictiveModelConfig): string[] {
  const errors: string[] = [];

  // Life outcome prediction validation
  if (config.lifeOutcomePrediction.minDataPoints < 10) {
    errors.push('lifeOutcomePrediction.minDataPoints must be at least 10');
  }
  if (config.lifeOutcomePrediction.maxHorizonDays < 1 || config.lifeOutcomePrediction.maxHorizonDays > 365) {
    errors.push('lifeOutcomePrediction.maxHorizonDays must be between 1 and 365');
  }
  if (config.lifeOutcomePrediction.monteCarloSimulations < 100) {
    errors.push('lifeOutcomePrediction.monteCarloSimulations must be at least 100');
  }

  // Trend analysis validation
  if (config.trendAnalysis.minDataPoints < 7) {
    errors.push('trendAnalysis.minDataPoints must be at least 7');
  }
  if (config.trendAnalysis.sensitivity < 0 || config.trendAnalysis.sensitivity > 1) {
    errors.push('trendAnalysis.sensitivity must be between 0 and 1');
  }
  if (config.trendAnalysis.anomalyThreshold < 1 || config.trendAnalysis.anomalyThreshold > 5) {
    errors.push('trendAnalysis.anomalyThreshold must be between 1 and 5');
  }

  // Risk assessment validation
  if (config.riskAssessment.minRiskFactors < 1) {
    errors.push('riskAssessment.minRiskFactors must be at least 1');
  }
  const thresholds = config.riskAssessment.riskThresholds;
  if (thresholds.minimal >= thresholds.low || thresholds.low >= thresholds.moderate || thresholds.moderate >= thresholds.high) {
    errors.push('riskThresholds must be in ascending order: minimal < low < moderate < high');
  }

  // Domain weights validation
  const totalWeight = Object.values(config.domainWeights).reduce((sum, w) => sum + w, 0);
  if (Math.abs(totalWeight - 1.0) > 0.01) {
    errors.push('domainWeights must sum to 1.0');
  }

  return errors;
}

/**
 * Create a short-term focused preset configuration
 * 
 * @param overrides - Additional overrides
 * @returns Short-term focused configuration preset
 */
export function createShortTermPreset(
  overrides?: Partial<PredictiveModelConfig>
): PredictiveModelConfig {
  const base = DEFAULT_PREDICTIVE_CONFIG;
  return buildPredictiveModelConfig({
    lifeOutcomePrediction: {
      ...base.lifeOutcomePrediction,
      maxHorizonDays: 30,
      monteCarloSimulations: 500,
      ...(overrides?.lifeOutcomePrediction ?? {})
    },
    trendAnalysis: {
      ...base.trendAnalysis,
      sensitivity: 0.8,
      ...(overrides?.trendAnalysis ?? {})
    },
    riskAssessment: {
      ...base.riskAssessment,
      enablePredictiveRisk: true,
      ...(overrides?.riskAssessment ?? {})
    },
    domainWeights: overrides?.domainWeights || base.domainWeights
  });
}

/**
 * Create a long-term focused preset configuration
 * 
 * @param overrides - Additional overrides
 * @returns Long-term focused configuration preset
 */
export function createLongTermPreset(
  overrides?: Partial<PredictiveModelConfig>
): PredictiveModelConfig {
  const base = DEFAULT_PREDICTIVE_CONFIG;
  return buildPredictiveModelConfig({
    lifeOutcomePrediction: {
      ...base.lifeOutcomePrediction,
      maxHorizonDays: 180,
      monteCarloSimulations: 5000,
      ...(overrides?.lifeOutcomePrediction ?? {})
    },
    trendAnalysis: {
      ...base.trendAnalysis,
      sensitivity: 0.5,
      ...(overrides?.trendAnalysis ?? {})
    },
    riskAssessment: {
      ...base.riskAssessment,
      enablePredictiveRisk: true,
      ...(overrides?.riskAssessment ?? {})
    },
    domainWeights: overrides?.domainWeights || base.domainWeights
  });
}

/**
 * Create a balanced preset configuration
 * 
 * @param overrides - Additional overrides
 * @returns Balanced configuration preset
 */
export function createBalancedPreset(
  overrides?: Partial<PredictiveModelConfig>
): PredictiveModelConfig {
  const base = DEFAULT_PREDICTIVE_CONFIG;
  return buildPredictiveModelConfig({
    lifeOutcomePrediction: {
      ...base.lifeOutcomePrediction,
      ...(overrides?.lifeOutcomePrediction ?? {})
    },
    trendAnalysis: {
      ...base.trendAnalysis,
      ...(overrides?.trendAnalysis ?? {})
    },
    riskAssessment: {
      ...base.riskAssessment,
      ...(overrides?.riskAssessment ?? {})
    },
    domainWeights: overrides?.domainWeights || base.domainWeights
  });
}
