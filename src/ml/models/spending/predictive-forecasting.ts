/**
 * Casper Spending Pattern Analysis Model - Predictive Forecasting
 * 
 * Implements predictive modeling for future expenses including:
 * - Exponential smoothing forecasting
 * - Linear regression forecasting
 * - Seasonal decomposition
 * - Confidence interval calculation
 * 
 * @module @casper/ml/models/spending/predictive-forecasting
 */

import {
  PredictiveForecastResult,
  ForecastDataPoint,
  TrendDirection,
  SpendingTransaction,
  TimeGranularity
} from './types';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Logger interface
 */
interface ForecastLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
}

/**
 * Default logger implementation
 */
const defaultLogger: ForecastLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); }
};

/**
 * Forecasting Configuration
 */
export interface ForecastingConfig {
  /** Default prediction horizon in days */
  defaultHorizonDays: number;
  /** Confidence levels for intervals */
  confidenceLevels: number[];
  /** Model type for forecasting */
  modelType: 'exponential_smoothing' | 'arima' | 'prophet' | 'linear_regression';
  /** Minimum historical data required (days) */
  minHistoricalDataDays: number;
  /** Seasonal periods to consider */
  seasonalPeriods: number[];
  /** Smoothing factor for exponential smoothing (0-1) */
  smoothingFactor: number;
}

/**
 * Predictive Forecasting Service
 * 
 * Provides spending forecasting using various statistical models
 * to predict future expenses based on historical patterns.
 */
export class PredictiveForecastingService {
  private config: ForecastingConfig;
  private logger: ForecastLogger;

  constructor(config: ForecastingConfig, logger?: ForecastLogger) {
    this.config = config;
    this.logger = logger || defaultLogger;
  }

  /**
   * Generate spending forecast for a category
   * 
   * @param categoryId - Category ID
   * @param categoryName - Category name
   * @param transactions - Historical transactions
   * @param horizonDays - Forecast horizon in days
   * @returns Predictive forecast result
   */
  forecast(
    categoryId: string,
    categoryName: string,
    transactions: SpendingTransaction[],
    horizonDays?: number
  ): PredictiveForecastResult | null {
    const horizon = horizonDays || this.config.defaultHorizonDays;

    // Check minimum data requirement
    if (transactions.length === 0) {
      this.logger.warn('No transactions provided for forecasting', { categoryId });
      return null;
    }

    // Aggregate to daily spending
    const dailySpending = this.aggregateToDaily(transactions);
    
    if (dailySpending.length < Math.min(7, this.config.minHistoricalDataDays)) {
      this.logger.warn('Insufficient historical data for forecasting', {
        categoryId,
        dataPoints: dailySpending.length,
        minRequired: this.config.minHistoricalDataDays
      });
      return null;
    }

    // Generate forecast based on model type
    const forecastedPoints = this.generateForecast(dailySpending, horizon);
    
    if (forecastedPoints.length === 0) {
      return null;
    }

    // Calculate confidence intervals
    const confidenceIntervals = this.calculateConfidenceIntervals(dailySpending, forecastedPoints);

    // Calculate model metrics
    const modelMetrics = this.calculateModelMetrics(dailySpending, forecastedPoints);

    // Determine forecast type
    const forecastType = horizon <= 7 ? 'short_term' : horizon <= 30 ? 'medium_term' : 'long_term';

    // Calculate summary statistics
    const summary = this.calculateForecastSummary(forecastedPoints, dailySpending);

    return {
      categoryId,
      categoryName,
      forecastType,
      horizonDays: horizon,
      forecastedPoints,
      confidenceIntervals,
      modelUsed: this.config.modelType,
      modelMetrics,
      summary,
      generatedAt: new Date()
    };
  }

  /**
   * Aggregate transactions to daily spending
   */
  private aggregateToDaily(transactions: SpendingTransaction[]): number[] {
    const byDate = new Map<string, number>();

    for (const tx of transactions) {
      const dateKey = tx.date.toISOString().split('T')[0];
      const existing = byDate.get(dateKey) || 0;
      byDate.set(dateKey, existing + Math.abs(tx.amount));
    }

    // Fill in missing dates with zeros
    const dates = Array.from(byDate.keys()).sort();
    if (dates.length === 0) return [];

    const startDate = new Date(dates[0]);
    const endDate = new Date(dates[dates.length - 1]);
    const dailyValues: number[] = [];

    const current = new Date(startDate);
    while (current <= endDate) {
      const key = current.toISOString().split('T')[0];
      dailyValues.push(byDate.get(key) || 0);
      current.setDate(current.getDate() + 1);
    }

    return dailyValues;
  }

  /**
   * Generate forecast points
   */
  private generateForecast(historicalData: number[], horizon: number): ForecastDataPoint[] {
    switch (this.config.modelType) {
      case 'exponential_smoothing':
        return this.exponentialSmoothingForecast(historicalData, horizon);
      case 'linear_regression':
        return this.linearRegressionForecast(historicalData, horizon);
      case 'arima':
        // Simplified ARIMA - use exponential smoothing with trend
        return this.arimaLikeForecast(historicalData, horizon);
      case 'prophet':
        // Simplified Prophet - use exponential smoothing with seasonality
        return this.prophetLikeForecast(historicalData, horizon);
      default:
        return this.exponentialSmoothingForecast(historicalData, horizon);
    }
  }

  /**
   * Exponential smoothing forecast
   */
  private exponentialSmoothingForecast(historical: number[], horizon: number): ForecastDataPoint[] {
    const alpha = this.config.smoothingFactor;
    const n = historical.length;
    
    if (n === 0) return [];

    // Initialize with first value
    let smoothed = historical[0];
    
    // Smooth through historical data
    for (let i = 1; i < n; i++) {
      smoothed = alpha * historical[i] + (1 - alpha) * smoothed;
    }

    // Generate forecast - use last smoothed value
    const lastDate = new Date();
    const forecasted: ForecastDataPoint[] = [];

    for (let i = 1; i <= horizon; i++) {
      const forecastDate = new Date(lastDate);
      forecastDate.setDate(forecastDate.getDate() + i);

      forecasted.push({
        timestamp: forecastDate,
        predictedValue: smoothed,
        trendComponent: 0,
        seasonalComponent: 0,
        residualComponent: 0
      });
    }

    return forecasted;
  }

  /**
   * Linear regression forecast
   */
  private linearRegressionForecast(historical: number[], horizon: number): ForecastDataPoint[] {
    const n = historical.length;
    if (n < 2) return [];

    // Simple linear regression
    const xValues = Array.from({ length: n }, (_, i) => i);
    const { slope, intercept } = this.linearRegression(xValues, historical);

    const lastDate = new Date();
    const forecasted: ForecastDataPoint[] = [];

    for (let i = 0; i < horizon; i++) {
      const forecastDate = new Date(lastDate);
      forecastDate.setDate(forecastDate.getDate() + i + 1);
      
      const x = n + i;
      const predicted = Math.max(0, slope * x + intercept);

      forecasted.push({
        timestamp: forecastDate,
        predictedValue: predicted,
        trendComponent: slope * x,
        seasonalComponent: 0,
        residualComponent: 0
      });
    }

    return forecasted;
  }

  /**
   * ARIMA-like forecast (simplified)
   */
  private arimaLikeForecast(historical: number[], horizon: number): ForecastDataPoint[] {
    // Use exponential smoothing with trend component
    const alpha = this.config.smoothingFactor;
    const n = historical.length;
    
    if (n < 2) return this.exponentialSmoothingForecast(historical, horizon);

    // Calculate trend
    const recentAvg = historical.slice(-7).reduce((a, b) => a + b, 0) / Math.min(7, n);
    const olderAvg = historical.slice(-14, -7).reduce((a, b) => a + b, 0) / Math.min(7, n - 7);
    const trend = recentAvg - olderAvg;

    // Smoothed level
    let smoothed = historical[n - 1];

    const lastDate = new Date();
    const forecasted: ForecastDataPoint[] = [];

    for (let i = 1; i <= horizon; i++) {
      const forecastDate = new Date(lastDate);
      forecastDate.setDate(forecastDate.getDate() + i);
      
      const predicted = Math.max(0, smoothed + trend * i);

      forecasted.push({
        timestamp: forecastDate,
        predictedValue: predicted,
        trendComponent: trend * i,
        seasonalComponent: 0,
        residualComponent: 0
      });
    }

    return forecasted;
  }

  /**
   * Prophet-like forecast (simplified with weekly seasonality)
   */
  private prophetLikeForecast(historical: number[], horizon: number): ForecastDataPoint[] {
    const n = historical.length;
    if (n < 7) return this.exponentialSmoothingForecast(historical, horizon);

    // Calculate weekly seasonality
    const weeklyPattern: number[] = [];
    for (let day = 0; day < 7; day++) {
      const values = historical.filter((_, idx) => idx % 7 === day);
      const avg = values.reduce((a, b) => a + b, 0) / values.length;
      weeklyPattern.push(avg);
    }

    const overallMean = historical.reduce((a, b) => a + b, 0) / n;
    const lastDate = new Date();
    const forecasted: ForecastDataPoint[] = [];

    for (let i = 1; i <= horizon; i++) {
      const forecastDate = new Date(lastDate);
      forecastDate.setDate(forecastDate.getDate() + i);
      
      const dayOfWeek = forecastDate.getDay();
      const seasonalComponent = weeklyPattern[dayOfWeek] - overallMean;
      const predicted = Math.max(0, overallMean + seasonalComponent);

      forecasted.push({
        timestamp: forecastDate,
        predictedValue: predicted,
        trendComponent: 0,
        seasonalComponent,
        residualComponent: 0
      });
    }

    return forecasted;
  }

  /**
   * Simple linear regression
   */
  private linearRegression(x: number[], y: number[]): { slope: number; intercept: number } {
    const n = x.length;
    if (n < 2) return { slope: 0, intercept: y[0] || 0 };

    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((acc, xi, i) => acc + xi * y[i], 0);
    const sumXX = x.reduce((acc, xi) => acc + xi * xi, 0);

    const denominator = n * sumXX - sumX * sumX;
    if (denominator === 0) return { slope: 0, intercept: sumY / n };

    const slope = (n * sumXY - sumX * sumY) / denominator;
    const intercept = (sumY - slope * sumX) / n;

    return { slope, intercept };
  }

  /**
   * Calculate confidence intervals
   */
  private calculateConfidenceIntervals(
    historical: number[],
    forecasted: ForecastDataPoint[]
  ): { level: number; lower: number[]; upper: number[] }[] {
    const n = historical.length;
    if (n < 2) {
      return this.config.confidenceLevels.map(level => ({
        level,
        lower: forecasted.map(f => f.predictedValue * 0.5),
        upper: forecasted.map(f => f.predictedValue * 1.5)
      }));
    }

    // Calculate residual standard error
    const mean = historical.reduce((a, b) => a + b, 0) / n;
    const variance = historical.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (n - 1);
    const stdError = Math.sqrt(variance);

    return this.config.confidenceLevels.map(level => {
      // Z-score for confidence level
      const zScore = this.getZScore(level);
      
      const lower: number[] = [];
      const upper: number[] = [];

      for (let i = 0; i < forecasted.length; i++) {
        // Widen intervals for further forecasts
        const horizonFactor = Math.sqrt(1 + (i + 1) / n);
        const margin = zScore * stdError * horizonFactor;

        lower.push(Math.max(0, forecasted[i].predictedValue - margin));
        upper.push(forecasted[i].predictedValue + margin);
      }

      return { level, lower, upper };
    });
  }

  /**
   * Get Z-score for confidence level
   */
  private getZScore(confidenceLevel: number): number {
    // Approximate Z-scores
    const zScores: Record<number, number> = {
      0.8: 1.28,
      0.85: 1.44,
      0.9: 1.645,
      0.95: 1.96,
      0.99: 2.576
    };
    return zScores[confidenceLevel] || 1.96;
  }

  /**
   * Calculate model accuracy metrics
   */
  private calculateModelMetrics(
    historical: number[],
    forecasted: ForecastDataPoint[]
  ): { mae: number; rmse: number; mape: number; rSquared: number } {
    if (historical.length < 2) {
      return { mae: 0, rmse: 0, mape: 0, rSquared: 0 };
    }

    // Use last few points for validation
    const validationSize = Math.min(5, Math.floor(historical.length / 3));
    const validationActual = historical.slice(-validationSize);
    const validationPredicted = forecasted.slice(0, validationSize).map(f => f.predictedValue);

    if (validationPredicted.length === 0) {
      return { mae: 0, rmse: 0, mape: 0, rSquared: 0 };
    }

    // MAE
    const mae = validationActual.reduce((acc, actual, i) => {
      const predicted = validationPredicted[i] || actual;
      return acc + Math.abs(actual - predicted);
    }, 0) / validationActual.length;

    // RMSE
    const rmse = Math.sqrt(
      validationActual.reduce((acc, actual, i) => {
        const predicted = validationPredicted[i] || actual;
        return acc + Math.pow(actual - predicted, 2);
      }, 0) / validationActual.length
    );

    // MAPE
    const mape = validationActual.reduce((acc, actual, i) => {
      const predicted = validationPredicted[i] || actual;
      if (actual === 0) return acc;
      return acc + Math.abs((actual - predicted) / actual) * 100;
    }, 0) / validationActual.length;

    // R-squared
    const mean = validationActual.reduce((a, b) => a + b, 0) / validationActual.length;
    const ssTot = validationActual.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0);
    const ssRes = validationActual.reduce((acc, actual, i) => {
      const predicted = validationPredicted[i] || actual;
      return acc + Math.pow(actual - predicted, 2);
    }, 0);
    const rSquared = ssTot !== 0 ? 1 - (ssRes / ssTot) : 0;

    return {
      mae: Math.round(mae * 100) / 100,
      rmse: Math.round(rmse * 100) / 100,
      mape: Math.round(mape * 100) / 100,
      rSquared: Math.max(0, Math.min(1, rSquared))
    };
  }

  /**
   * Calculate forecast summary
   */
  private calculateForecastSummary(
    forecasted: ForecastDataPoint[],
    historical: number[]
  ): {
    totalPredictedSpending: number;
    averageSpending: number;
    peakPeriod: Date;
    lowPeriod: Date;
    trendDirection: TrendDirection;
  } {
    const totalSpending = forecasted.reduce((acc, f) => acc + f.predictedValue, 0);
    const averageSpending = forecasted.length > 0 ? totalSpending / forecasted.length : 0;

    // Find peak and low periods
    let peakPeriod = forecasted[0]?.timestamp || new Date();
    let lowPeriod = forecasted[0]?.timestamp || new Date();
    let peakValue = 0;
    let lowValue = Infinity;

    for (const point of forecasted) {
      if (point.predictedValue > peakValue) {
        peakValue = point.predictedValue;
        peakPeriod = point.timestamp;
      }
      if (point.predictedValue < lowValue) {
        lowValue = point.predictedValue;
        lowPeriod = point.timestamp;
      }
    }

    // Determine trend direction
    const historicalMean = historical.length > 0
      ? historical.reduce((a, b) => a + b, 0) / historical.length
      : 0;
    
    const trendDirection = this.determineTrendDirection(historicalMean, averageSpending);

    return {
      totalPredictedSpending: Math.round(totalSpending * 100) / 100,
      averageSpending: Math.round(averageSpending * 100) / 100,
      peakPeriod,
      lowPeriod,
      trendDirection
    };
  }

  /**
   * Determine trend direction
   */
  private determineTrendDirection(historicalMean: number, forecastMean: number): TrendDirection {
    if (historicalMean === 0) return TrendDirection.STABLE;

    const changePercent = (forecastMean - historicalMean) / historicalMean;

    if (changePercent > 0.1) return TrendDirection.STRONGLY_INCREASING;
    if (changePercent > 0.05) return TrendDirection.INCREASING;
    if (changePercent > 0.02) return TrendDirection.SLIGHTLY_INCREASING;
    if (changePercent < -0.1) return TrendDirection.STRONGLY_DECREASING;
    if (changePercent < -0.05) return TrendDirection.DECREASING;
    if (changePercent < -0.02) return TrendDirection.SLIGHTLY_DECREASING;
    return TrendDirection.STABLE;
  }
}

/**
 * Factory function to create PredictiveForecastingService
 * 
 * @param config - Forecasting configuration
 * @param logger - Optional logger instance
 * @returns PredictiveForecastingService instance
 */
export function createPredictiveForecastingService(
  config: ForecastingConfig,
  logger?: ForecastLogger
): PredictiveForecastingService {
  return new PredictiveForecastingService(config, logger);
}
