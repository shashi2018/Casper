/**
 * Casper Health-Aware Time Management Model - Energy Predictor
 * 
 * Predicts user energy levels throughout the day based on circadian rhythms,
 * health metrics, and historical patterns.
 * 
 * @module @casper/ml/models/health-aware-time/energy-predictor
 */

import {
  EnergyLevel,
  EnergyPredictionRequest,
  EnergyPredictionResult,
  HourlyEnergyPrediction,
  EnergyConfidenceInterval,
  EnergyFactor,
  CircadianProfile,
  HealthMetricsInput,
  CircadianPhase
} from './types';

import {
  HealthAwareTimeModelConfig,
  DEFAULT_HEALTH_AWARE_TIME_CONFIG
} from './config';

import { CircadianOptimizer, createCircadianOptimizer } from './circadian-optimizer';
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
 * Historical energy data point
 */
interface HistoricalEnergyData {
  timestamp: Date;
  energyScore: number;
  sleepQuality?: number;
  stressLevel?: number;
  activityLevel?: number;
}

/**
 * Energy Predictor
 * 
 * Predicts energy levels using circadian profiles, health metrics,
 * and historical patterns with confidence intervals.
 */
export class EnergyPredictor {
  private readonly config: HealthAwareTimeModelConfig;
  private readonly logger: ServiceLogger;
  private readonly circadianOptimizer: CircadianOptimizer;
  private readonly historicalData: Map<string, HistoricalEnergyData[]> = new Map();

  /**
   * Create a new energy predictor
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
    this.circadianOptimizer = createCircadianOptimizer(config, logger);
  }

  /**
   * Predict energy levels for a time period
   * 
   * @param request - Energy prediction request
   * @param profile - User's circadian profile
   * @param healthMetrics - Current health metrics
   * @returns Energy prediction result
   */
  predictEnergy(
    request: EnergyPredictionRequest,
    profile: CircadianProfile,
    healthMetrics?: HealthMetricsInput
  ): EnergyPredictionResult {
    this.logger.info('Predicting energy levels', {
      userId: request.userId,
      startTime: request.startTime,
      endTime: request.endTime
    });

    const hourlyPredictions: HourlyEnergyPrediction[] = [];
    const confidenceIntervals: EnergyConfidenceInterval[] = [];

    const startHour = request.startTime.getHours();
    const endHour = request.endTime.getHours();
    const hoursToPredict = this.calculateHoursDiff(request.startTime, request.endTime);

    for (let i = 0; i < hoursToPredict; i++) {
      const hourTime = new Date(request.startTime.getTime() + i * 60 * 60 * 1000);
      const hour = hourTime.getHours();

      // Get base circadian energy score
      let energyScore = this.circadianOptimizer.getEnergyScore(profile, hourTime, healthMetrics);

      // Adjust based on historical patterns
      const historicalAdjustment = this.getHistoricalAdjustment(request.userId, hour);
      energyScore = Math.max(0, Math.min(100, energyScore + historicalAdjustment));

      // Apply decay factor for predictions further in the future
      const decayFactor = Math.pow(this.config.energyPrediction.historicalDataDecay, i);
      const confidence = Math.max(0.3, decayFactor);

      // Get circadian phase
      const circadianPhase = this.circadianOptimizer.getCircadianPhase(profile, hourTime);

      // Classify energy level
      const energyLevel = this.classifyEnergyLevel(energyScore);

      // Generate contributing factors
      const factors = this.generateEnergyFactors(energyScore, healthMetrics, circadianPhase, hour);

      const hourlyPrediction: HourlyEnergyPrediction = {
        hour: hourTime,
        energyScore: Math.round(energyScore),
        energyLevel,
        circadianPhase,
        factors
      };

      hourlyPredictions.push(hourlyPrediction);

      // Calculate confidence intervals if requested
      if (request.includeConfidenceIntervals) {
        const uncertainty = (1 - confidence) * 30;
        confidenceIntervals.push({
          hour: hourTime,
          lowerBound: Math.max(0, Math.round(energyScore - uncertainty)),
          predicted: Math.round(energyScore),
          upperBound: Math.min(100, Math.round(energyScore + uncertainty))
        });
      }
    }

    // Calculate summary metrics
    const averageEnergy = hourlyPredictions.reduce((sum, p) => sum + p.energyScore, 0) / hourlyPredictions.length;
    const peakPrediction = hourlyPredictions.reduce((max, p) => p.energyScore > max.energyScore ? p : max, hourlyPredictions[0]);
    const lowestPrediction = hourlyPredictions.reduce((min, p) => p.energyScore < min.energyScore ? p : min, hourlyPredictions[0]);

    // Determine trend
    const firstHalf = hourlyPredictions.slice(0, Math.floor(hourlyPredictions.length / 2));
    const secondHalf = hourlyPredictions.slice(Math.floor(hourlyPredictions.length / 2));
    const firstAvg = firstHalf.reduce((sum, p) => sum + p.energyScore, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((sum, p) => sum + p.energyScore, 0) / secondHalf.length;
    const trend = secondAvg > firstAvg + 5 ? 'increasing' : secondAvg < firstAvg - 5 ? 'decreasing' : 'stable';

    const result: EnergyPredictionResult = {
      userId: request.userId,
      period: {
        start: request.startTime,
        end: request.endTime
      },
      hourlyPredictions,
      trend,
      averageEnergy: Math.round(averageEnergy),
      peakEnergyTime: peakPrediction.hour,
      lowestEnergyTime: lowestPrediction.hour,
      confidenceIntervals: request.includeConfidenceIntervals ? confidenceIntervals : undefined,
      generatedAt: new Date(),
      modelVersion: '1.0.0'
    };

    this.logger.info('Energy prediction completed', {
      userId: request.userId,
      averageEnergy: result.averageEnergy,
      trend: result.trend
    });

    return result;
  }

  /**
   * Add historical energy data for a user
   * 
   * @param userId - User identifier
   * @param data - Historical energy data points
   */
  addHistoricalData(userId: string, data: HistoricalEnergyData[]): void {
    const existing = this.historicalData.get(userId) || [];
    this.historicalData.set(userId, [...existing, ...data]);
    this.logger.debug('Added historical energy data', { userId, count: data.length });
  }

  /**
   * Get circadian optimizer instance
   */
  getCircadianOptimizer(): CircadianOptimizer {
    return this.circadianOptimizer;
  }

  /**
   * Calculate hours difference between two dates
   */
  private calculateHoursDiff(start: Date, end: Date): number {
    const diffMs = end.getTime() - start.getTime();
    return Math.max(1, Math.ceil(diffMs / (60 * 60 * 1000)));
  }

  /**
   * Get adjustment based on historical patterns for a specific hour
   */
  private getHistoricalAdjustment(userId: string, hour: number): number {
    const userData = this.historicalData.get(userId) || [];
    if (userData.length === 0) return 0;

    // Filter data for this hour
    const hourData = userData.filter(d => d.timestamp.getHours() === hour);
    if (hourData.length === 0) return 0;

    // Calculate average deviation from expected (50)
    const avgDeviation = hourData.reduce((sum, d) => sum + (d.energyScore - 50), 0) / hourData.length;

    // Weight by data recency and quantity
    const weight = Math.min(0.3, hourData.length / 50);
    return avgDeviation * weight;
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
   * Generate energy contributing factors
   */
  private generateEnergyFactors(
    energyScore: number,
    healthMetrics: HealthMetricsInput | undefined,
    circadianPhase: CircadianPhase,
    hour: number
  ): EnergyFactor[] {
    const factors: EnergyFactor[] = [];

    // Circadian factor
    factors.push({
      name: 'Circadian Rhythm',
      type: 'circadian',
      impact: energyScore - 50,
      description: `Current circadian phase: ${circadianPhase.replace('_', ' ')}`
    });

    // Sleep factor
    if (healthMetrics?.sleepQuality !== undefined) {
      const sleepImpact = (healthMetrics.sleepQuality - 50) * 0.4;
      factors.push({
        name: 'Sleep Quality',
        type: 'sleep',
        impact: Math.round(sleepImpact),
        description: `Sleep quality: ${healthMetrics.sleepQuality}%`
      });
    }

    // Stress factor
    if (healthMetrics?.stressLevel !== undefined) {
      const stressImpact = (50 - healthMetrics.stressLevel) * 0.3;
      factors.push({
        name: 'Stress Level',
        type: 'stress',
        impact: Math.round(stressImpact),
        description: `Stress level: ${healthMetrics.stressLevel}%`
      });
    }

    // Activity factor
    if (healthMetrics?.activityLevel !== undefined) {
      const activityImpact = Math.min(20, (healthMetrics.activityLevel / 1000) * 5);
      factors.push({
        name: 'Physical Activity',
        type: 'activity',
        impact: Math.round(activityImpact),
        description: `Activity level: ${healthMetrics.activityLevel} steps`
      });
    }

    // Time of day factor
    const timeOfDayImpact = this.getTimeOfDayImpact(hour);
    if (timeOfDayImpact !== 0) {
      factors.push({
        name: 'Time of Day',
        type: 'circadian',
        impact: timeOfDayImpact,
        description: `Typical energy pattern for ${hour}:00`
      });
    }

    return factors;
  }

  /**
   * Get time of day impact
   */
  private getTimeOfDayImpact(hour: number): number {
    // Post-lunch dip
    if (hour >= 13 && hour <= 15) {
      return -10;
    }
    // Morning boost
    if (hour >= 9 && hour <= 11) {
      return 10;
    }
    // Evening wind-down
    if (hour >= 20) {
      return -15;
    }
    return 0;
  }
}

/**
 * Factory function to create energy predictor
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns EnergyPredictor instance
 */
export function createEnergyPredictor(
  config?: Partial<HealthAwareTimeModelConfig>,
  logger?: ServiceLogger
): EnergyPredictor {
  return new EnergyPredictor(config, logger);
}
