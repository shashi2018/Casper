/**
 * Casper Cross-Domain Recommendation Engine - Configuration
 * 
 * Configuration builder and validation utilities for the cross-domain
 * recommendation system.
 * 
 * @module @casper/ml/models/cross-domain/config
 */

import {
  CrossDomainModelConfig,
  DEFAULT_CROSS_DOMAIN_CONFIG,
  RecommendationModelType
} from './types';

import { DataDomain } from '../../../pipeline/types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Environment variable names for cross-domain model configuration
 */
const ENV_VARS = {
  CD_CORRELATION_ENABLED: 'CD_CORRELATION_ENABLED',
  CD_CORRELATION_MIN_COEFFICIENT: 'CD_CORRELATION_MIN_COEFFICIENT',
  CD_CORRELATION_MIN_SAMPLE: 'CD_CORRELATION_MIN_SAMPLE',
  CD_INSIGHT_ENABLED: 'CD_INSIGHT_ENABLED',
  CD_INSIGHT_MIN_CONFIDENCE: 'CD_INSIGHT_MIN_CONFIDENCE',
  CD_INSIGHT_MAX_COUNT: 'CD_INSIGHT_MAX_COUNT',
  CD_RECOMMENDATION_ENABLED: 'CD_RECOMMENDATION_ENABLED',
  CD_RECOMMENDATION_MODEL_TYPE: 'CD_RECOMMENDATION_MODEL_TYPE',
  CD_RECOMMENDATION_MAX_PER_INSIGHT: 'CD_RECOMMENDATION_MAX_PER_INSIGHT',
  CD_RECOMMENDATION_MIN_IMPACT: 'CD_RECOMMENDATION_MIN_IMPACT'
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
 * Parse recommendation model type from string
 */
function parseModelType(name: string, def: RecommendationModelType): RecommendationModelType {
  const v = getEnv(name);
  if (v === undefined) return def;
  const type = RecommendationModelType[v.toUpperCase() as keyof typeof RecommendationModelType];
  return type || def;
}

/**
 * Build cross-domain model configuration from environment variables and overrides
 * 
 * @param overrides - Partial configuration to override defaults
 * @returns Complete cross-domain model configuration
 */
export function buildCrossDomainModelConfig(
  overrides?: Partial<CrossDomainModelConfig>
): CrossDomainModelConfig {
  const base = DEFAULT_CROSS_DOMAIN_CONFIG;
  
  return {
    correlationAnalyzer: {
      enabled: parseBool(ENV_VARS.CD_CORRELATION_ENABLED, base.correlationAnalyzer.enabled),
      minCoefficient: parseFloat_(ENV_VARS.CD_CORRELATION_MIN_COEFFICIENT, base.correlationAnalyzer.minCoefficient),
      minSampleSize: parseInt_(ENV_VARS.CD_CORRELATION_MIN_SAMPLE, base.correlationAnalyzer.minSampleSize),
      timeWindowMs: base.correlationAnalyzer.timeWindowMs,
      domainPairs: base.correlationAnalyzer.domainPairs,
      ...overrides?.correlationAnalyzer
    },
    insightGeneration: {
      enabled: parseBool(ENV_VARS.CD_INSIGHT_ENABLED, base.insightGeneration.enabled),
      minConfidence: parseFloat_(ENV_VARS.CD_INSIGHT_MIN_CONFIDENCE, base.insightGeneration.minConfidence),
      maxInsights: parseInt_(ENV_VARS.CD_INSIGHT_MAX_COUNT, base.insightGeneration.maxInsights),
      insightExpirationMs: base.insightGeneration.insightExpirationMs,
      ...overrides?.insightGeneration
    },
    recommendationEngine: {
      enabled: parseBool(ENV_VARS.CD_RECOMMENDATION_ENABLED, base.recommendationEngine.enabled),
      defaultModelType: parseModelType(ENV_VARS.CD_RECOMMENDATION_MODEL_TYPE, base.recommendationEngine.defaultModelType),
      maxRecommendationsPerInsight: parseInt_(ENV_VARS.CD_RECOMMENDATION_MAX_PER_INSIGHT, base.recommendationEngine.maxRecommendationsPerInsight),
      minImpactScore: parseInt_(ENV_VARS.CD_RECOMMENDATION_MIN_IMPACT, base.recommendationEngine.minImpactScore),
      enableCollaborativeFiltering: base.recommendationEngine.enableCollaborativeFiltering,
      ...overrides?.recommendationEngine
    },
    domainWeights: overrides?.domainWeights || base.domainWeights
  };
}

/**
 * Validate cross-domain model configuration
 * 
 * @param config - Configuration to validate
 * @returns Array of validation error messages (empty if valid)
 */
export function validateCrossDomainModelConfig(config: CrossDomainModelConfig): string[] {
  const errors: string[] = [];

  // Correlation analyzer validation
  if (config.correlationAnalyzer.minCoefficient < 0 || config.correlationAnalyzer.minCoefficient > 1) {
    errors.push('correlationAnalyzer.minCoefficient must be between 0 and 1');
  }
  if (config.correlationAnalyzer.minSampleSize < 5) {
    errors.push('correlationAnalyzer.minSampleSize must be at least 5');
  }
  if (config.correlationAnalyzer.timeWindowMs < 60 * 60 * 1000) {
    errors.push('correlationAnalyzer.timeWindowMs must be at least 1 hour');
  }

  // Insight generation validation
  if (config.insightGeneration.minConfidence < 0 || config.insightGeneration.minConfidence > 1) {
    errors.push('insightGeneration.minConfidence must be between 0 and 1');
  }
  if (config.insightGeneration.maxInsights < 1) {
    errors.push('insightGeneration.maxInsights must be at least 1');
  }

  // Recommendation engine validation
  if (config.recommendationEngine.maxRecommendationsPerInsight < 1) {
    errors.push('recommendationEngine.maxRecommendationsPerInsight must be at least 1');
  }
  if (config.recommendationEngine.minImpactScore < 0 || config.recommendationEngine.minImpactScore > 100) {
    errors.push('recommendationEngine.minImpactScore must be between 0 and 100');
  }

  // Domain weights validation
  const totalWeight = Object.values(config.domainWeights).reduce((sum, w) => sum + w, 0);
  if (Math.abs(totalWeight - 1.0) > 0.01) {
    errors.push('domainWeights must sum to 1.0');
  }

  return errors;
}

/**
 * Create a discovery-focused preset configuration
 * 
 * @param overrides - Additional overrides
 * @returns Discovery-focused configuration preset
 */
export function createDiscoveryPreset(
  overrides?: Partial<CrossDomainModelConfig>
): CrossDomainModelConfig {
  const base = DEFAULT_CROSS_DOMAIN_CONFIG;
  return buildCrossDomainModelConfig({
    correlationAnalyzer: {
      ...base.correlationAnalyzer,
      minCoefficient: 0.2,
      minSampleSize: 5,
      ...(overrides?.correlationAnalyzer ?? {})
    },
    insightGeneration: {
      ...base.insightGeneration,
      minConfidence: 0.5,
      maxInsights: 15,
      ...(overrides?.insightGeneration ?? {})
    },
    recommendationEngine: {
      ...base.recommendationEngine,
      maxRecommendationsPerInsight: 5,
      minImpactScore: 20,
      ...(overrides?.recommendationEngine ?? {})
    },
    domainWeights: overrides?.domainWeights || base.domainWeights
  });
}

/**
 * Create an action-focused preset configuration
 * 
 * @param overrides - Additional overrides
 * @returns Action-focused configuration preset
 */
export function createActionPreset(
  overrides?: Partial<CrossDomainModelConfig>
): CrossDomainModelConfig {
  const base = DEFAULT_CROSS_DOMAIN_CONFIG;
  return buildCrossDomainModelConfig({
    correlationAnalyzer: {
      ...base.correlationAnalyzer,
      minCoefficient: 0.4,
      minSampleSize: 15,
      ...(overrides?.correlationAnalyzer ?? {})
    },
    insightGeneration: {
      ...base.insightGeneration,
      minConfidence: 0.7,
      maxInsights: 5,
      ...(overrides?.insightGeneration ?? {})
    },
    recommendationEngine: {
      ...base.recommendationEngine,
      maxRecommendationsPerInsight: 2,
      minImpactScore: 50,
      ...(overrides?.recommendationEngine ?? {})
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
  overrides?: Partial<CrossDomainModelConfig>
): CrossDomainModelConfig {
  const base = DEFAULT_CROSS_DOMAIN_CONFIG;
  return buildCrossDomainModelConfig({
    correlationAnalyzer: {
      ...base.correlationAnalyzer,
      ...(overrides?.correlationAnalyzer ?? {})
    },
    insightGeneration: {
      ...base.insightGeneration,
      ...(overrides?.insightGeneration ?? {})
    },
    recommendationEngine: {
      ...base.recommendationEngine,
      ...(overrides?.recommendationEngine ?? {})
    },
    domainWeights: overrides?.domainWeights || base.domainWeights
  });
}
