/**
 * Casper Predictive Analytics Engine - Life Outcome Predictor
 * 
 * Predicts future life outcomes across health, financial, travel, and news domains
 * using ensemble models, time series analysis, and Monte Carlo simulation.
 * 
 * @module @casper/ml/models/predictive/life-outcome-predictor
 */

import {
  LifeOutcomePrediction,
  PredictedValue,
  ConfidenceInterval,
  PredictionFactor,
  PredictionModelType,
  PredictionHorizon,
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
 * Horizon to days mapping
 */
const HORIZON_DAYS: Record<PredictionHorizon, number> = {
  [PredictionHorizon.SHORT_TERM]: 7,
  [PredictionHorizon.MEDIUM_TERM]: 30,
  [PredictionHorizon.LONG_TERM]: 180,
  [PredictionHorizon.EXTENDED]: 365
};

/**
 * Life Outcome Predictor
 * 
 * Predicts future outcomes using multiple model types and ensemble methods.
 */
export class LifeOutcomePredictor {
  private readonly config: PredictiveModelConfig;
  private readonly logger: ServiceLogger;
  private readonly predictions: Map<string, LifeOutcomePrediction> = new Map();

  /**
   * Create a new life outcome predictor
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
   * Predict life outcomes for a user
   * 
   * @param userId - User identifier
   * @param domain - Domain to predict
   * @param metricName - Metric to predict
   * @param horizon - Prediction horizon
   * @param historicalData - Historical data points
   * @returns Life outcome prediction
   */
  predictOutcome(
    userId: string,
    domain: DataDomain,
    metricName: string,
    horizon: PredictionHorizon,
    historicalData: HistoricalDataPoint[]
  ): LifeOutcomePrediction {
    this.logger.info('Predicting life outcome', {
      userId,
      domain,
      metricName,
      horizon
    });

    // Filter data for this domain and metric
    const relevantData = historicalData.filter(
      d => d.domain === domain && d.metricName === metricName
    );

    if (relevantData.length < this.config.lifeOutcomePrediction.minDataPoints) {
      this.logger.warn('Insufficient data for prediction', {
        userId,
        dataPoints: relevantData.length,
        required: this.config.lifeOutcomePrediction.minDataPoints
      });
    }

    // Extract values
    const values = relevantData
      .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime())
      .map(d => d.value);

    const daysToPredict = HORIZON_DAYS[horizon];
    const predictedValues = this.generatePredictions(values, daysToPredict);
    const confidenceIntervals = this.generateConfidenceIntervals(predictedValues, values);
    const influencingFactors = this.generateInfluencingFactors(domain, metricName, values);

    const now = new Date();
    const prediction: LifeOutcomePrediction = {
      id: `pred-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId,
      domain,
      metricName,
      horizon,
      timeRange: {
        start: now,
        end: new Date(now.getTime() + daysToPredict * 24 * 60 * 60 * 1000)
      },
      predictedValues,
      confidenceIntervals,
      confidence: this.calculatePredictionConfidence(values, predictedValues),
      modelType: this.config.lifeOutcomePrediction.defaultModelType,
      modelVersion: '1.0.0',
      influencingFactors,
      generatedAt: now,
      validUntil: new Date(now.getTime() + daysToPredict * 24 * 60 * 60 * 1000)
    };

    this.predictions.set(prediction.id, prediction);

    return prediction;
  }

  /**
   * Get stored predictions
   * 
   * @param userId - User identifier
   * @returns Array of predictions
   */
  getPredictions(userId: string): LifeOutcomePrediction[] {
    return Array.from(this.predictions.values()).filter(p => p.userId === userId);
  }

  /**
   * Generate predictions using ensemble methods
   */
  private generatePredictions(historicalValues: number[], daysToPredict: number): PredictedValue[] {
    if (historicalValues.length === 0) {
      return [];
    }

    const now = new Date();
    const predictions: PredictedValue[] = [];

    // Get predictions from different models
    const linearPred = this.linearRegressionPredict(historicalValues, daysToPredict);
    const expSmoothPred = this.exponentialSmoothingPredict(historicalValues, daysToPredict);
    const monteCarloPred = this.config.lifeOutcomePrediction.enableMonteCarlo
      ? this.monteCarloPredict(historicalValues, daysToPredict)
      : linearPred;

    // Ensemble: weighted average of models
    for (let i = 0; i < daysToPredict; i++) {
      const linearVal = linearPred[i]?.value ?? historicalValues[historicalValues.length - 1];
      const expVal = expSmoothPred[i]?.value ?? historicalValues[historicalValues.length - 1];
      const mcVal = monteCarloPred[i]?.value ?? linearVal;

      // Weight: linear 30%, exp smoothing 40%, monte carlo 30%
      const ensembleValue = linearVal * 0.3 + expVal * 0.4 + mcVal * 0.3;

      const predDate = new Date(now.getTime() + (i + 1) * 24 * 60 * 60 * 1000);
      predictions.push({
        timestamp: predDate,
        value: Math.round(ensembleValue * 100) / 100
      });
    }

    return predictions;
  }

  /**
   * Linear regression prediction
   */
  private linearRegressionPredict(values: number[], daysToPredict: number): PredictedValue[] {
    const n = values.length;
    if (n < 2) {
      return values.map((v, i) => ({
        timestamp: new Date(Date.now() + i * 24 * 60 * 60 * 1000),
        value: v
      }));
    }

    // Calculate linear regression
    let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
    for (let i = 0; i < n; i++) {
      sumX += i;
      sumY += values[i];
      sumXY += i * values[i];
      sumXX += i * i;
    }

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    const now = new Date();
    const predictions: PredictedValue[] = [];

    for (let i = 0; i < daysToPredict; i++) {
      const predValue = intercept + slope * (n + i);
      const predDate = new Date(now.getTime() + (i + 1) * 24 * 60 * 60 * 1000);
      predictions.push({
        timestamp: predDate,
        value: Math.round(predValue * 100) / 100
      });
    }

    return predictions;
  }

  /**
   * Exponential smoothing prediction
   */
  private exponentialSmoothingPredict(values: number[], daysToPredict: number): PredictedValue[] {
    if (values.length === 0) return [];

    const alpha = 0.3; // Smoothing factor
    let smoothed = values[0];

    for (let i = 1; i < values.length; i++) {
      smoothed = alpha * values[i] + (1 - alpha) * smoothed;
    }

    const now = new Date();
    const predictions: PredictedValue[] = [];

    for (let i = 0; i < daysToPredict; i++) {
      const predDate = new Date(now.getTime() + (i + 1) * 24 * 60 * 60 * 1000);
      predictions.push({
        timestamp: predDate,
        value: Math.round(smoothed * 100) / 100
      });
    }

    return predictions;
  }

  /**
   * Monte Carlo simulation prediction
   */
  private monteCarloPredict(values: number[], daysToPredict: number): PredictedValue[] {
    const simulations = this.config.lifeOutcomePrediction.monteCarloSimulations;
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const stdDev = Math.sqrt(values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length);

    const now = new Date();
    const predictions: PredictedValue[] = [];

    for (let i = 0; i < daysToPredict; i++) {
      let simSum = 0;

      for (let s = 0; s < simulations; s++) {
        // Box-Muller transform for normal distribution
        const u1 = Math.random();
        const u2 = Math.random();
        const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
        simSum += mean + z * stdDev;
      }

      const avgValue = simSum / simulations;
      const predDate = new Date(now.getTime() + (i + 1) * 24 * 60 * 60 * 1000);
      predictions.push({
        timestamp: predDate,
        value: Math.round(avgValue * 100) / 100
      });
    }

    return predictions;
  }

  /**
   * Generate confidence intervals
   */
  private generateConfidenceIntervals(
    predictions: PredictedValue[],
    historicalValues: number[]
  ): ConfidenceInterval[] {
    if (historicalValues.length < 2) {
      return predictions.map(p => ({
        timestamp: p.timestamp,
        confidenceLevel: 0.95,
        lowerBound: p.value * 0.8,
        upperBound: p.value * 1.2
      }));
    }

    const stdDev = Math.sqrt(
      historicalValues.reduce((sum, v) => sum + Math.pow(v - historicalValues.reduce((a, b) => a + b, 0) / historicalValues.length, 2), 0) / historicalValues.length
    );

    return predictions.map((p, i) => {
      // Confidence decreases with prediction horizon
      const horizonFactor = 1 + (i / predictions.length) * 0.5;
      const margin = stdDev * 1.96 * horizonFactor;

      return {
        timestamp: p.timestamp,
        confidenceLevel: 0.95,
        lowerBound: Math.round((p.value - margin) * 100) / 100,
        upperBound: Math.round((p.value + margin) * 100) / 100
      };
    });
  }

  /**
   * Generate influencing factors
   */
  private generateInfluencingFactors(
    domain: DataDomain,
    metricName: string,
    values: number[]
  ): PredictionFactor[] {
    const factors: PredictionFactor[] = [];

    // Historical trend factor
    if (values.length >= 2) {
      const trend = (values[values.length - 1] - values[0]) / values[0];
      factors.push({
        name: 'Historical Trend',
        domain,
        weight: 0.4,
        direction: trend > 0 ? 'positive' : 'negative',
        description: `Historical ${metricName} trend shows ${Math.abs(trend * 100).toFixed(1)}% change`
      });
    }

    // Volatility factor
    if (values.length >= 2) {
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const volatility = Math.sqrt(values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length);
      const cv = volatility / mean;

      factors.push({
        name: 'Metric Volatility',
        domain,
        weight: 0.3,
        direction: cv < 0.2 ? 'positive' : cv < 0.5 ? 'neutral' : 'negative',
        description: `${metricName} volatility coefficient of variation: ${(cv * 100).toFixed(1)}%`
      });
    }

    // Domain-specific factors
    factors.push({
      name: 'Domain Baseline',
      domain,
      weight: 0.3,
      direction: 'neutral',
      description: `Baseline ${domain} factors influencing ${metricName}`
    });

    return factors;
  }

  /**
   * Calculate prediction confidence
   */
  private calculatePredictionConfidence(historical: number[], predictions: PredictedValue[]): number {
    if (historical.length < 10) return 0.3;
    if (historical.length < 30) return 0.5;
    if (historical.length < 90) return 0.7;
    return 0.85;
  }
}

/**
 * Factory function to create life outcome predictor
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns LifeOutcomePredictor instance
 */
export function createLifeOutcomePredictor(
  config?: Partial<PredictiveModelConfig>,
  logger?: ServiceLogger
): LifeOutcomePredictor {
  return new LifeOutcomePredictor(config, logger);
}
