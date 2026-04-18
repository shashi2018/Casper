/**
 * Casper NLP Pipeline - Configuration
 *
 * Configuration builder and validation utilities for the NLP pipeline.
 *
 * @module @casper/ml/models/nlp/config
 */

import {
  NLPModelConfig,
  DEFAULT_NLP_CONFIG,
  SummaryType,
  SummaryLength
} from './types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Environment variable names for NLP configuration
 */
const ENV_VARS = {
  // Intent Classification
  NLP_IC_ENABLED: 'NLP_IC_ENABLED',
  NLP_IC_CONFIDENCE_THRESHOLD: 'NLP_IC_CONFIDENCE_THRESHOLD',
  NLP_IC_MAX_INTENTS: 'NLP_IC_MAX_INTENTS',
  NLP_IC_MULTI_INTENT_THRESHOLD: 'NLP_IC_MULTI_INTENT_THRESHOLD',
  
  // Sentiment Analysis
  NLP_SA_ENABLED: 'NLP_SA_ENABLED',
  NLP_SA_ENABLE_EMOTION: 'NLP_SA_ENABLE_EMOTION',
  NLP_SA_ENABLE_CONTEXTUAL: 'NLP_SA_ENABLE_CONTEXTUAL',
  NLP_SA_THRESHOLD_VERY_NEGATIVE: 'NLP_SA_THRESHOLD_VERY_NEGATIVE',
  NLP_SA_THRESHOLD_NEGATIVE: 'NLP_SA_THRESHOLD_NEGATIVE',
  NLP_SA_THRESHOLD_POSITIVE: 'NLP_SA_THRESHOLD_POSITIVE',
  NLP_SA_THRESHOLD_VERY_POSITIVE: 'NLP_SA_THRESHOLD_VERY_POSITIVE',
  
  // Content Summarization
  NLP_CS_ENABLED: 'NLP_CS_ENABLED',
  NLP_CS_MAX_CONTENT_LENGTH: 'NLP_CS_MAX_CONTENT_LENGTH',
  NLP_CS_MIN_CONTENT_LENGTH: 'NLP_CS_MIN_CONTENT_LENGTH',
  
  // Query Understanding
  NLP_QU_ENABLED: 'NLP_QU_ENABLED',
  NLP_QU_AMBIGUITY_THRESHOLD: 'NLP_QU_AMBIGUITY_THRESHOLD',
  NLP_QU_MAX_CLARIFICATIONS: 'NLP_QU_MAX_CLARIFICATIONS',
  NLP_QU_ENABLE_ENTITY_EXTRACTION: 'NLP_QU_ENABLE_ENTITY_EXTRACTION',
  
  // Conversational AI
  NLP_CA_ENABLED: 'NLP_CA_ENABLED',
  NLP_CA_MAX_HISTORY_TURNS: 'NLP_CA_MAX_HISTORY_TURNS',
  NLP_CA_CONTEXT_TTL: 'NLP_CA_CONTEXT_TTL',
  NLP_CA_PERSONALITY_FORMALITY: 'NLP_CA_PERSONALITY_FORMALITY',
  NLP_CA_PERSONALITY_FRIENDLINESS: 'NLP_CA_PERSONALITY_FRIENDLINESS',
  NLP_CA_PERSONALITY_HUMOR: 'NLP_CA_PERSONALITY_HUMOR',
  
  // Vertex AI
  NLP_VAI_ENABLED: 'NLP_VAI_ENABLED',
  NLP_VAI_PROJECT_ID: 'NLP_VAI_PROJECT_ID',
  NLP_VAI_REGION: 'NLP_VAI_REGION',
  NLP_VAI_REQUEST_TIMEOUT: 'NLP_VAI_REQUEST_TIMEOUT',
  NLP_VAI_ENABLE_CACHING: 'NLP_VAI_ENABLE_CACHING',
  NLP_VAI_CACHE_TTL: 'NLP_VAI_CACHE_TTL',
  
  // Rate Limiting
  NLP_RL_ENABLED: 'NLP_RL_ENABLED',
  NLP_RL_MAX_PER_MINUTE: 'NLP_RL_MAX_PER_MINUTE',
  NLP_RL_MAX_PER_HOUR: 'NLP_RL_MAX_PER_HOUR',
  
  // Feature Flags
  NLP_FF_DEBUG: 'NLP_FF_DEBUG',
  NLP_FF_BATCH: 'NLP_FF_BATCH',
  NLP_FF_REALTIME: 'NLP_FF_REALTIME'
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
 * Build NLP model configuration from environment variables and overrides
 * 
 * @param overrides - Partial configuration to override defaults
 * @returns Complete NLP model configuration
 */
export function buildNLPModelConfig(
  overrides?: Partial<NLPModelConfig>
): NLPModelConfig {
  const base = DEFAULT_NLP_CONFIG;
  
  return {
    intentClassification: {
      enabled: parseBool(ENV_VARS.NLP_IC_ENABLED, base.intentClassification.enabled),
      confidenceThreshold: parseFloat_(ENV_VARS.NLP_IC_CONFIDENCE_THRESHOLD, base.intentClassification.confidenceThreshold),
      maxIntents: parseInt_(ENV_VARS.NLP_IC_MAX_INTENTS, base.intentClassification.maxIntents),
      multiIntentThreshold: parseFloat_(ENV_VARS.NLP_IC_MULTI_INTENT_THRESHOLD, base.intentClassification.multiIntentThreshold),
      customIntentMappings: { ...base.intentClassification.customIntentMappings, ...overrides?.intentClassification?.customIntentMappings },
      ...overrides?.intentClassification
    },
    sentimentAnalysis: {
      enabled: parseBool(ENV_VARS.NLP_SA_ENABLED, base.sentimentAnalysis.enabled),
      thresholds: {
        veryNegative: parseFloat_(ENV_VARS.NLP_SA_THRESHOLD_VERY_NEGATIVE, base.sentimentAnalysis.thresholds.veryNegative),
        negative: parseFloat_(ENV_VARS.NLP_SA_THRESHOLD_NEGATIVE, base.sentimentAnalysis.thresholds.negative),
        positive: parseFloat_(ENV_VARS.NLP_SA_THRESHOLD_POSITIVE, base.sentimentAnalysis.thresholds.positive),
        veryPositive: parseFloat_(ENV_VARS.NLP_SA_THRESHOLD_VERY_POSITIVE, base.sentimentAnalysis.thresholds.veryPositive),
        ...overrides?.sentimentAnalysis?.thresholds
      },
      enableEmotionDetection: parseBool(ENV_VARS.NLP_SA_ENABLE_EMOTION, base.sentimentAnalysis.enableEmotionDetection),
      enableContextualSentiment: parseBool(ENV_VARS.NLP_SA_ENABLE_CONTEXTUAL, base.sentimentAnalysis.enableContextualSentiment),
      ...overrides?.sentimentAnalysis
    },
    contentSummarization: {
      enabled: parseBool(ENV_VARS.NLP_CS_ENABLED, base.contentSummarization.enabled),
      defaultSummaryType: overrides?.contentSummarization?.defaultSummaryType || base.contentSummarization.defaultSummaryType,
      defaultSummaryLength: overrides?.contentSummarization?.defaultSummaryLength || base.contentSummarization.defaultSummaryLength,
      maxContentLength: parseInt_(ENV_VARS.NLP_CS_MAX_CONTENT_LENGTH, base.contentSummarization.maxContentLength),
      minContentLength: parseInt_(ENV_VARS.NLP_CS_MIN_CONTENT_LENGTH, base.contentSummarization.minContentLength),
      ...overrides?.contentSummarization
    },
    queryUnderstanding: {
      enabled: parseBool(ENV_VARS.NLP_QU_ENABLED, base.queryUnderstanding.enabled),
      ambiguityThreshold: parseFloat_(ENV_VARS.NLP_QU_AMBIGUITY_THRESHOLD, base.queryUnderstanding.ambiguityThreshold),
      maxClarifications: parseInt_(ENV_VARS.NLP_QU_MAX_CLARIFICATIONS, base.queryUnderstanding.maxClarifications),
      enableEntityExtraction: parseBool(ENV_VARS.NLP_QU_ENABLE_ENTITY_EXTRACTION, base.queryUnderstanding.enableEntityExtraction),
      entityConfidenceThreshold: base.queryUnderstanding.entityConfidenceThreshold,
      ...overrides?.queryUnderstanding
    },
    conversationalAI: {
      enabled: parseBool(ENV_VARS.NLP_CA_ENABLED, base.conversationalAI.enabled),
      personality: {
        formality: parseFloat_(ENV_VARS.NLP_CA_PERSONALITY_FORMALITY, base.conversationalAI.personality.formality),
        friendliness: parseFloat_(ENV_VARS.NLP_CA_PERSONALITY_FRIENDLINESS, base.conversationalAI.personality.friendliness),
        humor: parseFloat_(ENV_VARS.NLP_CA_PERSONALITY_HUMOR, base.conversationalAI.personality.humor),
        ...overrides?.conversationalAI?.personality
      },
      maxHistoryTurns: parseInt_(ENV_VARS.NLP_CA_MAX_HISTORY_TURNS, base.conversationalAI.maxHistoryTurns),
      contextTtlSeconds: parseInt_(ENV_VARS.NLP_CA_CONTEXT_TTL, base.conversationalAI.contextTtlSeconds),
      fallbackResponse: base.conversationalAI.fallbackResponse,
      ...overrides?.conversationalAI
    },
    vertexAI: {
      enabled: parseBool(ENV_VARS.NLP_VAI_ENABLED, base.vertexAI.enabled),
      projectId: getEnv(ENV_VARS.NLP_VAI_PROJECT_ID) || base.vertexAI.projectId,
      region: getEnv(ENV_VARS.NLP_VAI_REGION) || base.vertexAI.region,
      endpoints: { ...base.vertexAI.endpoints, ...overrides?.vertexAI?.endpoints },
      requestTimeoutMs: parseInt_(ENV_VARS.NLP_VAI_REQUEST_TIMEOUT, base.vertexAI.requestTimeoutMs),
      enableCaching: parseBool(ENV_VARS.NLP_VAI_ENABLE_CACHING, base.vertexAI.enableCaching),
      cacheTtlSeconds: parseInt_(ENV_VARS.NLP_VAI_CACHE_TTL, base.vertexAI.cacheTtlSeconds),
      ...overrides?.vertexAI
    },
    rateLimiting: {
      enabled: parseBool(ENV_VARS.NLP_RL_ENABLED, base.rateLimiting.enabled),
      maxRequestsPerMinute: parseInt_(ENV_VARS.NLP_RL_MAX_PER_MINUTE, base.rateLimiting.maxRequestsPerMinute),
      maxRequestsPerHour: parseInt_(ENV_VARS.NLP_RL_MAX_PER_HOUR, base.rateLimiting.maxRequestsPerHour),
      ...overrides?.rateLimiting
    },
    featureFlags: {
      enableBatchProcessing: parseBool(ENV_VARS.NLP_FF_BATCH, base.featureFlags.enableBatchProcessing),
      enableRealTimeProcessing: parseBool(ENV_VARS.NLP_FF_REALTIME, base.featureFlags.enableRealTimeProcessing),
      enableDebugLogging: parseBool(ENV_VARS.NLP_FF_DEBUG, base.featureFlags.enableDebugLogging),
      ...overrides?.featureFlags
    }
  };
}

/**
 * Validate NLP model configuration
 * 
 * @param config - Configuration to validate
 * @returns Array of validation error messages (empty if valid)
 */
export function validateNLPModelConfig(config: NLPModelConfig): string[] {
  const errors: string[] = [];

  // Intent Classification validation
  if (config.intentClassification.confidenceThreshold < 0 || config.intentClassification.confidenceThreshold > 1) {
    errors.push('intentClassification.confidenceThreshold must be between 0 and 1');
  }
  if (config.intentClassification.maxIntents < 1 || config.intentClassification.maxIntents > 10) {
    errors.push('intentClassification.maxIntents must be between 1 and 10');
  }
  if (config.intentClassification.multiIntentThreshold < 0 || config.intentClassification.multiIntentThreshold > 1) {
    errors.push('intentClassification.multiIntentThreshold must be between 0 and 1');
  }

  // Sentiment Analysis validation
  const t = config.sentimentAnalysis.thresholds;
  if (t.veryNegative >= t.negative) errors.push('sentimentAnalysis.thresholds.veryNegative must be less than negative');
  if (t.negative >= 0) errors.push('sentimentAnalysis.thresholds.negative must be less than 0');
  if (t.positive <= 0) errors.push('sentimentAnalysis.thresholds.positive must be greater than 0');
  if (t.positive >= t.veryPositive) errors.push('sentimentAnalysis.thresholds.positive must be less than veryPositive');
  if (t.veryPositive > 1) errors.push('sentimentAnalysis.thresholds.veryPositive must be <= 1');

  // Content Summarization validation
  if (config.contentSummarization.maxContentLength < 1) {
    errors.push('contentSummarization.maxContentLength must be positive');
  }
  if (config.contentSummarization.minContentLength < 1) {
    errors.push('contentSummarization.minContentLength must be positive');
  }
  if (config.contentSummarization.minContentLength >= config.contentSummarization.maxContentLength) {
    errors.push('contentSummarization.minContentLength must be less than maxContentLength');
  }

  // Query Understanding validation
  if (config.queryUnderstanding.ambiguityThreshold < 0 || config.queryUnderstanding.ambiguityThreshold > 1) {
    errors.push('queryUnderstanding.ambiguityThreshold must be between 0 and 1');
  }
  if (config.queryUnderstanding.maxClarifications < 0 || config.queryUnderstanding.maxClarifications > 5) {
    errors.push('queryUnderstanding.maxClarifications must be between 0 and 5');
  }
  if (config.queryUnderstanding.entityConfidenceThreshold < 0 || config.queryUnderstanding.entityConfidenceThreshold > 1) {
    errors.push('queryUnderstanding.entityConfidenceThreshold must be between 0 and 1');
  }

  // Conversational AI validation
  const p = config.conversationalAI.personality;
  if (p.formality < 0 || p.formality > 1) errors.push('conversationalAI.personality.formality must be between 0 and 1');
  if (p.friendliness < 0 || p.friendliness > 1) errors.push('conversationalAI.personality.friendliness must be between 0 and 1');
  if (p.humor < 0 || p.humor > 1) errors.push('conversationalAI.personality.humor must be between 0 and 1');
  if (config.conversationalAI.maxHistoryTurns < 1 || config.conversationalAI.maxHistoryTurns > 50) {
    errors.push('conversationalAI.maxHistoryTurns must be between 1 and 50');
  }
  if (config.conversationalAI.contextTtlSeconds < 60) {
    errors.push('conversationalAI.contextTtlSeconds must be at least 60');
  }

  // Vertex AI validation
  if (config.vertexAI.enabled && !config.vertexAI.projectId) {
    errors.push('vertexAI.projectId is required when Vertex AI is enabled');
  }
  if (config.vertexAI.requestTimeoutMs < 1000) {
    errors.push('vertexAI.requestTimeoutMs must be at least 1000ms');
  }
  if (config.vertexAI.cacheTtlSeconds < 0) {
    errors.push('vertexAI.cacheTtlSeconds must be non-negative');
  }

  // Rate Limiting validation
  if (config.rateLimiting.maxRequestsPerMinute < 1) {
    errors.push('rateLimiting.maxRequestsPerMinute must be at least 1');
  }
  if (config.rateLimiting.maxRequestsPerHour < config.rateLimiting.maxRequestsPerMinute) {
    errors.push('rateLimiting.maxRequestsPerHour must be >= maxRequestsPerMinute');
  }

  return errors;
}

/**
 * Create a conservative configuration preset (high thresholds, strict settings)
 */
export function createConservativePreset(): Partial<NLPModelConfig> {
  return {
    intentClassification: {
      confidenceThreshold: 0.85,
      multiIntentThreshold: 0.7
    } as Partial<NLPModelConfig['intentClassification']> as NLPModelConfig['intentClassification'],
    sentimentAnalysis: {
      thresholds: {
        veryNegative: -0.9,
        negative: -0.5,
        positive: 0.5,
        veryPositive: 0.9
      }
    } as Partial<NLPModelConfig['sentimentAnalysis']> as NLPModelConfig['sentimentAnalysis'],
    queryUnderstanding: {
      ambiguityThreshold: 0.8,
      maxClarifications: 1
    } as Partial<NLPModelConfig['queryUnderstanding']> as NLPModelConfig['queryUnderstanding'],
    conversationalAI: {
      personality: {
        formality: 0.8,
        friendliness: 0.6,
        humor: 0.1
      }
    } as Partial<NLPModelConfig['conversationalAI']> as NLPModelConfig['conversationalAI']
  };
}

/**
 * Create an aggressive configuration preset (low thresholds, permissive settings)
 */
export function createAggressivePreset(): Partial<NLPModelConfig> {
  return {
    intentClassification: {
      confidenceThreshold: 0.5,
      multiIntentThreshold: 0.3,
      maxIntents: 5
    } as Partial<NLPModelConfig['intentClassification']> as NLPModelConfig['intentClassification'],
    sentimentAnalysis: {
      thresholds: {
        veryNegative: -0.6,
        negative: -0.2,
        positive: 0.2,
        veryPositive: 0.6
      }
    } as Partial<NLPModelConfig['sentimentAnalysis']> as NLPModelConfig['sentimentAnalysis'],
    queryUnderstanding: {
      ambiguityThreshold: 0.4,
      maxClarifications: 3
    } as Partial<NLPModelConfig['queryUnderstanding']> as NLPModelConfig['queryUnderstanding'],
    conversationalAI: {
      personality: {
        formality: 0.2,
        friendliness: 0.9,
        humor: 0.7
      },
      maxHistoryTurns: 20
    } as Partial<NLPModelConfig['conversationalAI']> as NLPModelConfig['conversationalAI']
  };
}

/**
 * Create a balanced configuration preset
 */
export function createBalancedPreset(): Partial<NLPModelConfig> {
  return {
    intentClassification: {
      confidenceThreshold: 0.7,
      multiIntentThreshold: 0.5,
      maxIntents: 3
    } as Partial<NLPModelConfig['intentClassification']> as NLPModelConfig['intentClassification'],
    sentimentAnalysis: {
      thresholds: {
        veryNegative: -0.8,
        negative: -0.3,
        positive: 0.3,
        veryPositive: 0.8
      },
      enableEmotionDetection: true,
      enableContextualSentiment: true
    } as Partial<NLPModelConfig['sentimentAnalysis']> as NLPModelConfig['sentimentAnalysis'],
    queryUnderstanding: {
      ambiguityThreshold: 0.6,
      maxClarifications: 2
    } as Partial<NLPModelConfig['queryUnderstanding']> as NLPModelConfig['queryUnderstanding'],
    conversationalAI: {
      personality: {
        formality: 0.5,
        friendliness: 0.8,
        humor: 0.3
      },
      maxHistoryTurns: 10
    } as Partial<NLPModelConfig['conversationalAI']> as NLPModelConfig['conversationalAI']
  };
}
