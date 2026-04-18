/**
 * Casper Investment Strategy Recommendations System - Configuration
 *
 * Configuration builder and validation utilities for the investment
 * strategy system.
 *
 * @module @casper/ml/models/investment/config
 */

import {
  InvestmentModelConfig,
  DEFAULT_INVESTMENT_MODEL_CONFIG,
  TechnicalIndicatorType
} from './types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Environment variable names for investment model configuration
 */
const ENV_VARS = {
  INVESTMENT_PA_ENABLED: 'INVESTMENT_PA_ENABLED',
  INVESTMENT_PA_BENCHMARK: 'INVESTMENT_PA_BENCHMARK',
  INVESTMENT_PA_RISK_FREE_RATE: 'INVESTMENT_PA_RISK_FREE_RATE',
  INVESTMENT_PA_MIN_DATA_POINTS: 'INVESTMENT_PA_MIN_DATA_POINTS',
  INVESTMENT_RA_ENABLED: 'INVESTMENT_RA_ENABLED',
  INVESTMENT_RA_VAR_CONFIDENCE: 'INVESTMENT_RA_VAR_CONFIDENCE',
  INVESTMENT_RA_VAR_HORIZON: 'INVESTMENT_RA_VAR_HORIZON',
  INVESTMENT_RA_MC_SIMULATIONS: 'INVESTMENT_RA_MC_SIMULATIONS',
  INVESTMENT_RA_MC_HORIZON: 'INVESTMENT_RA_MC_HORIZON',
  INVESTMENT_RB_ENABLED: 'INVESTMENT_RB_ENABLED',
  INVESTMENT_RB_DRIFT_THRESHOLD: 'INVESTMENT_RB_DRIFT_THRESHOLD',
  INVESTMENT_RB_MIN_TRADE_SIZE: 'INVESTMENT_RB_MIN_TRADE_SIZE',
  INVESTMENT_RB_TAX_AWARE: 'INVESTMENT_RB_TAX_AWARE',
  INVESTMENT_MT_ENABLED: 'INVESTMENT_MT_ENABLED',
  INVESTMENT_MT_LOOKBACK: 'INVESTMENT_MT_LOOKBACK',
  INVESTMENT_MT_SENTIMENT: 'INVESTMENT_MT_SENTIMENT',
  INVESTMENT_SG_ENABLED: 'INVESTMENT_SG_ENABLED',
  INVESTMENT_SG_MAX_RECOMMENDATIONS: 'INVESTMENT_SG_MAX_RECOMMENDATIONS',
  INVESTMENT_SG_MIN_CONFIDENCE: 'INVESTMENT_SG_MIN_CONFIDENCE',
  INVESTMENT_SG_ESG: 'INVESTMENT_SG_ESG'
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
 * Parse comma-separated environment variable as array
 */
function parseArray(name: string, def: string[]): string[] {
  const v = getEnv(name);
  if (v === undefined) return def;
  return v.split(',').map(s => s.trim()).filter(s => s.length > 0);
}

/**
 * Build investment model configuration from environment variables and overrides
 * 
 * @param overrides - Partial configuration to override defaults
 * @returns Complete investment model configuration
 */
export function buildInvestmentModelConfig(
  overrides?: Partial<InvestmentModelConfig>
): InvestmentModelConfig {
  const base = DEFAULT_INVESTMENT_MODEL_CONFIG;
  
  return {
    portfolioAnalysis: {
      enabled: parseBool(ENV_VARS.INVESTMENT_PA_ENABLED, base.portfolioAnalysis.enabled),
      defaultBenchmark: getEnv(ENV_VARS.INVESTMENT_PA_BENCHMARK) || base.portfolioAnalysis.defaultBenchmark,
      riskFreeRate: parseFloat_(ENV_VARS.INVESTMENT_PA_RISK_FREE_RATE, base.portfolioAnalysis.riskFreeRate),
      minDataPoints: parseInt_(ENV_VARS.INVESTMENT_PA_MIN_DATA_POINTS, base.portfolioAnalysis.minDataPoints),
      returnMethod: base.portfolioAnalysis.returnMethod,
      ...overrides?.portfolioAnalysis
    },
    riskAssessment: {
      enabled: parseBool(ENV_VARS.INVESTMENT_RA_ENABLED, base.riskAssessment.enabled),
      varConfidenceLevels: base.riskAssessment.varConfidenceLevels,
      varTimeHorizon: parseInt_(ENV_VARS.INVESTMENT_RA_VAR_HORIZON, base.riskAssessment.varTimeHorizon),
      monteCarloSimulations: parseInt_(ENV_VARS.INVESTMENT_RA_MC_SIMULATIONS, base.riskAssessment.monteCarloSimulations),
      monteCarloHorizon: parseInt_(ENV_VARS.INVESTMENT_RA_MC_HORIZON, base.riskAssessment.monteCarloHorizon),
      stressTestScenarios: base.riskAssessment.stressTestScenarios,
      ...overrides?.riskAssessment
    },
    rebalancing: {
      enabled: parseBool(ENV_VARS.INVESTMENT_RB_ENABLED, base.rebalancing.enabled),
      defaultDriftThreshold: parseFloat_(ENV_VARS.INVESTMENT_RB_DRIFT_THRESHOLD, base.rebalancing.defaultDriftThreshold),
      minTradeSize: parseInt_(ENV_VARS.INVESTMENT_RB_MIN_TRADE_SIZE, base.rebalancing.minTradeSize),
      taxAware: parseBool(ENV_VARS.INVESTMENT_RB_TAX_AWARE, base.rebalancing.taxAware),
      rebalanceFrequency: base.rebalancing.rebalanceFrequency,
      ...overrides?.rebalancing
    },
    marketTrend: {
      enabled: parseBool(ENV_VARS.INVESTMENT_MT_ENABLED, base.marketTrend.enabled),
      indicators: base.marketTrend.indicators,
      lookbackPeriod: parseInt_(ENV_VARS.INVESTMENT_MT_LOOKBACK, base.marketTrend.lookbackPeriod),
      includeSentiment: parseBool(ENV_VARS.INVESTMENT_MT_SENTIMENT, base.marketTrend.includeSentiment),
      ...overrides?.marketTrend
    },
    strategyGeneration: {
      enabled: parseBool(ENV_VARS.INVESTMENT_SG_ENABLED, base.strategyGeneration.enabled),
      maxRecommendations: parseInt_(ENV_VARS.INVESTMENT_SG_MAX_RECOMMENDATIONS, base.strategyGeneration.maxRecommendations),
      minConfidenceThreshold: parseFloat_(ENV_VARS.INVESTMENT_SG_MIN_CONFIDENCE, base.strategyGeneration.minConfidenceThreshold),
      includeESG: parseBool(ENV_VARS.INVESTMENT_SG_ESG, base.strategyGeneration.includeESG),
      defaultUniverse: base.strategyGeneration.defaultUniverse,
      ...overrides?.strategyGeneration
    }
  };
}

/**
 * Validate investment model configuration
 * 
 * @param config - Configuration to validate
 * @returns Array of validation error messages (empty if valid)
 */
export function validateInvestmentModelConfig(config: InvestmentModelConfig): string[] {
  const errors: string[] = [];

  // Portfolio Analysis validation
  if (config.portfolioAnalysis.minDataPoints < 10) {
    errors.push('portfolioAnalysis.minDataPoints must be at least 10');
  }
  if (config.portfolioAnalysis.riskFreeRate < 0 || config.portfolioAnalysis.riskFreeRate > 1) {
    errors.push('portfolioAnalysis.riskFreeRate must be between 0 and 1');
  }
  if (!config.portfolioAnalysis.defaultBenchmark) {
    errors.push('portfolioAnalysis.defaultBenchmark is required');
  }

  // Risk Assessment validation
  if (config.riskAssessment.varConfidenceLevels.length === 0) {
    errors.push('riskAssessment.varConfidenceLevels must have at least one level');
  }
  for (const level of config.riskAssessment.varConfidenceLevels) {
    if (level <= 0 || level >= 1) {
      errors.push(`riskAssessment.varConfidenceLevel ${level} must be between 0 and 1`);
    }
  }
  if (config.riskAssessment.varTimeHorizon < 1) {
    errors.push('riskAssessment.varTimeHorizon must be at least 1');
  }
  if (config.riskAssessment.monteCarloSimulations < 100) {
    errors.push('riskAssessment.monteCarloSimulations must be at least 100');
  }
  if (config.riskAssessment.monteCarloHorizon < 1) {
    errors.push('riskAssessment.monteCarloHorizon must be at least 1');
  }

  // Rebalancing validation
  if (config.rebalancing.defaultDriftThreshold <= 0 || config.rebalancing.defaultDriftThreshold > 100) {
    errors.push('rebalancing.defaultDriftThreshold must be between 0 and 100');
  }
  if (config.rebalancing.minTradeSize < 0) {
    errors.push('rebalancing.minTradeSize must be non-negative');
  }

  // Market Trend validation
  if (config.marketTrend.lookbackPeriod < 10) {
    errors.push('marketTrend.lookbackPeriod must be at least 10');
  }
  if (config.marketTrend.indicators.length === 0) {
    errors.push('marketTrend.indicators must have at least one indicator');
  }

  // Strategy Generation validation
  if (config.strategyGeneration.maxRecommendations < 1) {
    errors.push('strategyGeneration.maxRecommendations must be at least 1');
  }
  if (config.strategyGeneration.minConfidenceThreshold < 0 || config.strategyGeneration.minConfidenceThreshold > 1) {
    errors.push('strategyGeneration.minConfidenceThreshold must be between 0 and 1');
  }

  return errors;
}

/**
 * Create a conservative preset configuration
 * 
 * @param overrides - Additional overrides
 * @returns Conservative configuration preset
 */
export function createConservativePreset(
  overrides?: Partial<InvestmentModelConfig>
): InvestmentModelConfig {
  const base = DEFAULT_INVESTMENT_MODEL_CONFIG;
  return buildInvestmentModelConfig({
    portfolioAnalysis: {
      ...base.portfolioAnalysis,
      riskFreeRate: 0.04,
      defaultBenchmark: 'AGG',
      ...(overrides?.portfolioAnalysis ?? {})
    },
    riskAssessment: {
      ...base.riskAssessment,
      varConfidenceLevels: [0.95, 0.99],
      varTimeHorizon: 1,
      monteCarloSimulations: 10000,
      monteCarloHorizon: 10,
      ...(overrides?.riskAssessment ?? {})
    },
    rebalancing: {
      ...base.rebalancing,
      defaultDriftThreshold: 3,
      minTradeSize: 100,
      taxAware: true,
      rebalanceFrequency: 'quarterly',
      ...(overrides?.rebalancing ?? {})
    },
    marketTrend: {
      ...base.marketTrend,
      ...(overrides?.marketTrend ?? {})
    },
    strategyGeneration: {
      ...base.strategyGeneration,
      minConfidenceThreshold: 0.8,
      maxRecommendations: 10,
      includeESG: true,
      defaultUniverse: 'global-diversified',
      ...(overrides?.strategyGeneration ?? {})
    }
  });
}

/**
 * Create a moderate/balanced preset configuration
 * 
 * @param overrides - Additional overrides
 * @returns Moderate configuration preset
 */
export function createModeratePreset(
  overrides?: Partial<InvestmentModelConfig>
): InvestmentModelConfig {
  const base = DEFAULT_INVESTMENT_MODEL_CONFIG;
  return buildInvestmentModelConfig({
    portfolioAnalysis: {
      ...base.portfolioAnalysis,
      riskFreeRate: 0.045,
      defaultBenchmark: '60/40',
      ...(overrides?.portfolioAnalysis ?? {})
    },
    riskAssessment: {
      ...base.riskAssessment,
      varConfidenceLevels: [0.95, 0.99],
      varTimeHorizon: 1,
      monteCarloSimulations: 10000,
      monteCarloHorizon: 10,
      ...(overrides?.riskAssessment ?? {})
    },
    rebalancing: {
      ...base.rebalancing,
      defaultDriftThreshold: 5,
      minTradeSize: 100,
      taxAware: true,
      rebalanceFrequency: 'quarterly',
      ...(overrides?.rebalancing ?? {})
    },
    marketTrend: {
      ...base.marketTrend,
      ...(overrides?.marketTrend ?? {})
    },
    strategyGeneration: {
      ...base.strategyGeneration,
      minConfidenceThreshold: 0.7,
      maxRecommendations: 10,
      includeESG: true,
      defaultUniverse: 'global-diversified',
      ...(overrides?.strategyGeneration ?? {})
    }
  });
}

/**
 * Create an aggressive preset configuration
 * 
 * @param overrides - Additional overrides
 * @returns Aggressive configuration preset
 */
export function createAggressivePreset(
  overrides?: Partial<InvestmentModelConfig>
): InvestmentModelConfig {
  const base = DEFAULT_INVESTMENT_MODEL_CONFIG;
  return buildInvestmentModelConfig({
    portfolioAnalysis: {
      ...base.portfolioAnalysis,
      riskFreeRate: 0.045,
      defaultBenchmark: 'SPY',
      ...(overrides?.portfolioAnalysis ?? {})
    },
    riskAssessment: {
      ...base.riskAssessment,
      varConfidenceLevels: [0.95, 0.99],
      varTimeHorizon: 1,
      monteCarloSimulations: 10000,
      monteCarloHorizon: 10,
      ...(overrides?.riskAssessment ?? {})
    },
    rebalancing: {
      ...base.rebalancing,
      defaultDriftThreshold: 8,
      minTradeSize: 100,
      taxAware: false,
      rebalanceFrequency: 'semi-annual',
      ...(overrides?.rebalancing ?? {})
    },
    marketTrend: {
      ...base.marketTrend,
      ...(overrides?.marketTrend ?? {})
    },
    strategyGeneration: {
      ...base.strategyGeneration,
      minConfidenceThreshold: 0.6,
      maxRecommendations: 10,
      includeESG: false,
      defaultUniverse: 'global-diversified',
      ...(overrides?.strategyGeneration ?? {})
    }
  });
}
