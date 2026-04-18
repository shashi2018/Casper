/**
 * Casper Real-Time Intelligence System - Configuration
 * 
 * Configuration builder and validation utilities for the real-time
 * intelligence system.
 * 
 * @module @casper/ml/models/real-time/config
 */

import {
  RealTimeModelConfig,
  DEFAULT_REAL_TIME_CONFIG,
  AlertSeverity,
  PatternType
} from './types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Environment variable names for real-time model configuration
 */
const ENV_VARS = {
  RT_STREAM_ENABLED: 'RT_STREAM_ENABLED',
  RT_STREAM_MAX_EVENTS: 'RT_STREAM_MAX_EVENTS',
  RT_STREAM_BUFFER_SIZE: 'RT_STREAM_BUFFER_SIZE',
  RT_ALERT_ENABLED: 'RT_ALERT_ENABLED',
  RT_ALERT_MIN_SEVERITY: 'RT_ALERT_MIN_SEVERITY',
  RT_ALERT_COOLDOWN: 'RT_ALERT_COOLDOWN',
  RT_ALERT_MAX_PER_HOUR: 'RT_ALERT_MAX_PER_HOUR',
  RT_PATTERN_ENABLED: 'RT_PATTERN_ENABLED',
  RT_PATTERN_MIN_CONFIDENCE: 'RT_PATTERN_MIN_CONFIDENCE',
  RT_PATTERN_MIN_DATA_POINTS: 'RT_PATTERN_MIN_DATA_POINTS',
  RT_PATTERN_SENSITIVITY: 'RT_PATTERN_SENSITIVITY'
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
 * Parse alert severity from string
 */
function parseAlertSeverity(name: string, def: AlertSeverity): AlertSeverity {
  const v = getEnv(name);
  if (v === undefined) return def;
  const severity = AlertSeverity[v.toUpperCase() as keyof typeof AlertSeverity];
  return severity || def;
}

/**
 * Build real-time model configuration from environment variables and overrides
 * 
 * @param overrides - Partial configuration to override defaults
 * @returns Complete real-time model configuration
 */
export function buildRealTimeModelConfig(
  overrides?: Partial<RealTimeModelConfig>
): RealTimeModelConfig {
  const base = DEFAULT_REAL_TIME_CONFIG;
  
  return {
    streamProcessor: {
      enabled: parseBool(ENV_VARS.RT_STREAM_ENABLED, base.streamProcessor.enabled),
      maxEventsPerSecond: parseInt_(ENV_VARS.RT_STREAM_MAX_EVENTS, base.streamProcessor.maxEventsPerSecond),
      bufferSize: parseInt_(ENV_VARS.RT_STREAM_BUFFER_SIZE, base.streamProcessor.bufferSize),
      windowSizeMs: base.streamProcessor.windowSizeMs,
      windowSlideMs: base.streamProcessor.windowSlideMs,
      enablePatternDetection: base.streamProcessor.enablePatternDetection,
      enableAlertGeneration: base.streamProcessor.enableAlertGeneration,
      eventRetentionMs: base.streamProcessor.eventRetentionMs,
      ...overrides?.streamProcessor
    },
    alertGenerator: {
      enabled: parseBool(ENV_VARS.RT_ALERT_ENABLED, base.alertGenerator.enabled),
      minSeverity: parseAlertSeverity(ENV_VARS.RT_ALERT_MIN_SEVERITY, base.alertGenerator.minSeverity),
      cooldownMs: parseInt_(ENV_VARS.RT_ALERT_COOLDOWN, base.alertGenerator.cooldownMs),
      maxAlertsPerUserPerHour: parseInt_(ENV_VARS.RT_ALERT_MAX_PER_HOUR, base.alertGenerator.maxAlertsPerUserPerHour),
      alertRules: base.alertGenerator.alertRules,
      ...overrides?.alertGenerator
    },
    patternDetector: {
      enabled: parseBool(ENV_VARS.RT_PATTERN_ENABLED, base.patternDetector.enabled),
      minConfidence: parseFloat_(ENV_VARS.RT_PATTERN_MIN_CONFIDENCE, base.patternDetector.minConfidence),
      minDataPoints: parseInt_(ENV_VARS.RT_PATTERN_MIN_DATA_POINTS, base.patternDetector.minDataPoints),
      detectionWindowMs: base.patternDetector.detectionWindowMs,
      patternTypes: base.patternDetector.patternTypes,
      anomalySensitivity: parseFloat_(ENV_VARS.RT_PATTERN_SENSITIVITY, base.patternDetector.anomalySensitivity),
      ...overrides?.patternDetector
    }
  };
}

/**
 * Validate real-time model configuration
 * 
 * @param config - Configuration to validate
 * @returns Array of validation error messages (empty if valid)
 */
export function validateRealTimeModelConfig(config: RealTimeModelConfig): string[] {
  const errors: string[] = [];

  // Stream processor validation
  if (config.streamProcessor.maxEventsPerSecond < 1) {
    errors.push('streamProcessor.maxEventsPerSecond must be at least 1');
  }
  if (config.streamProcessor.bufferSize < 100) {
    errors.push('streamProcessor.bufferSize must be at least 100');
  }
  if (config.streamProcessor.windowSizeMs < 1000) {
    errors.push('streamProcessor.windowSizeMs must be at least 1000');
  }
  if (config.streamProcessor.windowSlideMs >= config.streamProcessor.windowSizeMs) {
    errors.push('streamProcessor.windowSlideMs must be less than windowSizeMs');
  }

  // Alert generator validation
  if (config.alertGenerator.cooldownMs < 1000) {
    errors.push('alertGenerator.cooldownMs must be at least 1000');
  }
  if (config.alertGenerator.maxAlertsPerUserPerHour < 1) {
    errors.push('alertGenerator.maxAlertsPerUserPerHour must be at least 1');
  }

  // Pattern detector validation
  if (config.patternDetector.minConfidence < 0 || config.patternDetector.minConfidence > 1) {
    errors.push('patternDetector.minConfidence must be between 0 and 1');
  }
  if (config.patternDetector.minDataPoints < 3) {
    errors.push('patternDetector.minDataPoints must be at least 3');
  }
  if (config.patternDetector.anomalySensitivity < 0 || config.patternDetector.anomalySensitivity > 1) {
    errors.push('patternDetector.anomalySensitivity must be between 0 and 1');
  }

  return errors;
}

/**
 * Create a high-sensitivity preset configuration
 * 
 * @param overrides - Additional overrides
 * @returns High-sensitivity configuration preset
 */
export function createHighSensitivityPreset(
  overrides?: Partial<RealTimeModelConfig>
): RealTimeModelConfig {
  const base = DEFAULT_REAL_TIME_CONFIG;
  return buildRealTimeModelConfig({
    streamProcessor: {
      ...base.streamProcessor,
      maxEventsPerSecond: 2000,
      bufferSize: 20000,
      ...(overrides?.streamProcessor ?? {})
    },
    alertGenerator: {
      ...base.alertGenerator,
      minSeverity: AlertSeverity.INFO,
      cooldownMs: 15 * 60 * 1000,
      maxAlertsPerUserPerHour: 50,
      ...(overrides?.alertGenerator ?? {})
    },
    patternDetector: {
      ...base.patternDetector,
      minConfidence: 0.5,
      minDataPoints: 5,
      anomalySensitivity: 0.9,
      ...(overrides?.patternDetector ?? {})
    }
  });
}

/**
 * Create a low-noise preset configuration
 * 
 * @param overrides - Additional overrides
 * @returns Low-noise configuration preset
 */
export function createLowNoisePreset(
  overrides?: Partial<RealTimeModelConfig>
): RealTimeModelConfig {
  const base = DEFAULT_REAL_TIME_CONFIG;
  return buildRealTimeModelConfig({
    streamProcessor: {
      ...base.streamProcessor,
      maxEventsPerSecond: 500,
      bufferSize: 5000,
      ...(overrides?.streamProcessor ?? {})
    },
    alertGenerator: {
      ...base.alertGenerator,
      minSeverity: AlertSeverity.WARNING,
      cooldownMs: 60 * 60 * 1000,
      maxAlertsPerUserPerHour: 10,
      ...(overrides?.alertGenerator ?? {})
    },
    patternDetector: {
      ...base.patternDetector,
      minConfidence: 0.85,
      minDataPoints: 20,
      anomalySensitivity: 0.5,
      ...(overrides?.patternDetector ?? {})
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
  overrides?: Partial<RealTimeModelConfig>
): RealTimeModelConfig {
  const base = DEFAULT_REAL_TIME_CONFIG;
  return buildRealTimeModelConfig({
    streamProcessor: {
      ...base.streamProcessor,
      ...(overrides?.streamProcessor ?? {})
    },
    alertGenerator: {
      ...base.alertGenerator,
      ...(overrides?.alertGenerator ?? {})
    },
    patternDetector: {
      ...base.patternDetector,
      ...(overrides?.patternDetector ?? {})
    }
  });
}
