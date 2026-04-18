/**
 * Casper Spending Pattern Analysis Model - Configuration
 *
 * Configuration builder and validation utilities for the spending
 * pattern analysis system.
 *
 * @module @casper/ml/models/spending/config
 */

import {
  SpendingModelConfig,
  DEFAULT_SPENDING_MODEL_CONFIG,
  TimeGranularity,
  AnomalyDetectionMethod,
  SeasonalPatternType,
  InsightType
} from './types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Environment variable names for spending model configuration
 */
const ENV_VARS = {
  SPENDING_TS_ENABLED: 'SPENDING_TS_ENABLED',
  SPENDING_TS_GRANULARITY: 'SPENDING_TS_GRANULARITY',
  SPENDING_TS_MIN_DATA_POINTS: 'SPENDING_TS_MIN_DATA_POINTS',
  SPENDING_TS_SENSITIVITY: 'SPENDING_TS_SENSITIVITY',
  SPENDING_AD_ENABLED: 'SPENDING_AD_ENABLED',
  SPENDING_AD_SENSITIVITY: 'SPENDING_AD_SENSITIVITY',
  SPENDING_AD_ZSCORE_THRESHOLD: 'SPENDING_AD_ZSCORE_THRESHOLD',
  SPENDING_AD_IQR_MULTIPLIER: 'SPENDING_AD_IQR_MULTIPLIER',
  SPENDING_AD_MIN_TRANSACTIONS: 'SPENDING_AD_MIN_TRANSACTIONS',
  SPENDING_PM_ENABLED: 'SPENDING_PM_ENABLED',
  SPENDING_PM_HORIZON_DAYS: 'SPENDING_PM_HORIZON_DAYS',
  SPENDING_PM_MODEL_TYPE: 'SPENDING_PM_MODEL_TYPE',
  SPENDING_PM_MIN_HISTORICAL_DAYS: 'SPENDING_PM_MIN_HISTORICAL_DAYS',
  SPENDING_BR_ENABLED: 'SPENDING_BR_ENABLED',
  SPENDING_BR_RISK_TOLERANCE: 'SPENDING_BR_RISK_TOLERANCE',
  SPENDING_BR_MIN_CONFIDENCE: 'SPENDING_BR_MIN_CONFIDENCE',
  SPENDING_BR_BUFFER_PERCENTAGE: 'SPENDING_BR_BUFFER_PERCENTAGE',
  SPENDING_IG_ENABLED: 'SPENDING_IG_ENABLED',
  SPENDING_IG_MAX_INSIGHTS: 'SPENDING_IG_MAX_INSIGHTS',
  SPENDING_IG_MIN_RELEVANCE: 'SPENDING_IG_MIN_RELEVANCE'
} as const;

/**
 * Get environment variable value safely
 */
function getEnv(name: string): string | undefined {
  try {
    // eslint-disable-next-line no-undef
    if (typeof process !== 'undefined' && process.env) {
      // eslint-disable-next-line no-undef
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
function parseInt(name: string, def: number): number {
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
 * Build spending model configuration from environment variables and overrides
 * 
 * @param overrides - Partial configuration to override defaults
 * @returns Complete spending model configuration
 */
export function buildSpendingModelConfig(
  overrides?: Partial<SpendingModelConfig>
): SpendingModelConfig {
  const base = DEFAULT_SPENDING_MODEL_CONFIG;
  
  return {
    timeSeries: {
      enabled: parseBool(ENV_VARS.SPENDING_TS_ENABLED, base.timeSeries.enabled),
      defaultGranularity: (getEnv(ENV_VARS.SPENDING_TS_GRANULARITY) as TimeGranularity) || base.timeSeries.defaultGranularity,
      minDataPoints: parseInt(ENV_VARS.SPENDING_TS_MIN_DATA_POINTS, base.timeSeries.minDataPoints),
      trendSensitivity: parseFloat_(ENV_VARS.SPENDING_TS_SENSITIVITY, base.timeSeries.trendSensitivity),
      seasonalDetectionMethods: base.timeSeries.seasonalDetectionMethods,
      ...overrides?.timeSeries
    },
    anomalyDetection: {
      enabled: parseBool(ENV_VARS.SPENDING_AD_ENABLED, base.anomalyDetection.enabled),
      methods: base.anomalyDetection.methods,
      sensitivity: parseFloat_(ENV_VARS.SPENDING_AD_SENSITIVITY, base.anomalyDetection.sensitivity),
      zScoreThreshold: parseFloat_(ENV_VARS.SPENDING_AD_ZSCORE_THRESHOLD, base.anomalyDetection.zScoreThreshold),
      iqrMultiplier: parseFloat_(ENV_VARS.SPENDING_AD_IQR_MULTIPLIER, base.anomalyDetection.iqrMultiplier),
      minTransactions: parseInt(ENV_VARS.SPENDING_AD_MIN_TRANSACTIONS, base.anomalyDetection.minTransactions),
      severityThresholds: base.anomalyDetection.severityThresholds,
      ...overrides?.anomalyDetection
    },
    predictiveModeling: {
      enabled: parseBool(ENV_VARS.SPENDING_PM_ENABLED, base.predictiveModeling.enabled),
      defaultHorizonDays: parseInt(ENV_VARS.SPENDING_PM_HORIZON_DAYS, base.predictiveModeling.defaultHorizonDays),
      confidenceLevels: base.predictiveModeling.confidenceLevels,
      modelType: (getEnv(ENV_VARS.SPENDING_PM_MODEL_TYPE) as SpendingModelConfig['predictiveModeling']['modelType']) || base.predictiveModeling.modelType,
      minHistoricalDataDays: parseInt(ENV_VARS.SPENDING_PM_MIN_HISTORICAL_DAYS, base.predictiveModeling.minHistoricalDataDays),
      seasonalPeriods: base.predictiveModeling.seasonalPeriods,
      ...overrides?.predictiveModeling
    },
    budgetRecommendation: {
      enabled: parseBool(ENV_VARS.SPENDING_BR_ENABLED, base.budgetRecommendation.enabled),
      riskTolerance: (getEnv(ENV_VARS.SPENDING_BR_RISK_TOLERANCE) as SpendingModelConfig['budgetRecommendation']['riskTolerance']) || base.budgetRecommendation.riskTolerance,
      minConfidence: parseFloat_(ENV_VARS.SPENDING_BR_MIN_CONFIDENCE, base.budgetRecommendation.minConfidence),
      considerSeasonality: base.budgetRecommendation.considerSeasonality,
      bufferPercentage: parseFloat_(ENV_VARS.SPENDING_BR_BUFFER_PERCENTAGE, base.budgetRecommendation.bufferPercentage),
      ...overrides?.budgetRecommendation
    },
    insightsGeneration: {
      enabled: parseBool(ENV_VARS.SPENDING_IG_ENABLED, base.insightsGeneration.enabled),
      maxInsights: parseInt(ENV_VARS.SPENDING_IG_MAX_INSIGHTS, base.insightsGeneration.maxInsights),
      minRelevanceScore: parseFloat_(ENV_VARS.SPENDING_IG_MIN_RELEVANCE, base.insightsGeneration.minRelevanceScore),
      insightTypes: base.insightsGeneration.insightTypes,
      personalizationFactors: base.insightsGeneration.personalizationFactors,
      ...overrides?.insightsGeneration
    }
  };
}

/**
 * Validate spending model configuration
 * 
 * @param config - Configuration to validate
 * @returns Array of validation error messages (empty if valid)
 */
export function validateSpendingModelConfig(config: SpendingModelConfig): string[] {
  const errors: string[] = [];

  if (config.timeSeries.minDataPoints < 7) {
    errors.push('timeSeries.minDataPoints must be at least 7');
  }
  if (config.timeSeries.trendSensitivity < 0 || config.timeSeries.trendSensitivity > 1) {
    errors.push('timeSeries.trendSensitivity must be between 0 and 1');
  }

  if (config.anomalyDetection.sensitivity < 0 || config.anomalyDetection.sensitivity > 1) {
    errors.push('anomalyDetection.sensitivity must be between 0 and 1');
  }
  if (config.anomalyDetection.zScoreThreshold <= 0) {
    errors.push('anomalyDetection.zScoreThreshold must be positive');
  }
  if (config.anomalyDetection.iqrMultiplier <= 0) {
    errors.push('anomalyDetection.iqrMultiplier must be positive');
  }
  if (config.anomalyDetection.minTransactions < 3) {
    errors.push('anomalyDetection.minTransactions must be at least 3');
  }
  if (config.anomalyDetection.methods.length === 0) {
    errors.push('anomalyDetection.methods must have at least one method');
  }

  const t = config.anomalyDetection.severityThresholds;
  if (t.low >= t.medium) errors.push('severityThresholds.low must be less than medium');
  if (t.medium >= t.high) errors.push('severityThresholds.medium must be less than high');
  if (t.high >= t.critical) errors.push('severityThresholds.high must be less than critical');

  if (config.predictiveModeling.defaultHorizonDays < 1) {
    errors.push('predictiveModeling.defaultHorizonDays must be at least 1');
  }
  if (config.predictiveModeling.minHistoricalDataDays < 30) {
    errors.push('predictiveModeling.minHistoricalDataDays must be at least 30');
  }
  if (config.predictiveModeling.confidenceLevels.length === 0) {
    errors.push('predictiveModeling.confidenceLevels must have at least one level');
  }
  for (const level of config.predictiveModeling.confidenceLevels) {
    if (level <= 0 || level >= 1) {
      errors.push(`predictiveModeling.confidenceLevel ${level} must be between 0 and 1`);
    }
  }

  if (config.budgetRecommendation.minConfidence < 0 || config.budgetRecommendation.minConfidence > 1) {
    errors.push('budgetRecommendation.minConfidence must be between 0 and 1');
  }
  if (config.budgetRecommendation.bufferPercentage < 0) {
    errors.push('budgetRecommendation.bufferPercentage must be non-negative');
  }

  if (config.insightsGeneration.maxInsights < 1) {
    errors.push('insightsGeneration.maxInsights must be at least 1');
  }
  if (config.insightsGeneration.minRelevanceScore < 0 || config.insightsGeneration.minRelevanceScore > 1) {
    errors.push('insightsGeneration.minRelevanceScore must be between 0 and 1');
  }

  return errors;
}

/**
 * Create a conservative configuration preset
 */
export function createConservativePreset(): Partial<SpendingModelConfig> {
  return {
    anomalyDetection: {
      sensitivity: 0.9,
      zScoreThreshold: 3.0,
      iqrMultiplier: 2.0
    } as Partial<SpendingModelConfig['anomalyDetection']> as SpendingModelConfig['anomalyDetection'],
    predictiveModeling: {
      confidenceLevels: [0.95],
      minHistoricalDataDays: 180
    } as Partial<SpendingModelConfig['predictiveModeling']> as SpendingModelConfig['predictiveModeling'],
    budgetRecommendation: {
      riskTolerance: 'conservative',
      minConfidence: 0.85,
      bufferPercentage: 20
    } as Partial<SpendingModelConfig['budgetRecommendation']> as SpendingModelConfig['budgetRecommendation'],
    insightsGeneration: {
      minRelevanceScore: 0.8
    } as Partial<SpendingModelConfig['insightsGeneration']> as SpendingModelConfig['insightsGeneration']
  };
}

/**
 * Create an aggressive configuration preset
 */
export function createAggressivePreset(): Partial<SpendingModelConfig> {
  return {
    anomalyDetection: {
      sensitivity: 0.5,
      zScoreThreshold: 1.5,
      iqrMultiplier: 1.0
    } as Partial<SpendingModelConfig['anomalyDetection']> as SpendingModelConfig['anomalyDetection'],
    predictiveModeling: {
      confidenceLevels: [0.8],
      minHistoricalDataDays: 60
    } as Partial<SpendingModelConfig['predictiveModeling']> as SpendingModelConfig['predictiveModeling'],
    budgetRecommendation: {
      riskTolerance: 'aggressive',
      minConfidence: 0.6,
      bufferPercentage: 5
    } as Partial<SpendingModelConfig['budgetRecommendation']> as SpendingModelConfig['budgetRecommendation'],
    insightsGeneration: {
      minRelevanceScore: 0.4,
      maxInsights: 20
    } as Partial<SpendingModelConfig['insightsGeneration']> as SpendingModelConfig['insightsGeneration']
  };
}

/**
 * Create a balanced configuration preset
 */
export function createBalancedPreset(): Partial<SpendingModelConfig> {
  return {
    anomalyDetection: {
      sensitivity: 0.7,
      zScoreThreshold: 2.0,
      iqrMultiplier: 1.5
    } as Partial<SpendingModelConfig['anomalyDetection']> as SpendingModelConfig['anomalyDetection'],
    predictiveModeling: {
      confidenceLevels: [0.8, 0.95],
      minHistoricalDataDays: 90
    } as Partial<SpendingModelConfig['predictiveModeling']> as SpendingModelConfig['predictiveModeling'],
    budgetRecommendation: {
      riskTolerance: 'moderate',
      minConfidence: 0.7,
      bufferPercentage: 10
    } as Partial<SpendingModelConfig['budgetRecommendation']> as SpendingModelConfig['budgetRecommendation'],
    insightsGeneration: {
      minRelevanceScore: 0.6,
      maxInsights: 10
    } as Partial<SpendingModelConfig['insightsGeneration']> as SpendingModelConfig['insightsGeneration']
  };
}
