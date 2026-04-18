/**
 * Casper Time Management Optimization Model - Configuration
 *
 * Configuration builder and validation utilities for the time management
 * optimization system.
 *
 * @module @casper/ml/models/time-management/config
 */

import {
  TimeManagementModelConfig,
  DEFAULT_TIME_MANAGEMENT_CONFIG,
  CalendarGranularity,
  ProductivityInsightType
} from './types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Environment variable names for time management model configuration
 */
const ENV_VARS = {
  TM_CA_ENABLED: 'TM_CA_ENABLED',
  TM_CA_GRANULARITY: 'TM_CA_GRANULARITY',
  TM_CA_MIN_EVENTS: 'TM_CA_MIN_EVENTS',
  TM_CA_SENSITIVITY: 'TM_CA_SENSITIVITY',
  TM_CA_TREND_WINDOW: 'TM_CA_TREND_WINDOW',
  TM_MO_ENABLED: 'TM_MO_ENABLED',
  TM_MO_MAX_DURATION: 'TM_MO_MAX_DURATION',
  TM_MO_BUFFER: 'TM_MO_BUFFER',
  TM_TP_ENABLED: 'TM_TP_ENABLED',
  TM_TP_MAX_TASKS: 'TM_TP_MAX_TASKS',
  TM_TP_DEFAULT_DURATION: 'TM_TP_DEFAULT_DURATION',
  TM_CR_ENABLED: 'TM_CR_ENABLED',
  TM_CR_SENSITIVITY: 'TM_CR_SENSITIVITY',
  TM_CR_MIN_OVERLAP: 'TM_CR_MIN_OVERLAP',
  TM_CR_MAX_RESOLUTIONS: 'TM_CR_MAX_RESOLUTIONS',
  TM_PI_ENABLED: 'TM_PI_ENABLED',
  TM_PI_MAX_INSIGHTS: 'TM_PI_MAX_INSIGHTS',
  TM_PI_MIN_RELEVANCE: 'TM_PI_MIN_RELEVANCE'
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
 * Build time management model configuration from environment variables and overrides
 * 
 * @param overrides - Partial configuration to override defaults
 * @returns Complete time management model configuration
 */
export function buildTimeManagementModelConfig(
  overrides?: Partial<TimeManagementModelConfig>
): TimeManagementModelConfig {
  const base = DEFAULT_TIME_MANAGEMENT_CONFIG;
  
  return {
    calendarAnalysis: {
      enabled: parseBool(ENV_VARS.TM_CA_ENABLED, base.calendarAnalysis.enabled),
      defaultGranularity: (getEnv(ENV_VARS.TM_CA_GRANULARITY) as CalendarGranularity) || base.calendarAnalysis.defaultGranularity,
      minEventsForAnalysis: parseInt_(ENV_VARS.TM_CA_MIN_EVENTS, base.calendarAnalysis.minEventsForAnalysis),
      patternSensitivity: parseFloat_(ENV_VARS.TM_CA_SENSITIVITY, base.calendarAnalysis.patternSensitivity),
      considerRecurringEvents: base.calendarAnalysis.considerRecurringEvents,
      trackProductivityTrends: base.calendarAnalysis.trackProductivityTrends,
      trendAnalysisWindow: parseInt_(ENV_VARS.TM_CA_TREND_WINDOW, base.calendarAnalysis.trendAnalysisWindow),
      ...overrides?.calendarAnalysis
    },
    meetingOptimization: {
      ...base.meetingOptimization,
      enabled: parseBool(ENV_VARS.TM_MO_ENABLED, base.meetingOptimization.enabled),
      maxRecommendedDuration: parseInt_(ENV_VARS.TM_MO_MAX_DURATION, base.meetingOptimization.maxRecommendedDuration),
      recommendedBufferMinutes: parseInt_(ENV_VARS.TM_MO_BUFFER, base.meetingOptimization.recommendedBufferMinutes),
      ...overrides?.meetingOptimization
    },
    taskPrioritization: {
      ...base.taskPrioritization,
      enabled: parseBool(ENV_VARS.TM_TP_ENABLED, base.taskPrioritization.enabled),
      maxTasksPerDay: parseInt_(ENV_VARS.TM_TP_MAX_TASKS, base.taskPrioritization.maxTasksPerDay),
      defaultTaskDuration: parseInt_(ENV_VARS.TM_TP_DEFAULT_DURATION, base.taskPrioritization.defaultTaskDuration),
      ...overrides?.taskPrioritization
    },
    conflictResolution: {
      ...base.conflictResolution,
      enabled: parseBool(ENV_VARS.TM_CR_ENABLED, base.conflictResolution.enabled),
      detectionSensitivity: parseFloat_(ENV_VARS.TM_CR_SENSITIVITY, base.conflictResolution.detectionSensitivity),
      minOverlapMinutes: parseInt_(ENV_VARS.TM_CR_MIN_OVERLAP, base.conflictResolution.minOverlapMinutes),
      maxResolutionsPerConflict: parseInt_(ENV_VARS.TM_CR_MAX_RESOLUTIONS, base.conflictResolution.maxResolutionsPerConflict),
      ...overrides?.conflictResolution
    },
    productivityInsights: {
      ...base.productivityInsights,
      enabled: parseBool(ENV_VARS.TM_PI_ENABLED, base.productivityInsights.enabled),
      maxInsights: parseInt_(ENV_VARS.TM_PI_MAX_INSIGHTS, base.productivityInsights.maxInsights),
      minRelevanceScore: parseFloat_(ENV_VARS.TM_PI_MIN_RELEVANCE, base.productivityInsights.minRelevanceScore),
      ...overrides?.productivityInsights
    }
  };
}

/**
 * Validate time management model configuration
 * 
 * @param config - Configuration to validate
 * @returns Array of validation error messages (empty if valid)
 */
export function validateTimeManagementModelConfig(config: TimeManagementModelConfig): string[] {
  const errors: string[] = [];

  // Calendar analysis validation
  if (config.calendarAnalysis.minEventsForAnalysis < 1) {
    errors.push('calendarAnalysis.minEventsForAnalysis must be at least 1');
  }
  if (config.calendarAnalysis.patternSensitivity < 0 || config.calendarAnalysis.patternSensitivity > 1) {
    errors.push('calendarAnalysis.patternSensitivity must be between 0 and 1');
  }
  if (config.calendarAnalysis.trendAnalysisWindow < 1) {
    errors.push('calendarAnalysis.trendAnalysisWindow must be at least 1');
  }

  // Meeting optimization validation
  if (config.meetingOptimization.minDurationMinutes < 5) {
    errors.push('meetingOptimization.minDurationMinutes must be at least 5');
  }
  if (config.meetingOptimization.maxRecommendedDuration < 15) {
    errors.push('meetingOptimization.maxRecommendedDuration must be at least 15');
  }
  if (config.meetingOptimization.recommendedBufferMinutes < 0) {
    errors.push('meetingOptimization.recommendedBufferMinutes must be non-negative');
  }
  if (config.meetingOptimization.asyncConversionThresholdMinutes < 5) {
    errors.push('meetingOptimization.asyncConversionThresholdMinutes must be at least 5');
  }

  const ew = config.meetingOptimization.effectivenessWeights;
  const ewSum = ew.durationWeight + ew.timingWeight + ew.attendeeWeight + ew.agendaWeight;
  if (Math.abs(ewSum - 1.0) > 0.01) {
    errors.push('meetingOptimization.effectivenessWeights must sum to 1.0');
  }

  // Task prioritization validation
  if (config.taskPrioritization.maxTasksPerDay < 1) {
    errors.push('taskPrioritization.maxTasksPerDay must be at least 1');
  }
  if (config.taskPrioritization.minTaskDuration < 5) {
    errors.push('taskPrioritization.minTaskDuration must be at least 5');
  }
  if (config.taskPrioritization.defaultTaskDuration < config.taskPrioritization.minTaskDuration) {
    errors.push('taskPrioritization.defaultTaskDuration must be >= minTaskDuration');
  }
  if (config.taskPrioritization.reprioritizationInterval < 15) {
    errors.push('taskPrioritization.reprioritizationInterval must be at least 15');
  }

  const pw = config.taskPrioritization.priorityWeights;
  const pwSum = pw.priorityWeight + pw.urgencyWeight + pw.deadlineWeight + pw.dependencyWeight + pw.effortWeight;
  if (Math.abs(pwSum - 1.0) > 0.01) {
    errors.push('taskPrioritization.priorityWeights must sum to 1.0');
  }

  // Conflict resolution validation
  if (config.conflictResolution.detectionSensitivity < 0 || config.conflictResolution.detectionSensitivity > 1) {
    errors.push('conflictResolution.detectionSensitivity must be between 0 and 1');
  }
  if (config.conflictResolution.minOverlapMinutes < 1) {
    errors.push('conflictResolution.minOverlapMinutes must be at least 1');
  }
  if (config.conflictResolution.maxResolutionsPerConflict < 1) {
    errors.push('conflictResolution.maxResolutionsPerConflict must be at least 1');
  }

  const rw = config.conflictResolution.resolutionWeights;
  const rwSum = rw.disruptionWeight + rw.attendeeWeight + rw.timePreferenceWeight + rw.priorityWeight;
  if (Math.abs(rwSum - 1.0) > 0.01) {
    errors.push('conflictResolution.resolutionWeights must sum to 1.0');
  }

  // Productivity insights validation
  if (config.productivityInsights.maxInsights < 1) {
    errors.push('productivityInsights.maxInsights must be at least 1');
  }
  if (config.productivityInsights.minRelevanceScore < 0 || config.productivityInsights.minRelevanceScore > 1) {
    errors.push('productivityInsights.minRelevanceScore must be between 0 and 1');
  }
  if (config.productivityInsights.minDataPointsForPatterns < 3) {
    errors.push('productivityInsights.minDataPointsForPatterns must be at least 3');
  }
  if (config.productivityInsights.insightTypes.length === 0) {
    errors.push('productivityInsights.insightTypes must have at least one type');
  }

  return errors;
}

/**
 * Create a conservative configuration preset
 * Focuses on high-confidence recommendations with minimal disruption
 */
export function createConservativePreset(): Partial<TimeManagementModelConfig> {
  return {
    calendarAnalysis: {
      patternSensitivity: 0.85,
      minEventsForAnalysis: 10,
      trendAnalysisWindow: 60
    } as Partial<TimeManagementModelConfig['calendarAnalysis']> as TimeManagementModelConfig['calendarAnalysis'],
    meetingOptimization: {
      maxRecommendedDuration: 45,
      recommendedBufferMinutes: 10,
      asyncConversionThresholdMinutes: 10,
      effectivenessWeights: {
        durationWeight: 0.3,
        timingWeight: 0.2,
        attendeeWeight: 0.3,
        agendaWeight: 0.2
      }
    } as Partial<TimeManagementModelConfig['meetingOptimization']> as TimeManagementModelConfig['meetingOptimization'],
    taskPrioritization: {
      maxTasksPerDay: 3,
      defaultTaskDuration: 45,
      priorityWeights: {
        priorityWeight: 0.3,
        urgencyWeight: 0.2,
        deadlineWeight: 0.25,
        dependencyWeight: 0.15,
        effortWeight: 0.1
      }
    } as Partial<TimeManagementModelConfig['taskPrioritization']> as TimeManagementModelConfig['taskPrioritization'],
    conflictResolution: {
      detectionSensitivity: 0.9,
      minOverlapMinutes: 10,
      maxResolutionsPerConflict: 2,
      autoResolveMinorConflicts: false
    } as Partial<TimeManagementModelConfig['conflictResolution']> as TimeManagementModelConfig['conflictResolution'],
    productivityInsights: {
      maxInsights: 5,
      minRelevanceScore: 0.8,
      minDataPointsForPatterns: 14
    } as Partial<TimeManagementModelConfig['productivityInsights']> as TimeManagementModelConfig['productivityInsights']
  };
}

/**
 * Create an aggressive configuration preset
 * Provides more suggestions with lower confidence thresholds
 */
export function createAggressivePreset(): Partial<TimeManagementModelConfig> {
  return {
    calendarAnalysis: {
      patternSensitivity: 0.5,
      minEventsForAnalysis: 3,
      trendAnalysisWindow: 14
    } as Partial<TimeManagementModelConfig['calendarAnalysis']> as TimeManagementModelConfig['calendarAnalysis'],
    meetingOptimization: {
      maxRecommendedDuration: 90,
      recommendedBufferMinutes: 0,
      asyncConversionThresholdMinutes: 30,
      effectivenessWeights: {
        durationWeight: 0.2,
        timingWeight: 0.3,
        attendeeWeight: 0.2,
        agendaWeight: 0.3
      }
    } as Partial<TimeManagementModelConfig['meetingOptimization']> as TimeManagementModelConfig['meetingOptimization'],
    taskPrioritization: {
      maxTasksPerDay: 8,
      defaultTaskDuration: 20,
      priorityWeights: {
        priorityWeight: 0.2,
        urgencyWeight: 0.3,
        deadlineWeight: 0.15,
        dependencyWeight: 0.2,
        effortWeight: 0.15
      }
    } as Partial<TimeManagementModelConfig['taskPrioritization']> as TimeManagementModelConfig['taskPrioritization'],
    conflictResolution: {
      detectionSensitivity: 0.6,
      minOverlapMinutes: 1,
      maxResolutionsPerConflict: 5,
      autoResolveMinorConflicts: true
    } as Partial<TimeManagementModelConfig['conflictResolution']> as TimeManagementModelConfig['conflictResolution'],
    productivityInsights: {
      maxInsights: 20,
      minRelevanceScore: 0.4,
      minDataPointsForPatterns: 5
    } as Partial<TimeManagementModelConfig['productivityInsights']> as TimeManagementModelConfig['productivityInsights']
  };
}

/**
 * Create a balanced configuration preset
 * Default balanced settings for most users
 */
export function createBalancedPreset(): Partial<TimeManagementModelConfig> {
  return {
    calendarAnalysis: {
      patternSensitivity: 0.7,
      minEventsForAnalysis: 5,
      trendAnalysisWindow: 30
    } as Partial<TimeManagementModelConfig['calendarAnalysis']> as TimeManagementModelConfig['calendarAnalysis'],
    meetingOptimization: {
      maxRecommendedDuration: 60,
      recommendedBufferMinutes: 5,
      asyncConversionThresholdMinutes: 15
    } as Partial<TimeManagementModelConfig['meetingOptimization']> as TimeManagementModelConfig['meetingOptimization'],
    taskPrioritization: {
      maxTasksPerDay: 5,
      defaultTaskDuration: 30
    } as Partial<TimeManagementModelConfig['taskPrioritization']> as TimeManagementModelConfig['taskPrioritization'],
    conflictResolution: {
      detectionSensitivity: 0.8,
      minOverlapMinutes: 5,
      maxResolutionsPerConflict: 3
    } as Partial<TimeManagementModelConfig['conflictResolution']> as TimeManagementModelConfig['conflictResolution'],
    productivityInsights: {
      maxInsights: 10,
      minRelevanceScore: 0.6,
      minDataPointsForPatterns: 7
    } as Partial<TimeManagementModelConfig['productivityInsights']> as TimeManagementModelConfig['productivityInsights']
  };
}

/**
 * Create a meeting-focused configuration preset
 * Optimized for users with heavy meeting schedules
 */
export function createMeetingFocusedPreset(): Partial<TimeManagementModelConfig> {
  return {
    calendarAnalysis: {
      patternSensitivity: 0.75,
      trackProductivityTrends: true,
      trendAnalysisWindow: 14
    } as Partial<TimeManagementModelConfig['calendarAnalysis']> as TimeManagementModelConfig['calendarAnalysis'],
    meetingOptimization: {
      maxRecommendedDuration: 45,
      recommendedBufferMinutes: 10,
      asyncConversionThresholdMinutes: 20,
      analyzeRecurringMeetings: true,
      effectivenessWeights: {
        durationWeight: 0.3,
        timingWeight: 0.25,
        attendeeWeight: 0.25,
        agendaWeight: 0.2
      }
    } as Partial<TimeManagementModelConfig['meetingOptimization']> as TimeManagementModelConfig['meetingOptimization'],
    taskPrioritization: {
      maxTasksPerDay: 3,
      defaultTaskDuration: 45,
      considerEnergyPatterns: true
    } as Partial<TimeManagementModelConfig['taskPrioritization']> as TimeManagementModelConfig['taskPrioritization'],
    conflictResolution: {
      detectionSensitivity: 0.85,
      minOverlapMinutes: 5,
      considerPreparationTime: true,
      defaultPreparationTime: 15
    } as Partial<TimeManagementModelConfig['conflictResolution']> as TimeManagementModelConfig['conflictResolution'],
    productivityInsights: {
      maxInsights: 8,
      insightTypes: [
        ProductivityInsightType.MEETING_OVERLOAD,
        ProductivityInsightType.FOCUS_TIME_OPPORTUNITY,
        ProductivityInsightType.SCHEDULE_OPTIMIZATION,
        ProductivityInsightType.ENERGY_PATTERN,
        ProductivityInsightType.TIME_WASTE
      ]
    } as Partial<TimeManagementModelConfig['productivityInsights']> as TimeManagementModelConfig['productivityInsights']
  };
}

/**
 * Create a focus-time configuration preset
 * Optimized for users who need deep work time
 */
export function createFocusTimePreset(): Partial<TimeManagementModelConfig> {
  return {
    calendarAnalysis: {
      patternSensitivity: 0.8,
      trackProductivityTrends: true,
      trendAnalysisWindow: 21
    } as Partial<TimeManagementModelConfig['calendarAnalysis']> as TimeManagementModelConfig['calendarAnalysis'],
    meetingOptimization: {
      maxRecommendedDuration: 30,
      recommendedBufferMinutes: 15,
      asyncConversionThresholdMinutes: 15,
      effectivenessWeights: {
        durationWeight: 0.35,
        timingWeight: 0.25,
        attendeeWeight: 0.2,
        agendaWeight: 0.2
      }
    } as Partial<TimeManagementModelConfig['meetingOptimization']> as TimeManagementModelConfig['meetingOptimization'],
    taskPrioritization: {
      maxTasksPerDay: 4,
      defaultTaskDuration: 60,
      considerEnergyPatterns: true,
      considerCalendarAvailability: true
    } as Partial<TimeManagementModelConfig['taskPrioritization']> as TimeManagementModelConfig['taskPrioritization'],
    conflictResolution: {
      detectionSensitivity: 0.85,
      minOverlapMinutes: 5,
      considerPreparationTime: true,
      defaultPreparationTime: 15
    } as Partial<TimeManagementModelConfig['conflictResolution']> as TimeManagementModelConfig['conflictResolution'],
    productivityInsights: {
      maxInsights: 7,
      insightTypes: [
        ProductivityInsightType.PEAK_PRODUCTIVITY,
        ProductivityInsightType.FOCUS_TIME_OPPORTUNITY,
        ProductivityInsightType.ENERGY_PATTERN,
        ProductivityInsightType.SCHEDULE_OPTIMIZATION
      ],
      personalizationFactors: {
        considerWorkHabits: true,
        considerMeetingPreferences: false,
        considerEnergyPatterns: true,
        considerTaskPatterns: true
      }
    } as Partial<TimeManagementModelConfig['productivityInsights']> as TimeManagementModelConfig['productivityInsights']
  };
}
