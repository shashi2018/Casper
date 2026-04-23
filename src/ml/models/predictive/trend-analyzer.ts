/**
 * Casper Predictive Analytics Engine - Trend Analyzer
 * 
 * Analyzes trends in historical data to detect patterns, seasonality,
 * anomalies, and change points across life domains.
 * 
 * @module @casper/ml/models/predictive/trend-analyzer
 */

import {
  TrendAnalysisResult,
  TrendDirection,
  TrendAnomaly,
  ChangePoint,
  PredictiveModelConfig,
  DEFAULT_PREDICTIVE_CONFIG,
  HistoricalDataPoint
} from './types';

import { DataDomain } from '../../../pipeline/types';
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
 * Trend Analyzer
 * 
 * Detects trends, seasonality, anomalies, and change points in time series data.
 */
export class TrendAnalyzer {
  private readonly config: PredictiveModelConfig;
  private readonly logger: ServiceLogger;
  private readonly analyses: Map<string, TrendAnalysisResult> = new Map();

  /**
   * Create a new trend analyzer
   * 
   * @param config - Model configuration
   * @param logger - Optional logger
   */
  constructor(
    config?: Partial<PredictiveModelConfig>,
    logger?: ServiceLogger
  ) {
    this.config = { ...DEFAULT_PREDICTIVE_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Analyze trends in historical data
   * 
   * @param userId - User identifier
   * @param domain - Domain to analyze
   * @param metricName - Metric to analyze
   * @param historicalData - Historical data points
   * @returns Trend analysis result
   */
  analyzeTrend(
    userId: string,
    domain: DataDomain,
    metricName: string,
    historicalData: HistoricalDataPoint[]
  ): TrendAnalysisResult {
    this.logger.info('Analyzing trend', { userId, domain, metricName });

    // Filter and sort data
    const relevantData = historicalData
      .filter(d => d.domain === domain && d.metricName === metricName)
      .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

    const values = relevantData.map(d => d.value);
    const timestamps = relevantData.map(d => d.timestamp);

    if (values.length < this.config.trendAnalysis.minDataPoints) {
      this.logger.warn('Insufficient data for trend analysis', {
        userId,
        dataPoints: values.length,
        required: this.config.trendAnalysis.minDataPoints
      });
    }

    // Calculate trend
    const { direction, strength, slope, rSquared } = this.calculateTrend(values);

    // Detect seasonality
    const seasonality = this.config.trendAnalysis.enableSeasonalityDetection
      ? this.detectSeasonality(values)
      : { hasSeasonality: false };

    // Detect anomalies
    const anomalies = this.config.trendAnalysis.enableAnomalyDetection
      ? this.detectAnomalies(values, timestamps)
      : [];

    // Detect change points
    const changePoints = this.detectChangePoints(values, timestamps);

    // Calculate predicted value (extrapolation)
    const currentValue = values[values.length - 1] ?? 0;
    const predictedValue = currentValue + slope * 7; // 7-day extrapolation

    const now = new Date();
    const result: TrendAnalysisResult = {
      id: `trend-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId,
      domain,
      metricName,
      period: {
        start: timestamps[0] || now,
        end: timestamps[timestamps.length - 1] || now
      },
      direction,
      strength,
      slope,
      currentValue,
      predictedValue,
      hasSeasonality: seasonality.hasSeasonality,
      seasonalityPeriod: seasonality.period,
      anomalies,
      changePoints,
      rSquared,
      analyzedAt: now
    };

    this.analyses.set(result.id, result);
    return result;
  }

  /**
   * Get stored analyses
   * 
   * @param userId - User identifier
   * @returns Array of analyses
   */
  getAnalyses(userId: string): TrendAnalysisResult[] {
    return Array.from(this.analyses.values()).filter(a => a.userId === userId);
  }

  /**
   * Calculate trend direction and strength
   */
  private calculateTrend(values: number[]): {
    direction: TrendDirection;
    strength: number;
    slope: number;
    rSquared: number;
  } {
    const n = values.length;
    if (n < 2) {
      return { direction: TrendDirection.STABLE, strength: 0, slope: 0, rSquared: 0 };
    }

    // Linear regression
    let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0, sumYY = 0;
    for (let i = 0; i < n; i++) {
      sumX += i;
      sumY += values[i];
      sumXY += i * values[i];
      sumXX += i * i;
      sumYY += values[i] * values[i];
    }

    const denominator = n * sumXX - sumX * sumX;
    const slope = denominator !== 0 ? (n * sumXY - sumX * sumY) / denominator : 0;
    const rSquared = denominator !== 0
      ? Math.pow(n * sumXY - sumX * sumY, 2) / (denominator * (n * sumYY - sumY * sumY) + 0.0001)
      : 0;

    // Normalize slope to -1 to 1 range
    const meanY = sumY / n;
    const normalizedSlope = meanY !== 0 ? slope / Math.abs(meanY) : slope;

    // Classify direction
    const direction = this.classifyTrendDirection(normalizedSlope, rSquared);
    const strength = Math.min(1, Math.abs(normalizedSlope) * 10) * rSquared;

    return { direction, strength, slope, rSquared };
  }

  /**
   * Classify trend direction
   */
  private classifyTrendDirection(normalizedSlope: number, rSquared: number): TrendDirection {
    const absSlope = Math.abs(normalizedSlope);
    const isSignificant = rSquared > 0.3;

    if (!isSignificant) return TrendDirection.STABLE;

    if (normalizedSlope > 0) {
      if (absSlope > 0.1) return TrendDirection.STRONG_UP;
      if (absSlope > 0.05) return TrendDirection.UP;
      return TrendDirection.SLIGHT_UP;
    } else {
      if (absSlope > 0.1) return TrendDirection.STRONG_DOWN;
      if (absSlope > 0.05) return TrendDirection.DOWN;
      return TrendDirection.SLIGHT_DOWN;
    }
  }

  /**
   * Detect seasonality in data
   */
  private detectSeasonality(values: number[]): { hasSeasonality: boolean; period?: number } {
    if (values.length < 14) {
      return { hasSeasonality: false };
    }

    // Simple autocorrelation-based seasonality detection
    const n = values.length;
    const mean = values.reduce((a, b) => a + b, 0) / n;
    const variance = values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0);

    if (variance === 0) return { hasSeasonality: false };

    let bestPeriod = 0;
    let bestCorrelation = 0;

    // Test periods from 3 to n/2
    for (let period = 3; period <= Math.floor(n / 2); period++) {
      let correlation = 0;
      for (let i = 0; i < n - period; i++) {
        correlation += (values[i] - mean) * (values[i + period] - mean);
      }
      correlation /= variance * (n - period);

      if (correlation > bestCorrelation) {
        bestCorrelation = correlation;
        bestPeriod = period;
      }
    }

    const hasSeasonality = bestCorrelation > 0.5;
    return {
      hasSeasonality,
      period: hasSeasonality ? bestPeriod : undefined
    };
  }

  /**
   * Detect anomalies in data
   */
  private detectAnomalies(values: number[], timestamps: Date[]): TrendAnomaly[] {
    const anomalies: TrendAnomaly[] = [];
    const threshold = this.config.trendAnalysis.anomalyThreshold;

    if (values.length < 5) return anomalies;

    // Calculate rolling mean and std dev
    const windowSize = Math.min(7, Math.floor(values.length / 2));
    for (let i = windowSize; i < values.length; i++) {
      const window = values.slice(i - windowSize, i);
      const mean = window.reduce((a, b) => a + b, 0) / window.length;
      const stdDev = Math.sqrt(window.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / window.length);

      if (stdDev === 0) continue;

      const deviation = (values[i] - mean) / stdDev;

      if (Math.abs(deviation) > threshold) {
        const isSpike = deviation > 0;
        anomalies.push({
          timestamp: timestamps[i],
          actualValue: values[i],
          expectedValue: mean,
          deviation: Math.abs(deviation),
          type: isSpike ? 'spike' : 'drop',
          severity: Math.abs(deviation) > threshold * 2 ? 'critical' :
                    Math.abs(deviation) > threshold * 1.5 ? 'high' :
                    Math.abs(deviation) > threshold ? 'medium' : 'low'
        });
      }
    }

    return anomalies;
  }

  /**
   * Detect change points in data
   */
  private detectChangePoints(values: number[], timestamps: Date[]): ChangePoint[] {
    const changePoints: ChangePoint[] = [];

    if (values.length < 10) return changePoints;

    // CUSUM-based change point detection
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const stdDev = Math.sqrt(values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length);

    if (stdDev === 0) return changePoints;

    let positiveSum = 0;
    let negativeSum = 0;
    const threshold = stdDev * 2;

    for (let i = 1; i < values.length; i++) {
      const diff = values[i] - values[i - 1];
      positiveSum = Math.max(0, positiveSum + diff - threshold * 0.1);
      negativeSum = Math.max(0, negativeSum - diff - threshold * 0.1);

      if (positiveSum > threshold || negativeSum > threshold) {
        changePoints.push({
          timestamp: timestamps[i],
          valueBefore: values[i - 1],
          valueAfter: values[i],
          magnitude: Math.abs(values[i] - values[i - 1]),
          confidence: Math.min(1, Math.max(positiveSum, negativeSum) / (threshold * 2))
        });

        positiveSum = 0;
        negativeSum = 0;
      }
    }

    return changePoints;
  }
}

/**
 * Factory function to create trend analyzer
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns TrendAnalyzer instance
 */
export function createTrendAnalyzer(
  config?: Partial<PredictiveModelConfig>,
  logger?: ServiceLogger
): TrendAnalyzer {
  return new TrendAnalyzer(config, logger);
}
