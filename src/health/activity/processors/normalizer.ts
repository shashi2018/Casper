/**
 * Casper Health Module - Activity Data Normalizer
 * 
 * Normalizes activity data from different fitness tracker sources
 * into a consistent format for storage and analysis.
 * 
 * @module @casper/health/activity/processors/normalizer
 */

import {
  ActivityDataPoint,
  ActivitySource,
  ActivityDataType,
  ExerciseSession,
  SleepSession,
  SleepStage,
  ExerciseType,
  HealthError,
  HealthErrorType
} from '../../types';

/**
 * Unit conversion factors to standard units
 */
const UNIT_CONVERSIONS: Record<string, { toStandard: (value: number) => number; unit: string }> = {
  // Distance conversions
  'mi': { toStandard: (v) => v * 1609.344, unit: 'm' },
  'km': { toStandard: (v) => v * 1000, unit: 'm' },
  'ft': { toStandard: (v) => v * 0.3048, unit: 'm' },
  // Weight conversions
  'lb': { toStandard: (v) => v * 0.453592, unit: 'kg' },
  'oz': { toStandard: (v) => v * 0.0283495, unit: 'kg' },
  // Temperature conversions
  '°F': { toStandard: (v) => (v - 32) * 5/9, unit: '°C' },
  // Volume conversions
  'fl oz': { toStandard: (v) => v * 29.5735, unit: 'ml' },
  'cup': { toStandard: (v) => v * 236.588, unit: 'ml' },
  'gal': { toStandard: (v) => v * 3785.41, unit: 'ml' }
};

/**
 * Data quality thresholds
 */
const QUALITY_THRESHOLDS = {
  // Heart rate valid range
  heartRate: { min: 30, max: 220 },
  // Steps valid range per day
  steps: { min: 0, max: 100000 },
  // Distance valid range per day (meters)
  distance: { min: 0, max: 500000 },
  // Calories valid range per day
  calories: { min: 500, max: 10000 },
  // Sleep valid range per night (seconds)
  sleep: { min: 600, max: 86400 },
  // Weight valid range (kg)
  weight: { min: 20, max: 300 },
  // Blood oxygen valid range
  bloodOxygen: { min: 70, max: 100 },
  // Body temperature valid range (Celsius)
  bodyTemperature: { min: 34, max: 42 }
};

/**
 * Normalization result
 */
export interface NormalizationResult {
  /** Normalized data points */
  dataPoints: ActivityDataPoint[];
  /** Normalized exercise sessions */
  exerciseSessions: ExerciseSession[];
  /** Normalized sleep sessions */
  sleepSessions: SleepSession[];
  /** Data points that failed validation */
  rejected: RejectedDataPoint[];
  /** Normalization statistics */
  stats: NormalizationStats;
}

/**
 * Rejected data point
 */
export interface RejectedDataPoint {
  /** Original data */
  original: Record<string, unknown>;
  /** Reason for rejection */
  reason: string;
  /** Source */
  source: ActivitySource;
}

/**
 * Normalization statistics
 */
export interface NormalizationStats {
  /** Total input records */
  totalInput: number;
  /** Successfully normalized */
  normalized: number;
  /** Rejected records */
  rejected: number;
  /** Duplicate records removed */
  duplicates: number;
  /** Processing time (ms) */
  processingTimeMs: number;
}

/**
 * Deduplication key generator
 */
function generateDedupKey(dataPoint: ActivityDataPoint): string {
  return `${dataPoint.userId}:${dataPoint.dataType}:${dataPoint.timestamp.getTime()}:${dataPoint.value}`;
}

/**
 * Validate data point quality
 */
function validateDataPoint(dataPoint: ActivityDataPoint): { valid: boolean; reason?: string } {
  const { dataType, value, unit } = dataPoint;
  
  switch (dataType) {
    case ActivityDataType.HEART_RATE:
      if (value < QUALITY_THRESHOLDS.heartRate.min || value > QUALITY_THRESHOLDS.heartRate.max) {
        return { valid: false, reason: `Heart rate ${value} bpm outside valid range` };
      }
      break;
    case ActivityDataType.STEPS:
      if (value < QUALITY_THRESHOLDS.steps.min || value > QUALITY_THRESHOLDS.steps.max) {
        return { valid: false, reason: `Steps ${value} outside valid range` };
      }
      break;
    case ActivityDataType.DISTANCE:
      if (value < QUALITY_THRESHOLDS.distance.min || value > QUALITY_THRESHOLDS.distance.max) {
        return { valid: false, reason: `Distance ${value}m outside valid range` };
      }
      break;
    case ActivityDataType.CALORIES_BURNED:
      if (value < QUALITY_THRESHOLDS.calories.min || value > QUALITY_THRESHOLDS.calories.max) {
        return { valid: false, reason: `Calories ${value} outside valid range` };
      }
      break;
    case ActivityDataType.BLOOD_OXYGEN:
      if (value < QUALITY_THRESHOLDS.bloodOxygen.min || value > QUALITY_THRESHOLDS.bloodOxygen.max) {
        return { valid: false, reason: `Blood oxygen ${value}% outside valid range` };
      }
      break;
    case ActivityDataType.BODY_TEMPERATURE:
      if (value < QUALITY_THRESHOLDS.bodyTemperature.min || value > QUALITY_THRESHOLDS.bodyTemperature.max) {
        return { valid: false, reason: `Body temperature ${value}°C outside valid range` };
      }
      break;
    case ActivityDataType.WEIGHT:
      if (value < QUALITY_THRESHOLDS.weight.min || value > QUALITY_THRESHOLDS.weight.max) {
        return { valid: false, reason: `Weight ${value}kg outside valid range` };
      }
      break;
  }
  
  return { valid: true };
}

/**
 * Convert value to standard unit
 */
function convertToStandardUnit(value: number, unit: string): { value: number; unit: string } {
  const conversion = UNIT_CONVERSIONS[unit];
  if (conversion) {
    return {
      value: conversion.toStandard(value),
      unit: conversion.unit
    };
  }
  return { value, unit };
}

/**
 * Activity data normalizer
 */
export class ActivityDataNormalizer {
  /** Seen deduplication keys */
  private seenKeys: Set<string> = new Set();
  
  /**
   * Normalize activity data from multiple sources
   * @param dataPoints - Raw data points
   * @param exerciseSessions - Raw exercise sessions
   * @param sleepSessions - Raw sleep sessions
   * @returns Normalization result
   */
  normalize(
    dataPoints: ActivityDataPoint[],
    exerciseSessions: ExerciseSession[],
    sleepSessions: SleepSession[]
  ): NormalizationResult {
    const startTime = Date.now();
    const rejected: RejectedDataPoint[] = [];
    const normalizedDataPoints: ActivityDataPoint[] = [];
    let duplicates = 0;
    
    // Normalize data points
    for (const dp of dataPoints) {
      // Convert units
      const converted = convertToStandardUnit(dp.value, dp.unit);
      dp.value = converted.value;
      dp.unit = converted.unit;
      
      // Validate
      const validation = validateDataPoint(dp);
      if (!validation.valid) {
        rejected.push({
          original: dp as unknown as Record<string, unknown>,
          reason: validation.reason || 'Unknown validation error',
          source: dp.source
        });
        continue;
      }
      
      // Deduplicate
      const key = generateDedupKey(dp);
      if (this.seenKeys.has(key)) {
        duplicates++;
        continue;
      }
      this.seenKeys.add(key);
      
      normalizedDataPoints.push(dp);
    }
    
    // Normalize exercise sessions
    const normalizedSessions = exerciseSessions.map(session => ({
      ...session,
      // Ensure duration is positive
      durationSeconds: Math.max(0, session.durationSeconds),
      // Ensure calories are positive
      caloriesBurned: session.caloriesBurned ? Math.max(0, session.caloriesBurned) : undefined,
      // Ensure distance is positive
      distanceMeters: session.distanceMeters ? Math.max(0, session.distanceMeters) : undefined,
      // Validate heart rate
      avgHeartRate: session.avgHeartRate && 
        session.avgHeartRate >= QUALITY_THRESHOLDS.heartRate.min && 
        session.avgHeartRate <= QUALITY_THRESHOLDS.heartRate.max
        ? session.avgHeartRate : undefined,
      maxHeartRate: session.maxHeartRate && 
        session.maxHeartRate >= QUALITY_THRESHOLDS.heartRate.min && 
        session.maxHeartRate <= QUALITY_THRESHOLDS.heartRate.max
        ? session.maxHeartRate : undefined
    }));
    
    // Normalize sleep sessions
    const normalizedSleep = sleepSessions.map(session => {
      const totalDuration = session.totalSleepSeconds + session.awakeSeconds;
      
      return {
        ...session,
        // Ensure durations are positive
        totalSleepSeconds: Math.max(0, session.totalSleepSeconds),
        awakeSeconds: Math.max(0, session.awakeSeconds),
        lightSleepSeconds: Math.max(0, session.lightSleepSeconds),
        deepSleepSeconds: Math.max(0, session.deepSleepSeconds),
        remSleepSeconds: Math.max(0, session.remSleepSeconds),
        efficiency: session.efficiency != null
          ? session.efficiency
          : totalDuration > 0
            ? Math.round((session.totalSleepSeconds / totalDuration) * 10000) / 100
            : 0
      };
    });
    
    const processingTimeMs = Date.now() - startTime;
    
    return {
      dataPoints: normalizedDataPoints,
      exerciseSessions: normalizedSessions,
      sleepSessions: normalizedSleep,
      rejected,
      stats: {
        totalInput: dataPoints.length + exerciseSessions.length + sleepSessions.length,
        normalized: normalizedDataPoints.length + normalizedSessions.length + normalizedSleep.length,
        rejected: rejected.length,
        duplicates,
        processingTimeMs
      }
    };
  }
  
  /**
   * Clear deduplication cache
   */
  clearCache(): void {
    this.seenKeys.clear();
  }
  
  /**
   * Get cache size
   */
  getCacheSize(): number {
    return this.seenKeys.size;
  }
}
