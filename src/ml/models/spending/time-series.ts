/**
 * Casper Spending Pattern Analysis Model - Time Series Analysis
 * 
 * Implements time series analysis for spending trends including:
 * - Trend detection (increasing, decreasing, stable, volatile)
 * - Seasonal pattern detection
 * - Spending velocity tracking
 * - Statistical summary computation
 * 
 * @module @casper/ml/models/spending/time-series
 */

import {
  TimeSeriesAnalysisResult,
  TimeSeriesStatistics,
  SpendingVelocity,
  SeasonalPattern,
  SeasonalPatternType,
  TrendDirection,
  TimeGranularity,
  SpendingTransaction,
  TimeSeriesDataPoint
} from './types';
import { TrendAnalysisResult } from '../../../financial/categorization/types';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Logger interface
 */
interface TimeSeriesLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
}

/**
 * Default logger implementation
 */
const defaultLogger: TimeSeriesLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); }
};

/**
 * Time Series Analysis Service
 * 
 * Provides comprehensive time series analysis for spending data
 * including trend detection, seasonal pattern identification,
 * and velocity tracking.
 */
export class TimeSeriesAnalysisService {
  private logger: TimeSeriesLogger;

  constructor(logger?: TimeSeriesLogger) {
    this.logger = logger || defaultLogger;
  }

  /**
   * Analyze spending time series for a category
   * 
   * @param categoryId - Category ID to analyze
   * @param categoryName - Category name
   * @param transactions - Historical transactions
   * @param granularity - Time granularity for aggregation
   * @returns Time series analysis result
   */
  analyze(
    categoryId: string,
    categoryName: string,
    transactions: SpendingTransaction[],
    granularity: TimeGranularity = TimeGranularity.DAILY
  ): TimeSeriesAnalysisResult | null {
    if (transactions.length === 0) {
      this.logger.warn('No transactions provided for time series analysis', { categoryId });
      return null;
    }

    // Filter transactions for this category
    const categoryTransactions = transactions.filter(t => t.categoryId === categoryId);
    if (categoryTransactions.length === 0) {
      return null;
    }

    // Aggregate transactions into time series data points
    const dataPoints = this.aggregateToTimeSeries(categoryTransactions, granularity);
    if (dataPoints.length < 2) {
      this.logger.warn('Insufficient data points for time series analysis', { 
        categoryId, 
        dataPoints: dataPoints.length 
      });
      return null;
    }

    // Compute statistics
    const statistics = this.computeStatistics(dataPoints);

    // Analyze trend
    const trend = this.analyzeTrend(dataPoints, categoryId, categoryName);

    // Detect seasonal patterns
    const seasonalPatterns = this.detectSeasonalPatterns(dataPoints, granularity);

    // Calculate velocity
    const velocity = this.calculateVelocity(dataPoints, granularity);

    const period = {
      start: dataPoints[0].timestamp,
      end: dataPoints[dataPoints.length - 1].timestamp
    };

    return {
      categoryId,
      categoryName,
      dataPoints,
      trend,
      seasonalPatterns,
      velocity,
      statistics,
      period,
      analyzedAt: new Date()
    };
  }

  /**
   * Aggregate transactions into time series data points
   */
  private aggregateToTimeSeries(
    transactions: SpendingTransaction[],
    granularity: TimeGranularity
  ): TimeSeriesDataPoint[] {
    // Sort transactions by date
    const sorted = [...transactions].sort((a, b) => a.date.getTime() - b.date.getTime());

    // Group by time period
    const groups = new Map<string, { total: number; count: number; timestamps: number[] }>();

    for (const tx of sorted) {
      const key = this.getTimeKey(tx.date, granularity);
      const existing = groups.get(key) || { total: 0, count: 0, timestamps: [] };
      existing.total += Math.abs(tx.amount);
      existing.count += 1;
      existing.timestamps.push(tx.date.getTime());
      groups.set(key, existing);
    }

    // Convert to data points
    const dataPoints: TimeSeriesDataPoint[] = [];
    for (const [key, group] of groups.entries()) {
      const timestamp = this.getKeyTimestamp(key, granularity);
      dataPoints.push({
        timestamp,
        value: group.total,
        metadata: {
          transactionCount: group.count,
          averageTransaction: group.total / group.count
        }
      });
    }

    // Sort by timestamp
    return dataPoints.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }

  /**
   * Get time key for a date based on granularity
   */
  private getTimeKey(date: Date, granularity: TimeGranularity): string {
    const year = date.getFullYear();
    const month = date.getMonth();
    const day = date.getDate();
    const hour = date.getHours();

    switch (granularity) {
      case TimeGranularity.HOURLY:
        return `${year}-${month}-${day}-${hour}`;
      case TimeGranularity.DAILY:
        return `${year}-${month}-${day}`;
      case TimeGranularity.WEEKLY: {
        const weekStart = new Date(date);
        weekStart.setDate(day - date.getDay());
        return `${weekStart.getFullYear()}-W${this.getWeekNumber(weekStart)}`;
      }
      case TimeGranularity.MONTHLY:
        return `${year}-${month}`;
      case TimeGranularity.QUARTERLY:
        return `${year}-Q${Math.floor(month / 3)}`;
      case TimeGranularity.YEARLY:
        return `${year}`;
      default:
        return `${year}-${month}-${day}`;
    }
  }

  /**
   * Get timestamp from time key
   */
  private getKeyTimestamp(key: string, granularity: TimeGranularity): Date {
    const parts = key.split('-');
    const year = parseInt(parts[0], 10);
    
    switch (granularity) {
      case TimeGranularity.HOURLY: {
        const month = parseInt(parts[1], 10);
        const day = parseInt(parts[2], 10);
        const hour = parseInt(parts[3], 10);
        return new Date(year, month, day, hour);
      }
      case TimeGranularity.DAILY: {
        const month = parseInt(parts[1], 10);
        const day = parseInt(parts[2], 10);
        return new Date(year, month, day);
      }
      case TimeGranularity.WEEKLY: {
        const weekNum = parseInt(parts[1].replace('W', ''), 10);
        return this.getDateOfWeek(weekNum, year);
      }
      case TimeGranularity.MONTHLY: {
        const month = parseInt(parts[1], 10);
        return new Date(year, month, 1);
      }
      case TimeGranularity.QUARTERLY: {
        const quarter = parseInt(parts[1].replace('Q', ''), 10);
        return new Date(year, quarter * 3, 1);
      }
      case TimeGranularity.YEARLY:
        return new Date(year, 0, 1);
      default:
        return new Date();
    }
  }

  /**
   * Get date of week number
   */
  private getDateOfWeek(weekNumber: number, year: number): Date {
    const jan1 = new Date(year, 0, 1);
    const daysToAdd = (weekNumber - 1) * 7;
    const result = new Date(jan1);
    result.setDate(jan1.getDate() + daysToAdd);
    return result;
  }

  /**
   * Get week number for a date
   */
  private getWeekNumber(date: Date): number {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  }

  /**
   * Compute statistical summary for time series
   */
  private computeStatistics(dataPoints: TimeSeriesDataPoint[]): TimeSeriesStatistics {
    const values = dataPoints.map(dp => dp.value);
    const n = values.length;
    const sum = values.reduce((a, b) => a + b, 0);
    const mean = sum / n;

    // Sort for median and percentiles
    const sorted = [...values].sort((a, b) => a - b);
    const median = this.percentile(sorted, 50);

    // Variance and standard deviation
    const variance = values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / n;
    const stdDev = Math.sqrt(variance);

    // Skewness
    const skewness = n > 2
      ? (values.reduce((acc, v) => acc + Math.pow((v - mean) / stdDev, 3), 0) / n)
      : 0;

    // Kurtosis
    const kurtosis = n > 3
      ? (values.reduce((acc, v) => acc + Math.pow((v - mean) / stdDev, 4), 0) / n) - 3
      : 0;

    const min = sorted[0];
    const max = sorted[n - 1];

    return {
      mean,
      median,
      stdDev,
      variance,
      min,
      max,
      range: max - min,
      coefficientOfVariation: mean !== 0 ? stdDev / Math.abs(mean) : 0,
      skewness,
      kurtosis,
      percentiles: {
        p25: this.percentile(sorted, 25),
        p50: median,
        p75: this.percentile(sorted, 75),
        p90: this.percentile(sorted, 90),
        p95: this.percentile(sorted, 95),
        p99: this.percentile(sorted, 99)
      },
      count: n,
      sum
    };
  }

  /**
   * Calculate percentile value from sorted array
   */
  private percentile(sorted: number[], p: number): number {
    if (sorted.length === 0) return 0;
    if (sorted.length === 1) return sorted[0];
    
    const index = (p / 100) * (sorted.length - 1);
    const lower = Math.floor(index);
    const upper = Math.ceil(index);
    
    if (lower === upper) return sorted[lower];
    
    const weight = index - lower;
    return sorted[lower] * (1 - weight) + sorted[upper] * weight;
  }

  /**
   * Analyze trend direction and strength
   */
  private analyzeTrend(
    dataPoints: TimeSeriesDataPoint[],
    categoryId: string,
    categoryName: string
  ): TrendAnalysisResult {
    const n = dataPoints.length;
    const values = dataPoints.map(dp => dp.value);
    
    // Linear regression
    const xValues = Array.from({ length: n }, (_, i) => i);
    const regression = this.linearRegression(xValues, values);
    
    // R-squared
    const mean = values.reduce((a, b) => a + b, 0) / n;
    const ssTot = values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0);
    const ssRes = values.reduce((acc, v, i) => {
      const predicted = regression.slope * i + regression.intercept;
      return acc + Math.pow(v - predicted, 2);
    }, 0);
    const rSquared = ssTot !== 0 ? 1 - (ssRes / ssTot) : 0;

    // Determine trend direction based on slope and coefficient of variation
    const cv = this.computeStatistics(dataPoints).coefficientOfVariation;
    const normalizedSlope = regression.slope / (mean || 1);
    
    let direction: TrendDirection;
    if (cv > 0.5) {
      direction = TrendDirection.VOLATILE;
    } else if (normalizedSlope > 0.02) {
      direction = normalizedSlope > 0.05 ? TrendDirection.STRONGLY_INCREASING : TrendDirection.INCREASING;
    } else if (normalizedSlope < -0.02) {
      direction = normalizedSlope < -0.05 ? TrendDirection.STRONGLY_DECREASING : TrendDirection.DECREASING;
    } else if (normalizedSlope > 0.005) {
      direction = TrendDirection.SLIGHTLY_INCREASING;
    } else if (normalizedSlope < -0.005) {
      direction = TrendDirection.SLIGHTLY_DECREASING;
    } else {
      direction = TrendDirection.STABLE;
    }

    // Detect seasonality using autocorrelation
    const { hasSeasonality, seasonalPeriod } = this.detectSeasonalityAutocorrelation(values);

    const period = {
      start: dataPoints[0].timestamp,
      end: dataPoints[dataPoints.length - 1].timestamp
    };

    return {
      categoryId,
      categoryName,
      direction: direction as 'increasing' | 'decreasing' | 'stable' | 'volatile',
      strength: Math.min(1, Math.abs(rSquared)),
      slope: regression.slope,
      rSquared: Math.max(0, rSquared),
      hasSeasonality,
      seasonalPeriod: hasSeasonality ? seasonalPeriod : undefined,
      dataPoints: n,
      period
    };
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
   * Detect seasonality using autocorrelation
   */
  private detectSeasonalityAutocorrelation(values: number[]): { hasSeasonality: boolean; seasonalPeriod: number } {
    const n = values.length;
    if (n < 14) return { hasSeasonality: false, seasonalPeriod: 0 };

    const mean = values.reduce((a, b) => a + b, 0) / n;
    const variance = values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / n;
    
    if (variance === 0) return { hasSeasonality: false, seasonalPeriod: 0 };

    // Calculate autocorrelation for different lags
    const maxLag = Math.min(Math.floor(n / 2), 60);
    let bestLag = 0;
    let bestCorrelation = 0;

    for (let lag = 2; lag <= maxLag; lag++) {
      let autocovariance = 0;
      for (let i = 0; i < n - lag; i++) {
        autocovariance += (values[i] - mean) * (values[i + lag] - mean);
      }
      autocovariance /= n;
      
      const correlation = autocovariance / variance;
      if (correlation > bestCorrelation && correlation > 0.3) {
        bestCorrelation = correlation;
        bestLag = lag;
      }
    }

    return {
      hasSeasonality: bestCorrelation > 0.3,
      seasonalPeriod: bestLag
    };
  }

  /**
   * Detect seasonal patterns in time series
   */
  private detectSeasonalPatterns(
    dataPoints: TimeSeriesDataPoint[],
    granularity: TimeGranularity
  ): SeasonalPattern[] {
    const patterns: SeasonalPattern[] = [];
    const values = dataPoints.map(dp => dp.value);
    
    if (values.length < 14) return patterns;

    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const stdDev = Math.sqrt(values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / values.length);
    
    if (stdDev === 0) return patterns;

    // Test for weekly seasonality (period = 7 for daily data)
    if (granularity === TimeGranularity.DAILY && values.length >= 14) {
      const weeklyPattern = this.extractSeasonalPattern(values, 7, mean, stdDev);
      if (weeklyPattern.strength > 0.3) {
        patterns.push({
          type: SeasonalPatternType.WEEKLY,
          ...weeklyPattern,
          description: `Weekly spending pattern detected with ${Math.round(weeklyPattern.confidence * 100)}% confidence`
        });
      }
    }

    // Test for monthly seasonality (period = 30 for daily data)
    if (granularity === TimeGranularity.DAILY && values.length >= 60) {
      const monthlyPattern = this.extractSeasonalPattern(values, 30, mean, stdDev);
      if (monthlyPattern.strength > 0.3) {
        patterns.push({
          type: SeasonalPatternType.MONTHLY,
          ...monthlyPattern,
          description: `Monthly spending pattern detected with ${Math.round(monthlyPattern.confidence * 100)}% confidence`
        });
      }
    }

    // Test for yearly seasonality (period = 365 for daily data, or 12 for monthly)
    if (granularity === TimeGranularity.MONTHLY && values.length >= 24) {
      const yearlyPattern = this.extractSeasonalPattern(values, 12, mean, stdDev);
      if (yearlyPattern.strength > 0.3) {
        patterns.push({
          type: SeasonalPatternType.YEARLY,
          ...yearlyPattern,
          description: `Yearly spending pattern detected with ${Math.round(yearlyPattern.confidence * 100)}% confidence`
        });
      }
    }

    return patterns;
  }

  /**
   * Extract seasonal pattern for a given period
   */
  private extractSeasonalPattern(
    values: number[],
    period: number,
    mean: number,
    stdDev: number
  ): Omit<SeasonalPattern, 'type' | 'description'> {
    // Calculate average for each position in the cycle
    const cycleAverages: number[] = [];
    for (let i = 0; i < period; i++) {
      const cycleValues = values.filter((_, idx) => idx % period === i);
      const avg = cycleValues.reduce((a, b) => a + b, 0) / cycleValues.length;
      cycleAverages.push(avg);
    }

    // Calculate amplitude
    const maxVal = Math.max(...cycleAverages);
    const minVal = Math.min(...cycleAverages);
    const amplitude = (maxVal - minVal) / 2;

    // Calculate strength (normalized amplitude)
    const strength = mean !== 0 ? amplitude / mean : 0;

    // Calculate confidence based on consistency
    let consistentCycles = 0;
    const totalCycles = Math.floor(values.length / period);
    for (let c = 0; c < totalCycles; c++) {
      const cycleStart = c * period;
      const cycleEnd = cycleStart + period;
      const cycleValues = values.slice(cycleStart, cycleEnd);
      
      // Check if cycle follows the pattern
      let matches = 0;
      for (let i = 0; i < period; i++) {
        if (cycleValues[i] !== undefined) {
          const expected = cycleAverages[i];
          const deviation = Math.abs(cycleValues[i] - expected) / (stdDev || 1);
          if (deviation < 2) matches++;
        }
      }
      if (matches / period > 0.7) consistentCycles++;
    }
    const confidence = totalCycles > 0 ? consistentCycles / totalCycles : 0;

    // Find phase (position of peak)
    const peakIndex = cycleAverages.indexOf(maxVal);
    const phase = (peakIndex / period) * 2 * Math.PI;

    return {
      strength: Math.min(1, strength),
      period,
      amplitude,
      phase,
      confidence,
      patternData: cycleAverages
    };
  }

  /**
   * Calculate spending velocity
   */
  private calculateVelocity(
    dataPoints: TimeSeriesDataPoint[],
    granularity: TimeGranularity
  ): SpendingVelocity {
    if (dataPoints.length < 2) {
      return {
        categoryId: '',
        currentVelocity: 0,
        previousVelocity: 0,
        velocityChangePercent: 0,
        timeUnit: granularity,
        acceleration: 0,
        calculatedAt: new Date()
      };
    }

    // Split data into two halves
    const midPoint = Math.floor(dataPoints.length / 2);
    const firstHalf = dataPoints.slice(0, midPoint);
    const secondHalf = dataPoints.slice(midPoint);

    const firstHalfSum = firstHalf.reduce((acc, dp) => acc + dp.value, 0);
    const secondHalfSum = secondHalf.reduce((acc, dp) => acc + dp.value, 0);

    // Calculate velocity (amount per time unit)
    const previousVelocity = firstHalf.length > 0 ? firstHalfSum / firstHalf.length : 0;
    const currentVelocity = secondHalf.length > 0 ? secondHalfSum / secondHalf.length : 0;

    const velocityChangePercent = previousVelocity !== 0
      ? ((currentVelocity - previousVelocity) / Math.abs(previousVelocity)) * 100
      : 0;

    // Calculate acceleration (change in velocity)
    const acceleration = currentVelocity - previousVelocity;

    return {
      categoryId: dataPoints[0].categoryId || '',
      currentVelocity,
      previousVelocity,
      velocityChangePercent,
      timeUnit: granularity,
      acceleration,
      calculatedAt: new Date()
    };
  }
}

/**
 * Factory function to create TimeSeriesAnalysisService
 * 
 * @param logger - Optional logger instance
 * @returns TimeSeriesAnalysisService instance
 */
export function createTimeSeriesAnalysisService(logger?: TimeSeriesLogger): TimeSeriesAnalysisService {
  return new TimeSeriesAnalysisService(logger);
}
