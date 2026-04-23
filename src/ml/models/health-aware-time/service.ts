/**
 * Casper Health-Aware Time Management Model - Service Layer
 * 
 * Unified service that orchestrates circadian optimization, energy prediction,
 * and schedule optimization for health-aware time management.
 * 
 * @module @casper/ml/models/health-aware-time/service
 */

import {
  CircadianProfile,
  Chronotype,
  EnergyPredictionRequest,
  EnergyPredictionResult,
  ScheduleOptimizationRequest,
  OptimizedSchedule,
  HealthAwareTimeSlot,
  HealthMetricsInput,
  HealthAwareTask,
  EnergyLevel,
  CircadianPhase
} from './types';

import {
  HealthAwareTimeModelConfig,
  DEFAULT_HEALTH_AWARE_TIME_CONFIG,
  buildHealthAwareTimeModelConfig,
  validateHealthAwareTimeModelConfig
} from './config';

import { CircadianOptimizer, createCircadianOptimizer } from './circadian-optimizer';
import { EnergyPredictor, createEnergyPredictor } from './energy-predictor';
import { ScheduleOptimizer, createScheduleOptimizer } from './schedule-optimizer';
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
 * Health data point for profile building
 */
interface HealthDataPoint {
  type: string;
  value: number | string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

/**
 * Health-Aware Time Management Service
 * 
 * Main service that orchestrates all health-aware time management components
 * for intelligent scheduling based on health metrics.
 */
export class HealthAwareTimeService {
  private readonly config: HealthAwareTimeModelConfig;
  private readonly logger: ServiceLogger;
  private readonly circadianOptimizer: CircadianOptimizer;
  private readonly energyPredictor: EnergyPredictor;
  private readonly scheduleOptimizer: ScheduleOptimizer;
  private readonly profiles: Map<string, CircadianProfile> = new Map();

  /**
   * Create a new health-aware time service
   * 
   * @param config - Optional configuration
   * @param logger - Optional logger
   */
  constructor(
    config?: Partial<HealthAwareTimeModelConfig>,
    logger?: ServiceLogger
  ) {
    this.config = buildHealthAwareTimeModelConfig(config);
    this.logger = logger || defaultLogger;

    // Validate configuration
    const errors = validateHealthAwareTimeModelConfig(this.config);
    if (errors.length > 0) {
      this.logger.warn('Configuration validation warnings', { errors });
    }

    // Initialize component services
    this.circadianOptimizer = createCircadianOptimizer(this.config, this.logger);
    this.energyPredictor = createEnergyPredictor(this.config, this.logger);
    this.scheduleOptimizer = createScheduleOptimizer(this.config, this.logger);
  }

  /**
   * Build or update user's circadian profile
   * 
   * @param userId - User identifier
   * @param healthData - Historical health data
   * @param knownChronotype - Known chronotype (if available)
   * @returns Circadian profile
   */
  buildCircadianProfile(
    userId: string,
    healthData: HealthDataPoint[],
    knownChronotype?: Chronotype
  ): CircadianProfile {
    this.logger.info('Building circadian profile', { userId, dataPoints: healthData.length });

    const profile = this.circadianOptimizer.buildProfile(userId, healthData, knownChronotype);
    this.profiles.set(userId, profile);

    return profile;
  }

  /**
   * Get user's circadian profile
   * 
   * @param userId - User identifier
   * @returns Circadian profile or undefined
   */
  getCircadianProfile(userId: string): CircadianProfile | undefined {
    return this.profiles.get(userId) || this.circadianOptimizer.getProfile(userId);
  }

  /**
   * Predict energy levels for a time period
   * 
   * @param userId - User identifier
   * @param request - Energy prediction request
   * @param healthMetrics - Current health metrics
   * @returns Energy prediction result
   */
  predictEnergy(
    userId: string,
    request: EnergyPredictionRequest,
    healthMetrics?: HealthMetricsInput
  ): EnergyPredictionResult {
    const profile = this.getProfileOrThrow(userId);

    this.logger.info('Predicting energy levels', {
      userId,
      startTime: request.startTime,
      endTime: request.endTime
    });

    return this.energyPredictor.predictEnergy(request, profile, healthMetrics);
  }

  /**
   * Optimize a schedule for a user
   * 
   * @param userId - User identifier
   * @param request - Schedule optimization request
   * @returns Optimized schedule
   */
  optimizeSchedule(
    userId: string,
    request: ScheduleOptimizationRequest
  ): OptimizedSchedule {
    const profile = this.getProfileOrThrow(userId);

    this.logger.info('Optimizing schedule', {
      userId,
      taskCount: request.tasks.length,
      objective: request.objective
    });

    return this.scheduleOptimizer.optimizeSchedule(request, profile);
  }

  /**
   * Get current energy level for a user
   * 
   * @param userId - User identifier
   * @param time - Time to check (defaults to now)
   * @param healthMetrics - Current health metrics
   * @returns Current energy level and score
   */
  getCurrentEnergy(
    userId: string,
    time?: Date,
    healthMetrics?: HealthMetricsInput
  ): { energyLevel: EnergyLevel; energyScore: number; circadianPhase: CircadianPhase } {
    const profile = this.getProfileOrThrow(userId);
    const checkTime = time || new Date();

    const energyScore = this.circadianOptimizer.getEnergyScore(profile, checkTime, healthMetrics);
    const energyLevel = this.circadianOptimizer.getEnergyLevel(profile, checkTime, healthMetrics);
    const circadianPhase = this.circadianOptimizer.getCircadianPhase(profile, checkTime);

    return { energyLevel, energyScore, circadianPhase };
  }

  /**
   * Get recommended task types for a specific time
   * 
   * @param userId - User identifier
   * @param time - Time to check
   * @param healthMetrics - Current health metrics
   * @returns Recommended and not recommended task types
   */
  getRecommendedTaskTypes(
    userId: string,
    time: Date,
    healthMetrics?: HealthMetricsInput
  ): { recommended: string[]; notRecommended: string[] } {
    const profile = this.getProfileOrThrow(userId);
    const energyScore = this.circadianOptimizer.getEnergyScore(profile, time, healthMetrics);

    const recommended: string[] = [];
    const notRecommended: string[] = [];

    // High energy tasks
    if (energyScore >= 70) {
      recommended.push('deep_work', 'analytical', 'creative');
      notRecommended.push('rest');
    } else if (energyScore >= 50) {
      recommended.push('meetings', 'communication', 'administrative');
    } else if (energyScore >= 30) {
      recommended.push('administrative', 'communication');
      notRecommended.push('deep_work', 'analytical');
    } else {
      recommended.push('rest');
      notRecommended.push('deep_work', 'analytical', 'meetings');
    }

    return { recommended, notRecommended };
  }

  /**
   * Get optimal time for a task type
   * 
   * @param userId - User identifier
   * @param taskType - Type of task
   * @param date - Date to search (defaults to today)
   * @returns Optimal time slot
   */
  getOptimalTimeForTask(
    userId: string,
    taskType: string,
    date?: Date
  ): HealthAwareTimeSlot | null {
    const profile = this.getProfileOrThrow(userId);
    const searchDate = date || new Date();

    let bestSlot: HealthAwareTimeSlot | null = null;
    let bestScore = -1;

    for (let hour = 0; hour < 24; hour++) {
      const time = new Date(searchDate);
      time.setHours(hour, 0, 0, 0);

      const energyScore = this.circadianOptimizer.getEnergyScore(profile, time);
      const circadianPhase = this.circadianOptimizer.getCircadianPhase(profile, time);

      // Score this slot for the task type
      const slotScore = this.scoreSlotForTaskType(energyScore, circadianPhase, taskType);

      if (slotScore > bestScore) {
        bestScore = slotScore;
        bestSlot = {
          id: `optimal-${hour}`,
          startTime: time,
          endTime: new Date(time.getTime() + 60 * 60 * 1000),
          durationMinutes: 60,
          predictedEnergy: this.circadianOptimizer.getEnergyLevel(profile, time),
          energyScore,
          circadianPhase,
          focusQuality: energyScore,
          stressImpact: 100 - energyScore,
          recommendedTaskTypes: [],
          notRecommendedTaskTypes: [],
          confidence: profile.confidence
        };
      }
    }

    return bestSlot;
  }

  /**
   * Add historical energy data for improved predictions
   * 
   * @param userId - User identifier
   * @param data - Historical energy data points
   */
  addHistoricalEnergyData(userId: string, data: Array<{ timestamp: Date; energyScore: number }>): void {
    this.energyPredictor.addHistoricalData(userId, data);
  }

  /**
   * Get service components
   */
  getComponents() {
    return {
      circadianOptimizer: this.circadianOptimizer,
      energyPredictor: this.energyPredictor,
      scheduleOptimizer: this.scheduleOptimizer
    };
  }

  /**
   * Get profile or throw error
   */
  private getProfileOrThrow(userId: string): CircadianProfile {
    const profile = this.getCircadianProfile(userId);
    if (!profile) {
      throw new Error(`No circadian profile found for user: ${userId}. Build profile first using buildCircadianProfile().`);
    }
    return profile;
  }

  /**
   * Score a time slot for a task type
   */
  private scoreSlotForTaskType(energyScore: number, phase: CircadianPhase, taskType: string): number {
    let score = energyScore;

    // Adjust based on task type preferences
    switch (taskType) {
      case 'deep_work':
      case 'analytical':
        // Prefer high energy, peak alertness
        if (phase === CircadianPhase.PEAK_ALERTNESS) score += 20;
        break;
      case 'creative':
        // Prefer moderate energy, recovery phases
        if (phase === CircadianPhase.AFTERNOON_RECOVERY) score += 10;
        break;
      case 'meetings':
        // Prefer moderate to high energy
        if (energyScore >= 50 && energyScore <= 80) score += 10;
        break;
      case 'administrative':
        // Prefer lower energy periods
        if (energyScore < 50) score += 15;
        break;
      case 'rest':
        // Prefer low energy periods
        if (energyScore < 30) score += 20;
        break;
    }

    return score;
  }
}

/**
 * Factory function to create HealthAwareTimeService
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns HealthAwareTimeService instance
 */
export function createHealthAwareTimeService(
  config?: Partial<HealthAwareTimeModelConfig>,
  logger?: ServiceLogger
): HealthAwareTimeService {
  return new HealthAwareTimeService(config, logger);
}
