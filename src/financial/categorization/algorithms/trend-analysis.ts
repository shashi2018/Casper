/**
 * Casper Transaction Categorization Engine - Trend Analysis Algorithm
 * 
 * Algorithms for analyzing spending trends over time.
 * Implements linear regression, moving averages, and trend detection.
 * 
 * @module @casper/financial/categorization/algorithms/trend-analysis
 */

import { PlaidTransaction } from '../../../integrations/plaid/types';
import { TrendAnalysisResult, TimeSeriesDataPoint } from '../types';

/**
 * Trend analysis options
 */
export interface TrendAnalysisOptions {
  /** Minimum data points for trend analysis */
  minDataPoints: number;
  /** Trend window in days */
  windowDays: number;
  /** Minimum R-squared for trend detection */
  minRSquared: number;
}

/**
 * Default trend analysis options
 */
export const DEFAULT_TREND_ANALYSIS_OPTIONS: TrendAnalysisOptions = {
  minDataPoints: 10,
  windowDays: 90,
  minRSquared: 0.5
};

/**
 * Analyze spending trends for all categories
 * 
 * @param transactions - Array of transactions
 * @param categoryMap - Category lookup
 * @param options - Analysis options
 * @returns Array of trend analysis results
 */
export function analyzeTrends(
  transactions: PlaidTransaction[],
  categoryMap: Map<string, { name: string }>,
  options: Partial<TrendAnalysisOptions> = {}
): TrendAnalysisResult[] {
  const opts = { ...DEFAULT_TREND_ANALYSIS_OPTIONS, ...options };
  const trends: TrendAnalysisResult[] = [];

  // Group transactions by category
  const categoryTransactions = groupByCategory(transactions);

  for (const [categoryId, txs] of categoryTransactions.entries()) {
    if (txs.length < opts.minDataPoints) continue;

    const trend = analyzeCategoryTrend(categoryId, txs, categoryMap, opts);
    if (trend) {
      trends.push(trend);
    }
  }

  return trends.sort((a, b) => Math.abs(b.slope) - Math.abs(a.slope));
}

/**
 * Group transactions by category
 */
function groupByCategory(transactions: PlaidTransaction[]): Map<string, PlaidTransaction[]> {
  const groups = new Map<string, PlaidTransaction[]>();

  for (const tx of transactions) {
    const categoryId = tx.personal_finance_category?.detailed?.toLowerCase() || 'uncategorized';
    if (!groups.has(categoryId)) {
      groups.set(categoryId, []);
    }
    groups.get(categoryId)!.push(tx);
  }

  return groups;
}

/**
 * Analyze trend for a single category
 */
function analyzeCategoryTrend(
  categoryId: string,
  transactions: PlaidTransaction[],
  categoryMap: Map<string, { name: string }>,
  options: TrendAnalysisOptions
): TrendAnalysisResult | null {
  // Sort by date
  const sorted = [...transactions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  // Create time series data (daily spending)
  const timeSeries = createTimeSeries(sorted);

  if (timeSeries.length < options.minDataPoints) {
    return null;
  }

  // Perform linear regression
  const regression = linearRegression(timeSeries);

  // Determine trend direction
  let direction: 'increasing' | 'decreasing' | 'stable' | 'volatile';
  if (regression.rSquared < options.minRSquared) {
    direction = 'volatile';
  } else if (regression.slope > 0.01) {
    direction = 'increasing';
  } else if (regression.slope < -0.01) {
    direction = 'decreasing';
  } else {
    direction = 'stable';
  }

  // Check for seasonality
  const seasonality = detectSeasonality(timeSeries);

  const startDate = new Date(sorted[0].date);
  const endDate = new Date(sorted[sorted.length - 1].date);

  return {
    categoryId,
    categoryName: categoryMap.get(categoryId)?.name || categoryId,
    direction,
    strength: regression.rSquared,
    slope: regression.slope,
    rSquared: regression.rSquared,
    hasSeasonality: seasonality.detected,
    seasonalPeriod: seasonality.period,
    dataPoints: timeSeries.length,
    period: { start: startDate, end: endDate }
  };
}

/**
 * Create time series from transactions
 */
function createTimeSeries(transactions: PlaidTransaction[]): TimeSeriesDataPoint[] {
  const dailySpending = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.amount <= 0) continue;
    const dateKey = tx.date;
    dailySpending.set(dateKey, (dailySpending.get(dateKey) || 0) + tx.amount);
  }

  return Array.from(dailySpending.entries())
    .map(([date, amount]) => ({
      timestamp: new Date(date),
      value: amount
    }))
    .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
}

/**
 * Simple linear regression
 * 
 * @param data - Time series data
 * @returns Regression results
 */
function linearRegression(data: TimeSeriesDataPoint[]): {
  slope: number;
  intercept: number;
  rSquared: number;
} {
  const n = data.length;
  if (n < 2) {
    return { slope: 0, intercept: 0, rSquared: 0 };
  }

  // Convert timestamps to numeric (days from start)
  const startTime = data[0].timestamp.getTime();
  const xValues = data.map(d => (d.timestamp.getTime() - startTime) / (1000 * 60 * 60 * 24));
  const yValues = data.map(d => d.value);

  // Calculate means
  const xMean = xValues.reduce((a, b) => a + b, 0) / n;
  const yMean = yValues.reduce((a, b) => a + b, 0) / n;

  // Calculate slope and intercept
  let numerator = 0;
  let denominator = 0;
  for (let i = 0; i < n; i++) {
    numerator += (xValues[i] - xMean) * (yValues[i] - yMean);
    denominator += (xValues[i] - xMean) ** 2;
  }

  const slope = denominator !== 0 ? numerator / denominator : 0;
  const intercept = yMean - slope * xMean;

  // Calculate R-squared
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const predicted = slope * xValues[i] + intercept;
    ssRes += (yValues[i] - predicted) ** 2;
    ssTot += (yValues[i] - yMean) ** 2;
  }

  const rSquared = ssTot !== 0 ? 1 - ssRes / ssTot : 0;

  return { slope, intercept, rSquared: Math.max(0, rSquared) };
}

/**
 * Detect seasonality in time series
 * 
 * @param data - Time series data
 * @returns Seasonality detection result
 */
function detectSeasonality(data: TimeSeriesDataPoint[]): {
  detected: boolean;
  period?: number;
} {
  if (data.length < 14) {
    return { detected: false };
  }

  // Check for weekly seasonality (7-day period)
  const weeklyCorrelation = calculateAutocorrelation(data, 7);
  
  // Check for monthly seasonality (30-day period)
  const monthlyCorrelation = calculateAutocorrelation(data, 30);

  if (weeklyCorrelation > 0.5) {
    return { detected: true, period: 7 };
  }
  
  if (monthlyCorrelation > 0.5) {
    return { detected: true, period: 30 };
  }

  return { detected: false };
}

/**
 * Calculate autocorrelation at a given lag
 */
function calculateAutocorrelation(data: TimeSeriesDataPoint[], lag: number): number {
  if (data.length <= lag) return 0;

  const values = data.map(d => d.value);
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;

  let numerator = 0;
  let denominator = 0;

  for (let i = 0; i < n; i++) {
    denominator += (values[i] - mean) ** 2;
    if (i < n - lag) {
      numerator += (values[i] - mean) * (values[i + lag] - mean);
    }
  }

  return denominator !== 0 ? numerator / denominator : 0;
}

/**
 * Calculate moving average
 * 
 * @param data - Time series data
 * @param window - Window size
 * @returns Moving average series
 */
export function calculateMovingAverage(data: TimeSeriesDataPoint[], window: number): TimeSeriesDataPoint[] {
  if (data.length < window) return data;

  const result: TimeSeriesDataPoint[] = [];

  for (let i = window - 1; i < data.length; i++) {
    const windowValues = data.slice(i - window + 1, i + 1);
    const avg = windowValues.reduce((sum, d) => sum + d.value, 0) / window;

    result.push({
      timestamp: data[i].timestamp,
      value: avg
    });
  }

  return result;
}

/**
 * Calculate exponential moving average
 * 
 * @param data - Time series data
 * @param alpha - Smoothing factor (0-1)
 * @returns EMA series
 */
export function calculateEMA(data: TimeSeriesDataPoint[], alpha: number = 0.3): TimeSeriesDataPoint[] {
  if (data.length === 0) return [];

  const result: TimeSeriesDataPoint[] = [{ ...data[0] }];

  for (let i = 1; i < data.length; i++) {
    const ema = alpha * data[i].value + (1 - alpha) * result[i - 1].value;
    result.push({
      timestamp: data[i].timestamp,
      value: ema
    });
  }

  return result;
}
