/**
 * Casper Spending Pattern Analysis Model - Anomaly Detection
 * 
 * Implements anomaly detection for unusual transactions including:
 * - Z-score based detection
 * - Interquartile range (IQR) method
 * - Moving average deviation
 * - Threshold-based detection
 * - Percentile-based detection
 * 
 * @module @casper/ml/models/spending/anomaly-detection
 */

import {
  EnhancedAnomalyResult,
  AnomalySeverity,
  AnomalyDetectionMethod,
  SpendingTransaction,
  TimeSeriesDataPoint
} from './types';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Logger interface
 */
interface AnomalyLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
}

/**
 * Default logger implementation
 */
const defaultLogger: AnomalyLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); }
};

/**
 * Anomaly Detection Configuration
 */
export interface AnomalyDetectionConfig {
  /** Detection methods to use */
  methods: AnomalyDetectionMethod[];
  /** Sensitivity threshold (0-1) */
  sensitivity: number;
  /** Z-score threshold */
  zScoreThreshold: number;
  /** IQR multiplier */
  iqrMultiplier: number;
  /** Minimum transactions for detection */
  minTransactions: number;
  /** Severity thresholds */
  severityThresholds: {
    low: number;
    medium: number;
    high: number;
    critical: number;
  };
}

/**
 * Anomaly Detection Service
 * 
 * Provides comprehensive anomaly detection for spending transactions
 * using multiple statistical methods.
 */
export class AnomalyDetectionService {
  private config: AnomalyDetectionConfig;
  private logger: AnomalyLogger;

  constructor(config: AnomalyDetectionConfig, logger?: AnomalyLogger) {
    this.config = config;
    this.logger = logger || defaultLogger;
  }

  /**
   * Detect anomalies in transactions
   * 
   * @param transactions - Transactions to analyze
   * @param categoryMetadata - Category metadata for context
   * @returns Array of detected anomalies
   */
  detectAnomalies(
    transactions: SpendingTransaction[],
    categoryMetadata?: Record<string, { name: string }>
  ): EnhancedAnomalyResult[] {
    if (transactions.length < this.config.minTransactions) {
      this.logger.warn('Insufficient transactions for anomaly detection', {
        count: transactions.length,
        minRequired: this.config.minTransactions
      });
      return [];
    }

    // Group transactions by category
    const byCategory = this.groupByCategory(transactions);
    const allAnomalies: EnhancedAnomalyResult[] = [];

    for (const [categoryId, categoryTransactions] of byCategory.entries()) {
      const categoryAnomalies = this.detectCategoryAnomalies(
        categoryId,
        categoryTransactions,
        categoryMetadata?.[categoryId]?.name || categoryId
      );
      allAnomalies.push(...categoryAnomalies);
    }

    // Sort by score descending
    return allAnomalies.sort((a, b) => b.score - a.score);
  }

  /**
   * Detect anomalies for a single category
   */
  private detectCategoryAnomalies(
    categoryId: string,
    transactions: SpendingTransaction[],
    categoryName: string
  ): EnhancedAnomalyResult[] {
    const anomalies: EnhancedAnomalyResult[] = [];

    // Calculate statistics
    const amounts = transactions.map(t => Math.abs(t.amount));
    const stats = this.computeStatistics(amounts);

    // Run each enabled detection method
    for (const method of this.config.methods) {
      const methodAnomalies = this.runDetectionMethod(
        method,
        categoryId,
        categoryName,
        transactions,
        stats
      );
      anomalies.push(...methodAnomalies);
    }

    // Deduplicate by transaction ID (keep highest score)
    return this.deduplicateAnomalies(anomalies);
  }

  /**
   * Run a specific detection method
   */
  private runDetectionMethod(
    method: AnomalyDetectionMethod,
    categoryId: string,
    categoryName: string,
    transactions: SpendingTransaction[],
    stats: TransactionStatistics
  ): EnhancedAnomalyResult[] {
    switch (method) {
      case AnomalyDetectionMethod.Z_SCORE:
        return this.detectZScoreAnomalies(categoryId, categoryName, transactions, stats);
      case AnomalyDetectionMethod.IQR:
        return this.detectIQRAnomalies(categoryId, categoryName, transactions, stats);
      case AnomalyDetectionMethod.MOVING_AVERAGE:
        return this.detectMovingAverageAnomalies(categoryId, categoryName, transactions);
      case AnomalyDetectionMethod.THRESHOLD:
        return this.detectThresholdAnomalies(categoryId, categoryName, transactions, stats);
      case AnomalyDetectionMethod.PERCENTILE:
        return this.detectPercentileAnomalies(categoryId, categoryName, transactions, stats);
      default:
        return [];
    }
  }

  /**
   * Z-score based anomaly detection
   */
  private detectZScoreAnomalies(
    categoryId: string,
    categoryName: string,
    transactions: SpendingTransaction[],
    stats: TransactionStatistics
  ): EnhancedAnomalyResult[] {
    const anomalies: EnhancedAnomalyResult[] = [];
    const threshold = this.config.zScoreThreshold;

    for (const tx of transactions) {
      const amount = Math.abs(tx.amount);
      const zScore = stats.stdDev !== 0 ? (amount - stats.mean) / stats.stdDev : 0;

      if (Math.abs(zScore) > threshold) {
        const score = Math.min(1, Math.abs(zScore) / (threshold * 2));
        anomalies.push(this.createAnomalyResult(
          tx,
          categoryId,
          categoryName,
          AnomalyDetectionMethod.Z_SCORE,
          score,
          zScore,
          stats
        ));
      }
    }

    return anomalies;
  }

  /**
   * IQR based anomaly detection
   */
  private detectIQRAnomalies(
    categoryId: string,
    categoryName: string,
    transactions: SpendingTransaction[],
    stats: TransactionStatistics
  ): EnhancedAnomalyResult[] {
    const anomalies: EnhancedAnomalyResult[] = [];
    const multiplier = this.config.iqrMultiplier;
    const lowerBound = stats.q1 - multiplier * stats.iqr;
    const upperBound = stats.q3 + multiplier * stats.iqr;

    for (const tx of transactions) {
      const amount = Math.abs(tx.amount);
      if (amount < lowerBound || amount > upperBound) {
        const deviation = amount > upperBound
          ? (amount - upperBound) / (stats.iqr || 1)
          : (lowerBound - amount) / (stats.iqr || 1);
        const score = Math.min(1, deviation / (multiplier * 2));
        const zScore = stats.stdDev !== 0 ? (amount - stats.mean) / stats.stdDev : 0;

        anomalies.push(this.createAnomalyResult(
          tx,
          categoryId,
          categoryName,
          AnomalyDetectionMethod.IQR,
          score,
          zScore,
          stats,
          { expectedLower: lowerBound, expectedUpper: upperBound }
        ));
      }
    }

    return anomalies;
  }

  /**
   * Moving average deviation anomaly detection
   */
  private detectMovingAverageAnomalies(
    categoryId: string,
    categoryName: string,
    transactions: SpendingTransaction[]
  ): EnhancedAnomalyResult[] {
    const anomalies: EnhancedAnomalyResult[] = [];
    
    // Sort by date
    const sorted = [...transactions].sort((a, b) => a.date.getTime() - b.date.getTime());
    
    if (sorted.length < 5) return anomalies;

    // Calculate moving average with window of 5
    const windowSize = Math.min(5, Math.floor(sorted.length / 2));
    const amounts = sorted.map(t => Math.abs(t.amount));

    for (let i = windowSize; i < amounts.length; i++) {
      const window = amounts.slice(i - windowSize, i);
      const movingAvg = window.reduce((a, b) => a + b, 0) / window.length;
      const movingStdDev = Math.sqrt(
        window.reduce((acc, v) => acc + Math.pow(v - movingAvg, 2), 0) / window.length
      );

      const currentAmount = amounts[i];
      const deviation = movingStdDev !== 0 ? Math.abs(currentAmount - movingAvg) / movingStdDev : 0;

      if (deviation > this.config.zScoreThreshold) {
        const score = Math.min(1, deviation / (this.config.zScoreThreshold * 2));
        const tx = sorted[i];
        const stats = this.computeStatistics(amounts);

        anomalies.push(this.createAnomalyResult(
          tx,
          categoryId,
          categoryName,
          AnomalyDetectionMethod.MOVING_AVERAGE,
          score,
          deviation,
          stats,
          { expectedLower: movingAvg - movingStdDev, expectedUpper: movingAvg + movingStdDev }
        ));
      }
    }

    return anomalies;
  }

  /**
   * Threshold based anomaly detection
   */
  private detectThresholdAnomalies(
    categoryId: string,
    categoryName: string,
    transactions: SpendingTransaction[],
    stats: TransactionStatistics
  ): EnhancedAnomalyResult[] {
    const anomalies: EnhancedAnomalyResult[] = [];
    const threshold = stats.p95 * (1 + this.config.sensitivity);

    for (const tx of transactions) {
      const amount = Math.abs(tx.amount);
      if (amount > threshold) {
        const score = Math.min(1, (amount - threshold) / (threshold || 1));
        const zScore = stats.stdDev !== 0 ? (amount - stats.mean) / stats.stdDev : 0;

        anomalies.push(this.createAnomalyResult(
          tx,
          categoryId,
          categoryName,
          AnomalyDetectionMethod.THRESHOLD,
          score,
          zScore,
          stats,
          { expectedLower: 0, expectedUpper: threshold }
        ));
      }
    }

    return anomalies;
  }

  /**
   * Percentile based anomaly detection
   */
  private detectPercentileAnomalies(
    categoryId: string,
    categoryName: string,
    transactions: SpendingTransaction[],
    stats: TransactionStatistics
  ): EnhancedAnomalyResult[] {
    const anomalies: EnhancedAnomalyResult[] = [];
    const upperThreshold = stats.p99;
    const lowerThreshold = stats.p25 * 0.1; // Very low amounts might be errors

    for (const tx of transactions) {
      const amount = Math.abs(tx.amount);
      let score = 0;

      if (amount > upperThreshold) {
        score = Math.min(1, (amount - upperThreshold) / (upperThreshold || 1));
      } else if (amount < lowerThreshold && amount > 0) {
        score = Math.min(1, (lowerThreshold - amount) / (lowerThreshold || 1)) * 0.5;
      }

      if (score > 0.1) {
        const zScore = stats.stdDev !== 0 ? (amount - stats.mean) / stats.stdDev : 0;

        anomalies.push(this.createAnomalyResult(
          tx,
          categoryId,
          categoryName,
          AnomalyDetectionMethod.PERCENTILE,
          score,
          zScore,
          stats,
          { expectedLower: lowerThreshold, expectedUpper: upperThreshold }
        ));
      }
    }

    return anomalies;
  }

  /**
   * Create an anomaly result object
   */
  private createAnomalyResult(
    transaction: SpendingTransaction,
    categoryId: string,
    categoryName: string,
    method: AnomalyDetectionMethod,
    score: number,
    zScore: number,
    stats: TransactionStatistics,
    bounds?: { expectedLower: number; expectedUpper: number }
  ): EnhancedAnomalyResult {
    const severity = this.calculateSeverity(score);
    const deviation = Math.abs(transaction.amount - stats.mean);

    return {
      id: `anomaly-${transaction.id}-${Date.now()}`,
      transactionId: transaction.id,
      categoryId,
      type: 'amount',
      score,
      expectedValue: stats.mean,
      actualValue: Math.abs(transaction.amount),
      deviation,
      description: this.generateDescription(transaction, score, severity, method, stats),
      detectedAt: new Date(),
      severity,
      method,
      statisticalContext: {
        zScore,
        expectedLower: bounds?.expectedLower ?? stats.mean - 2 * stats.stdDev,
        expectedUpper: bounds?.expectedUpper ?? stats.mean + 2 * stats.stdDev,
        historicalMean: stats.mean,
        historicalStdDev: stats.stdDev
      },
      transactionContext: {
        merchantName: transaction.merchantName,
        category: categoryName,
        dayOfWeek: transaction.date.getDay(),
        hourOfDay: transaction.date.getHours()
      },
      recommendedAction: this.getRecommendedAction(severity, score),
      reviewed: false
    };
  }

  /**
   * Calculate severity level from score
   */
  private calculateSeverity(score: number): AnomalySeverity {
    const thresholds = this.config.severityThresholds;
    if (score >= thresholds.critical) return AnomalySeverity.CRITICAL;
    if (score >= thresholds.high) return AnomalySeverity.HIGH;
    if (score >= thresholds.medium) return AnomalySeverity.MEDIUM;
    return AnomalySeverity.LOW;
  }

  /**
   * Generate human-readable description
   */
  private generateDescription(
    transaction: SpendingTransaction,
    score: number,
    severity: AnomalySeverity,
    method: AnomalyDetectionMethod,
    stats: TransactionStatistics
  ): string {
    const amount = Math.abs(transaction.amount);
    const percentAbove = stats.mean !== 0 ? ((amount - stats.mean) / stats.mean * 100).toFixed(0) : '0';
    
    const methodNames: Record<AnomalyDetectionMethod, string> = {
      [AnomalyDetectionMethod.Z_SCORE]: 'statistical deviation',
      [AnomalyDetectionMethod.IQR]: 'interquartile range outlier',
      [AnomalyDetectionMethod.MOVING_AVERAGE]: 'moving average deviation',
      [AnomalyDetectionMethod.THRESHOLD]: 'threshold exceedance',
      [AnomalyDetectionMethod.PERCENTILE]: 'percentile outlier',
      [AnomalyDetectionMethod.ISOLATION_FOREST]: 'isolation forest anomaly',
      [AnomalyDetectionMethod.LOCAL_OUTLIER_FACTOR]: 'local outlier'
    };

    return `Transaction of $${amount.toFixed(2)} is ${percentAbove}% above average ($${stats.mean.toFixed(2)}). ` +
      `Detected via ${methodNames[method]}. Severity: ${severity}.`;
  }

  /**
   * Get recommended action based on severity
   */
  private getRecommendedAction(severity: AnomalySeverity, score: number): string {
    switch (severity) {
      case AnomalySeverity.CRITICAL:
        return 'Immediate review required. Consider flagging for fraud investigation.';
      case AnomalySeverity.HIGH:
        return 'Review transaction within 24 hours. Verify with user if needed.';
      case AnomalySeverity.MEDIUM:
        return 'Monitor for similar patterns. Review within the week.';
      case AnomalySeverity.LOW:
        return 'Log for pattern analysis. No immediate action needed.';
      default:
        return 'Review when convenient.';
    }
  }

  /**
   * Deduplicate anomalies by transaction ID (keep highest score)
   */
  private deduplicateAnomalies(anomalies: EnhancedAnomalyResult[]): EnhancedAnomalyResult[] {
    const byTransaction = new Map<string, EnhancedAnomalyResult>();
    
    for (const anomaly of anomalies) {
      const existing = byTransaction.get(anomaly.transactionId);
      if (!existing || anomaly.score > existing.score) {
        byTransaction.set(anomaly.transactionId, anomaly);
      }
    }

    return Array.from(byTransaction.values());
  }

  /**
   * Group transactions by category
   */
  private groupByCategory(transactions: SpendingTransaction[]): Map<string, SpendingTransaction[]> {
    const groups = new Map<string, SpendingTransaction[]>();
    
    for (const tx of transactions) {
      const existing = groups.get(tx.categoryId) || [];
      existing.push(tx);
      groups.set(tx.categoryId, existing);
    }

    return groups;
  }

  /**
   * Compute transaction statistics
   */
  private computeStatistics(amounts: number[]): TransactionStatistics {
    const sorted = [...amounts].sort((a, b) => a - b);
    const n = sorted.length;
    const sum = sorted.reduce((a, b) => a + b, 0);
    const mean = sum / n;
    const variance = sorted.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / n;
    const stdDev = Math.sqrt(variance);

    return {
      mean,
      stdDev,
      min: sorted[0],
      max: sorted[n - 1],
      q1: this.percentile(sorted, 25),
      q3: this.percentile(sorted, 75),
      p95: this.percentile(sorted, 95),
      p99: this.percentile(sorted, 99),
      p25: this.percentile(sorted, 25),
      iqr: this.percentile(sorted, 75) - this.percentile(sorted, 25)
    };
  }

  /**
   * Calculate percentile from sorted array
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
}

/**
 * Transaction statistics
 */
interface TransactionStatistics {
  mean: number;
  stdDev: number;
  min: number;
  max: number;
  q1: number;
  q3: number;
  p95: number;
  p99: number;
  p25: number;
  iqr: number;
}

/**
 * Factory function to create AnomalyDetectionService
 * 
 * @param config - Anomaly detection configuration
 * @param logger - Optional logger instance
 * @returns AnomalyDetectionService instance
 */
export function createAnomalyDetectionService(
  config: AnomalyDetectionConfig,
  logger?: AnomalyLogger
): AnomalyDetectionService {
  return new AnomalyDetectionService(config, logger);
}
