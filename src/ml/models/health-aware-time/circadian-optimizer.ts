/**
 * Casper Health-Aware Time Management Model - Circadian Rhythm Optimizer
 * 
 * Analyzes user health data to build and optimize circadian rhythm profiles,
 * determining optimal times for different types of activities.
 * 
 * @module @casper/ml/models/health-aware-time/circadian-optimizer
 */

import {
  CircadianPhase,
  Chronotype,
  CircadianProfile,
  HourlyEnergyCurve,
  HealthMetricsInput,
  EnergyLevel
} from './types';

import {
  HealthAwareTimeModelConfig,
  DEFAULT_HEALTH_AWARE_TIME_CONFIG
} from './config';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); },
  debug: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.debug(msg, meta ?? {}); }
};

/**
 * Chronotype energy curve templates (0-23 hours -> energy score 0-100)
 */
const CHRONOTYPE_TEMPLATES: Record<Chronotype, HourlyEnergyCurve> = {
  [Chronotype.EARLY_BIRD]: {
    0: 15, 1: 10, 2: 8, 3: 5, 4: 10, 5: 25, 6: 50, 7: 70,
    8: 85, 9: 95, 10: 90, 11: 85, 12: 75, 13: 70, 14: 72,
    15: 68, 16: 60, 17: 50, 18: 40, 19: 30, 20: 25, 21: 20, 22: 18, 23: 16
  },
  [Chronotype.MORNING]: {
    0: 18, 1: 12, 2: 10, 3: 8, 4: 12, 5: 20, 6: 40, 7: 60,
    8: 78, 9: 88, 10: 92, 11: 88, 12: 78, 13: 72, 14: 75,
    15: 72, 16: 65, 17: 55, 18: 45, 19: 35, 20: 28, 21: 22, 22: 20, 23: 18
  },
  [Chronotype.INTERMEDIATE]: {
    0: 20, 1: 15, 2: 12, 3: 10, 4: 12, 5: 18, 6: 30, 7: 50,
    8: 68, 9: 78, 10: 85, 11: 88, 12: 80, 13: 75, 14: 78,
    15: 80, 16: 75, 17: 65, 18: 55, 19: 45, 20: 35, 21: 28, 22: 25, 23: 22
  },
  [Chronotype.EVENING]: {
    0: 25, 1: 20, 2: 15, 3: 12, 4: 10, 5: 12, 6: 20, 7: 35,
    8: 50, 9: 62, 10: 72, 11: 78, 12: 75, 13: 72, 14: 78,
    15: 82, 16: 85, 17: 88, 18: 85, 19: 80, 20: 70, 21: 55, 22: 40, 23: 30
  },
  [Chronotype.NIGHT_OWL]: {
    0: 35, 1: 30, 2: 25, 3: 20, 4: 15, 5: 12, 6: 15, 7: 22,
    8: 35, 9: 48, 10: 58, 11: 65, 12: 68, 13: 70, 14: 75,
    15: 80, 16: 85, 17: 90, 18: 92, 19: 88, 20: 80, 21: 68, 22: 55, 23: 42
  }
};

/**
 * Circadian phase time ranges for each chronotype
 */
const PHASE_TIME_RANGES: Record<Chronotype, Record<CircadianPhase, { start: number; end: number }>> = {
  [Chronotype.EARLY_BIRD]: {
    [CircadianPhase.DEEP_SLEEP]: { start: 2, end: 5 },
    [CircadianPhase.LIGHT_SLEEP]: { start: 5, end: 6 },
    [CircadianPhase.MORNING_RISE]: { start: 6, end: 8 },
    [CircadianPhase.PEAK_ALERTNESS]: { start: 8, end: 12 },
    [CircadianPhase.POST_LUNCH_DIP]: { start: 12, end: 14 },
    [CircadianPhase.AFTERNOON_RECOVERY]: { start: 14, end: 17 },
    [CircadianPhase.EVENING_WIND_DOWN]: { start: 17, end: 20 },
    [CircadianPhase.PRE_SLEEP]: { start: 20, end: 2 }
  },
  [Chronotype.MORNING]: {
    [CircadianPhase.DEEP_SLEEP]: { start: 2, end: 5 },
    [CircadianPhase.LIGHT_SLEEP]: { start: 5, end: 6 },
    [CircadianPhase.MORNING_RISE]: { start: 6, end: 8 },
    [CircadianPhase.PEAK_ALERTNESS]: { start: 8, end: 12 },
    [CircadianPhase.POST_LUNCH_DIP]: { start: 12, end: 14 },
    [CircadianPhase.AFTERNOON_RECOVERY]: { start: 14, end: 17 },
    [CircadianPhase.EVENING_WIND_DOWN]: { start: 17, end: 21 },
    [CircadianPhase.PRE_SLEEP]: { start: 21, end: 2 }
  },
  [Chronotype.INTERMEDIATE]: {
    [CircadianPhase.DEEP_SLEEP]: { start: 2, end: 5 },
    [CircadianPhase.LIGHT_SLEEP]: { start: 5, end: 7 },
    [CircadianPhase.MORNING_RISE]: { start: 7, end: 9 },
    [CircadianPhase.PEAK_ALERTNESS]: { start: 9, end: 12 },
    [CircadianPhase.POST_LUNCH_DIP]: { start: 12, end: 14 },
    [CircadianPhase.AFTERNOON_RECOVERY]: { start: 14, end: 17 },
    [CircadianPhase.EVENING_WIND_DOWN]: { start: 17, end: 21 },
    [CircadianPhase.PRE_SLEEP]: { start: 21, end: 2 }
  },
  [Chronotype.EVENING]: {
    [CircadianPhase.DEEP_SLEEP]: { start: 3, end: 6 },
    [CircadianPhase.LIGHT_SLEEP]: { start: 6, end: 8 },
    [CircadianPhase.MORNING_RISE]: { start: 8, end: 10 },
    [CircadianPhase.PEAK_ALERTNESS]: { start: 14, end: 18 },
    [CircadianPhase.POST_LUNCH_DIP]: { start: 12, end: 14 },
    [CircadianPhase.AFTERNOON_RECOVERY]: { start: 10, end: 12 },
    [CircadianPhase.EVENING_WIND_DOWN]: { start: 18, end: 22 },
    [CircadianPhase.PRE_SLEEP]: { start: 22, end: 3 }
  },
  [Chronotype.NIGHT_OWL]: {
    [CircadianPhase.DEEP_SLEEP]: { start: 4, end: 7 },
    [CircadianPhase.LIGHT_SLEEP]: { start: 7, end: 9 },
    [CircadianPhase.MORNING_RISE]: { start: 9, end: 11 },
    [CircadianPhase.PEAK_ALERTNESS]: { start: 16, end: 20 },
    [CircadianPhase.POST_LUNCH_DIP]: { start: 13, end: 15 },
    [CircadianPhase.AFTERNOON_RECOVERY]: { start: 11, end: 13 },
    [CircadianPhase.EVENING_WIND_DOWN]: { start: 20, end: 23 },
    [CircadianPhase.PRE_SLEEP]: { start: 23, end: 4 }
  }
};

/**
 * Circadian Rhythm Optimizer
 * 
 * Builds and optimizes circadian rhythm profiles based on health data,
 * determines optimal activity times based on circadian phases.
 */
export class CircadianOptimizer {
  private readonly config: HealthAwareTimeModelConfig;
  private readonly logger: ServiceLogger;
  private readonly profiles: Map<string, CircadianProfile> = new Map();

  /**
   * Create a new circadian optimizer
   * 
   * @param config - Model configuration
   * @param logger - Optional logger
   */
  constructor(
    config?: Partial<HealthAwareTimeModelConfig>,
    logger?: ServiceLogger
  ) {
    this.config = { ...DEFAULT_HEALTH_AWARE_TIME_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Build or update a user's circadian profile
   * 
   * @param userId - User identifier
   * @param healthData - Historical health data points
   * @param existingChronotype - Known chronotype (if available)
   * @returns Updated circadian profile
   */
  buildProfile(
    userId: string,
    healthData: HealthDataPoint[],
    existingChronotype?: Chronotype
  ): CircadianProfile {
    this.logger.info('Building circadian profile', { userId, dataPoints: healthData.length });

    // Determine chronotype
    const chronotype = existingChronotype || this.detectChronotype(healthData) || this.config.circadian.defaultChronotype;

    // Get base template
    const baseCurve = CHRONOTYPE_TEMPLATES[chronotype];

    // Adjust based on actual health data
    const adjustedCurve = this.adjustEnergyCurve(baseCurve, healthData);

    // Calculate profile metrics
    const peakHour = this.findPeakHour(adjustedCurve);
    const lowestHour = this.findLowestHour(adjustedCurve);
    const optimalTimes = this.calculateOptimalTimes(chronotype);

    const profile: CircadianProfile = {
      userId,
      chronotype,
      peakAlertnessHour: peakHour,
      lowestEnergyHour: lowestHour,
      optimalSleepTime: optimalTimes.sleepTime,
      optimalWakeTime: optimalTimes.wakeTime,
      rhythmCurve: adjustedCurve,
      confidence: this.calculateProfileConfidence(healthData),
      updatedAt: new Date(),
      dataPointCount: healthData.length
    };

    this.profiles.set(userId, profile);
    this.logger.info('Circadian profile built', { userId, chronotype, confidence: profile.confidence });

    return profile;
  }

  /**
   * Get user's circadian profile
   * 
   * @param userId - User identifier
   * @returns Circadian profile or undefined
   */
  getProfile(userId: string): CircadianProfile | undefined {
    return this.profiles.get(userId);
  }

  /**
   * Get circadian phase for a specific time
   * 
   * @param profile - User's circadian profile
   * @param time - Time to check
   * @returns Circadian phase
   */
  getCircadianPhase(profile: CircadianProfile, time: Date): CircadianPhase {
    const hour = time.getHours();
    const phaseRanges = PHASE_TIME_RANGES[profile.chronotype];

    for (const [phase, range] of Object.entries(phaseRanges)) {
      if (this.isHourInRange(hour, range)) {
        return phase as CircadianPhase;
      }
    }

    return CircadianPhase.AFTERNOON_RECOVERY;
  }

  /**
   * Get predicted energy score for a specific time
   * 
   * @param profile - User's circadian profile
   * @param time - Time to check
   * @param healthMetrics - Current health metrics (optional adjustment)
   * @returns Energy score (0-100)
   */
  getEnergyScore(
    profile: CircadianProfile,
    time: Date,
    healthMetrics?: HealthMetricsInput
  ): number {
    const hour = time.getHours();
    let baseScore = profile.rhythmCurve[hour] ?? 50;

    // Adjust based on current health metrics
    if (healthMetrics) {
      baseScore = this.adjustForHealthMetrics(baseScore, healthMetrics);
    }

    return Math.max(0, Math.min(100, Math.round(baseScore)));
  }

  /**
   * Get energy level classification for a specific time
   * 
   * @param profile - User's circadian profile
   * @param time - Time to check
   * @param healthMetrics - Current health metrics
   * @returns Energy level classification
   */
  getEnergyLevel(
    profile: CircadianProfile,
    time: Date,
    healthMetrics?: HealthMetricsInput
  ): EnergyLevel {
    const score = this.getEnergyScore(profile, time, healthMetrics);
    return this.classifyEnergyLevel(score);
  }

  /**
   * Get full day energy curve
   * 
   * @param profile - User's circadian profile
   * @param healthMetrics - Current health metrics
   * @returns Hourly energy curve
   */
  getDayEnergyCurve(
    profile: CircadianProfile,
    healthMetrics?: HealthMetricsInput
  ): HourlyEnergyCurve {
    const curve: HourlyEnergyCurve = {};

    for (let hour = 0; hour < 24; hour++) {
      const time = new Date();
      time.setHours(hour, 0, 0, 0);
      curve[hour] = this.getEnergyScore(profile, time, healthMetrics);
    }

    return curve;
  }

  /**
   * Detect chronotype from health data patterns
   * 
   * @param healthData - Historical health data
   * @returns Detected chronotype or undefined
   */
  private detectChronotype(healthData: HealthDataPoint[]): Chronotype | undefined {
    if (healthData.length < this.config.circadian.minDataHours) {
      return undefined;
    }

    // Analyze sleep/wake patterns
    const sleepTimes = healthData
      .filter(d => d.type === 'sleep_start')
      .map(d => new Date(d.timestamp).getHours());

    const wakeTimes = healthData
      .filter(d => d.type === 'wake_time')
      .map(d => new Date(d.timestamp).getHours());

    if (sleepTimes.length === 0 || wakeTimes.length === 0) {
      return undefined;
    }

    const avgSleepTime = sleepTimes.reduce((a, b) => a + b, 0) / sleepTimes.length;
    const avgWakeTime = wakeTimes.reduce((a, b) => a + b, 0) / wakeTimes.length;

    // Classify based on sleep/wake times
    if (avgSleepTime < 22 && avgWakeTime < 7) {
      return Chronotype.EARLY_BIRD;
    } else if (avgSleepTime < 23 && avgWakeTime < 8) {
      return Chronotype.MORNING;
    } else if (avgSleepTime < 0 && avgWakeTime > 8) {
      return Chronotype.EVENING;
    } else if (avgSleepTime > 0 && avgWakeTime > 9) {
      return Chronotype.NIGHT_OWL;
    }

    return Chronotype.INTERMEDIATE;
  }

  /**
   * Adjust base energy curve based on actual health data
   */
  private adjustEnergyCurve(baseCurve: HourlyEnergyCurve, healthData: HealthDataPoint[]): HourlyEnergyCurve {
    const adjusted: HourlyEnergyCurve = { ...baseCurve };

    // Group energy readings by hour
    const hourlyReadings: Record<number, number[]> = {};
    
    for (const data of healthData) {
      if (data.type === 'energy_level' && typeof data.value === 'number') {
        const hour = new Date(data.timestamp).getHours();
        if (!hourlyReadings[hour]) {
          hourlyReadings[hour] = [];
        }
        hourlyReadings[hour].push(data.value);
      }
    }

    // Adjust curve based on actual readings
    for (const [hourStr, readings] of Object.entries(hourlyReadings)) {
      const hour = parseInt(hourStr, 10);
      const avgReading = readings.reduce((a, b) => a + b, 0) / readings.length;
      const baseValue = adjusted[hour] ?? 50;

      // Blend base template with actual data (weight actual data more with more samples)
      const weight = Math.min(0.7, readings.length / 20);
      adjusted[hour] = Math.round(baseValue * (1 - weight) + avgReading * weight);
    }

    // Smooth the curve
    return this.smoothCurve(adjusted);
  }

  /**
   * Smooth energy curve using moving average
   */
  private smoothCurve(curve: HourlyEnergyCurve): HourlyEnergyCurve {
    const smoothed: HourlyEnergyCurve = {};

    for (let hour = 0; hour < 24; hour++) {
      const prev = curve[(hour - 1 + 24) % 24] ?? 50;
      const current = curve[hour] ?? 50;
      const next = curve[(hour + 1) % 24] ?? 50;

      smoothed[hour] = Math.round(prev * 0.25 + current * 0.5 + next * 0.25);
    }

    return smoothed;
  }

  /**
   * Find peak energy hour
   */
  private findPeakHour(curve: HourlyEnergyCurve): number {
    let peakHour = 9;
    let peakValue = 0;

    for (let hour = 0; hour < 24; hour++) {
      const value = curve[hour] ?? 0;
      if (value > peakValue) {
        peakValue = value;
        peakHour = hour;
      }
    }

    return peakHour;
  }

  /**
   * Find lowest energy hour
   */
  private findLowestHour(curve: HourlyEnergyCurve): number {
    let lowestHour = 3;
    let lowestValue = 100;

    for (let hour = 0; hour < 24; hour++) {
      const value = curve[hour] ?? 100;
      if (value < lowestValue) {
        lowestValue = value;
        lowestHour = hour;
      }
    }

    return lowestHour;
  }

  /**
   * Calculate optimal sleep and wake times for chronotype
   */
  private calculateOptimalTimes(chronotype: Chronotype): { sleepTime: string; wakeTime: string } {
    const times: Record<Chronotype, { sleepTime: string; wakeTime: string }> = {
      [Chronotype.EARLY_BIRD]: { sleepTime: '21:00', wakeTime: '05:30' },
      [Chronotype.MORNING]: { sleepTime: '22:00', wakeTime: '06:00' },
      [Chronotype.INTERMEDIATE]: { sleepTime: '22:30', wakeTime: '06:30' },
      [Chronotype.EVENING]: { sleepTime: '23:30', wakeTime: '07:30' },
      [Chronotype.NIGHT_OWL]: { sleepTime: '00:30', wakeTime: '08:30' }
    };

    return times[chronotype];
  }

  /**
   * Calculate profile confidence based on data quantity and quality
   */
  private calculateProfileConfidence(healthData: HealthDataPoint[]): number {
    const dataHours = healthData.length;
    const minRequired = this.config.circadian.minDataHours;

    // Base confidence on data quantity
    let confidence = Math.min(1, dataHours / (minRequired * 2));

    // Boost if we have diverse data types
    const uniqueTypes = new Set(healthData.map(d => d.type)).size;
    confidence *= Math.min(1, uniqueTypes / 3);

    return Math.round(confidence * 100) / 100;
  }

  /**
   * Adjust energy score based on current health metrics
   */
  private adjustForHealthMetrics(baseScore: number, metrics: HealthMetricsInput): number {
    let adjusted = baseScore;

    // Sleep quality impact
    if (metrics.sleepQuality !== undefined) {
      const sleepImpact = (metrics.sleepQuality - 50) * 0.3;
      adjusted += sleepImpact;
    }

    // Sleep duration impact
    if (metrics.sleepDuration !== undefined) {
      const durationImpact = (metrics.sleepDuration - 7) * 5;
      adjusted += durationImpact;
    }

    // Stress impact
    if (metrics.stressLevel !== undefined) {
      const stressImpact = (50 - metrics.stressLevel) * 0.2;
      adjusted += stressImpact;
    }

    // Current energy impact
    if (metrics.currentEnergy !== undefined) {
      const currentImpact = (metrics.currentEnergy - 50) * 0.4;
      adjusted += currentImpact;
    }

    // HRV impact (higher is generally better)
    if (metrics.hrv !== undefined) {
      const hrvImpact = (metrics.hrv - 50) * 0.15;
      adjusted += hrvImpact;
    }

    return Math.max(0, Math.min(100, adjusted));
  }

  /**
   * Classify energy score into energy level
   */
  private classifyEnergyLevel(score: number): EnergyLevel {
    if (score >= 85) return EnergyLevel.PEAK;
    if (score >= 70) return EnergyLevel.HIGH;
    if (score >= 50) return EnergyLevel.MODERATE;
    if (score >= 30) return EnergyLevel.LOW;
    return EnergyLevel.VERY_LOW;
  }

  /**
   * Check if hour is within range (handling wrap-around midnight)
   */
  private isHourInRange(hour: number, range: { start: number; end: number }): boolean {
    if (range.start < range.end) {
      return hour >= range.start && hour < range.end;
    }
    // Wrap-around midnight
    return hour >= range.start || hour < range.end;
  }
}

/**
 * Health data point interface for circadian analysis
 */
interface HealthDataPoint {
  type: string;
  value: number | string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

/**
 * Factory function to create circadian optimizer
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns CircadianOptimizer instance
 */
export function createCircadianOptimizer(
  config?: Partial<HealthAwareTimeModelConfig>,
  logger?: ServiceLogger
): CircadianOptimizer {
  return new CircadianOptimizer(config, logger);
}
