/**
 * Casper Transaction Categorization Engine - Anomaly Detection Algorithm
 * 
 * Algorithms for detecting anomalous transactions based on amount,
 * frequency, timing, and spending pattern deviations.
 * 
 * @module @casper/financial/categorization/algorithms/anomaly-detection
 */

import { PlaidTransaction } from '../../../integrations/plaid/types';
import { AnomalyDetectionResult } from '../types';

/**
 * Anomaly detection options
 */
export interface AnomalyDetectionOptions {
  /** Sensitivity level (0-1, higher = more sensitive) */
  sensitivity: number;
  /** Minimum transactions for statistical analysis */
  minTransactions: number;
  /** Z-score threshold for anomaly detection */
  zScoreThreshold: number;
  /** Consider amount anomalies */
  detectAmountAnomalies: boolean;
  /** Consider frequency anomalies */
  detectFrequencyAnomalies: boolean;
  /** Consider timing anomalies */
  detectTimingAnomalies: boolean;
}

/**
 * Default anomaly detection options
 */
export const DEFAULT_ANOMALY_DETECTION_OPTIONS: AnomalyDetectionOptions = {
  sensitivity: 0.8,
  minTransactions: 10,
  zScoreThreshold: 2.5,
  detectAmountAnomalies: true,
  detectFrequencyAnomalies: true,
  detectTimingAnomalies: true
};

/**
 * Detect anomalies in transactions
 * 
 * @param transactions - Array of transactions
 * @param categoryMap - Category lookup
 * @param options - Detection options
 * @returns Array of anomaly detection results
 */
export function detectAnomalies(
  transactions: PlaidTransaction[],
  categoryMap: Map<string, { name: string }>,
  options: Partial<AnomalyDetectionOptions> = {}
): AnomalyDetectionResult[] {
  const opts = { ...DEFAULT_ANOMALY_DETECTION_OPTIONS, ...options };
  const anomalies: AnomalyDetectionResult[] = [];

  // Adjust z-score threshold based on sensitivity
  const adjustedThreshold = opts.zScoreThreshold * (1.5 - opts.sensitivity);

  // Group transactions by category
  const categoryTransactions = groupByCategory(transactions);

  for (const [categoryId, txs] of categoryTransactions.entries()) {
    if (txs.length < opts.minTransactions) continue;

    // Detect amount anomalies
    if (opts.detectAmountAnomalies) {
      const amountAnomalies = detectAmountAnomalies(categoryId, txs, categoryMap, adjustedThreshold);
      anomalies.push(...amountAnomalies);
    }

    // Detect frequency anomalies
    if (opts.detectFrequencyAnomalies) {
      const frequencyAnomalies = detectFrequencyAnomalies(categoryId, txs, categoryMap, adjustedThreshold);
      anomalies.push(...frequencyAnomalies);
    }

    // Detect timing anomalies
    if (opts.detectTimingAnomalies) {
      const timingAnomalies = detectTimingAnomalies(categoryId, txs, categoryMap, adjustedThreshold);
      anomalies.push(...timingAnomalies);
    }
  }

  // Sort by anomaly score (highest first)
  return anomalies.sort((a, b) => b.score - a.score);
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
 * Detect amount anomalies using z-score
 */
function detectAmountAnomalies(
  categoryId: string,
  transactions: PlaidTransaction[],
  categoryMap: Map<string, { name: string }>,
  threshold: number
): AnomalyDetectionResult[] {
  const anomalies: AnomalyDetectionResult[] = [];
  
  // Get positive amounts (expenses)
  const amounts = transactions
    .filter(tx => tx.amount > 0)
    .map(tx => tx.amount);

  if (amounts.length < 5) return anomalies;

  // Calculate mean and standard deviation
  const mean = amounts.reduce((a, b) => a + b, 0) / amounts.length;
  const stdDev = calculateStandardDeviation(amounts);

  if (stdDev === 0) return anomalies;

  // Check each transaction
  for (const tx of transactions) {
    if (tx.amount <= 0) continue;

    const zScore = Math.abs(tx.amount - mean) / stdDev;

    if (zScore > threshold) {
      const score = Math.min(1, zScore / (threshold * 2));
      
      anomalies.push({
        id: `amount_anomaly_${tx.transaction_id}`,
        transactionId: tx.transaction_id,
        categoryId,
        type: 'amount',
        score,
        expectedValue: mean,
        actualValue: tx.amount,
        deviation: zScore,
        description: `Unusual amount: $${tx.amount.toFixed(2)} (expected ~$${mean.toFixed(2)}, z-score: ${zScore.toFixed(2)})`,
        detectedAt: new Date()
      });
    }
  }

  return anomalies;
}

/**
 * Detect frequency anomalies (unusual transaction frequency)
 */
function detectFrequencyAnomalies(
  categoryId: string,
  transactions: PlaidTransaction[],
  categoryMap: Map<string, { name: string }>,
  threshold: number
): AnomalyDetectionResult[] {
  const anomalies: AnomalyDetectionResult[] = [];

  // Sort by date
  const sorted = [...transactions].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  if (sorted.length < 5) return anomalies;

  // Calculate intervals between transactions
  const intervals: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const daysDiff = (new Date(sorted[i].date).getTime() - new Date(sorted[i - 1].date).getTime()) / (1000 * 60 * 60 * 24);
    intervals.push(daysDiff);
  }

  if (intervals.length < 3) return anomalies;

  // Calculate mean and std dev of intervals
  const meanInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const stdDev = calculateStandardDeviation(intervals);

  if (stdDev === 0) return anomalies;

  // Check for unusual gaps
  for (let i = 0; i < intervals.length; i++) {
    const zScore = Math.abs(intervals[i] - meanInterval) / stdDev;

    if (zScore > threshold) {
      const score = Math.min(1, zScore / (threshold * 2));
      const tx = sorted[i + 1];

      anomalies.push({
        id: `frequency_anomaly_${tx.transaction_id}`,
        transactionId: tx.transaction_id,
        categoryId,
        type: 'frequency',
        score,
        expectedValue: meanInterval,
        actualValue: intervals[i],
        deviation: zScore,
        description: `Unusual time gap: ${Math.round(intervals[i])} days since last transaction (expected ~${Math.round(meanInterval)} days)`,
        detectedAt: new Date()
      });
    }
  }

  return anomalies;
}

/**
 * Detect timing anomalies (unusual time of day/week/month)
 */
function detectTimingAnomalies(
  categoryId: string,
  transactions: PlaidTransaction[],
  categoryMap: Map<string, { name: string }>,
  threshold: number
): AnomalyDetectionResult[] {
  const anomalies: AnomalyDetectionResult[] = [];

  // Analyze day-of-week distribution
  const dayOfWeekCounts = new Map<number, number>();
  const hourOfDayCounts = new Map<number, number>();

  for (const tx of transactions) {
    const date = new Date(tx.date);
    const dayOfWeek = date.getDay();
    const hour = date.getHours();

    dayOfWeekCounts.set(dayOfWeek, (dayOfWeekCounts.get(dayOfWeek) || 0) + 1);
    hourOfDayCounts.set(hour, (hourOfDayCounts.get(hour) || 0) + 1);
  }

  const totalTransactions = transactions.length;

  // Check for unusual day-of-week patterns
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  
  for (const tx of transactions) {
    const date = new Date(tx.date);
    const dayOfWeek = date.getDay();
    const dayCount = dayOfWeekCounts.get(dayOfWeek) || 0;
    const expectedCount = totalTransactions / 7;
    
    // Calculate how unusual this day is
    const dayDeviation = Math.abs(dayCount - expectedCount) / expectedCount;
    
    // Check if this is a particularly unusual day for this category
    if (dayCount < totalTransactions * 0.05 && totalTransactions > 10) {
      const score = Math.min(1, (1 - dayCount / totalTransactions) * 2);
      
      if (score > 0.5) {
        anomalies.push({
          id: `timing_anomaly_${tx.transaction_id}`,
          transactionId: tx.transaction_id,
          categoryId,
          type: 'timing',
          score,
          expectedValue: expectedCount,
          actualValue: dayCount,
          deviation: dayDeviation,
          description: `Unusual transaction day: ${dayNames[dayOfWeek]} (only ${((dayCount / totalTransactions) * 100).toFixed(1)}% of transactions occur on this day)`,
          detectedAt: new Date()
        });
      }
    }
  }

  return anomalies;
}

/**
 * Calculate standard deviation
 */
function calculateStandardDeviation(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const squaredDiffs = values.map(v => Math.pow(v - mean, 2));
  const variance = squaredDiffs.reduce((a, b) => a + b, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

/**
 * Detect pattern break anomalies (sudden change in spending behavior)
 * 
 * @param transactions - Array of transactions
 * @param categoryMap - Category lookup
 * @param windowSize - Window size for comparison
 * @returns Array of pattern break anomalies
 */
export function detectPatternBreaks(
  transactions: PlaidTransaction[],
  categoryMap: Map<string, { name: string }>,
  windowSize: number = 10
): AnomalyDetectionResult[] {
  const anomalies: AnomalyDetectionResult[] = [];
  const categoryTransactions = groupByCategory(transactions);

  for (const [categoryId, txs] of categoryTransactions.entries()) {
    if (txs.length < windowSize * 2) continue;

    // Sort by date
    const sorted = [...txs].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    // Compare recent window to historical window
    const recent = sorted.slice(-windowSize);
    const historical = sorted.slice(-windowSize * 2, -windowSize);

    const recentAvg = recent.reduce((sum, tx) => sum + Math.abs(tx.amount), 0) / recent.length;
    const historicalAvg = historical.reduce((sum, tx) => sum + Math.abs(tx.amount), 0) / historical.length;

    if (historicalAvg === 0) continue;

    const changeRatio = Math.abs(recentAvg - historicalAvg) / historicalAvg;

    if (changeRatio > 0.5) {
      const direction = recentAvg > historicalAvg ? 'increased' : 'decreased';
      
      anomalies.push({
        id: `pattern_break_${categoryId}`,
        transactionId: sorted[sorted.length - 1].transaction_id,
        categoryId,
        type: 'pattern_break',
        score: Math.min(1, changeRatio),
        expectedValue: historicalAvg,
        actualValue: recentAvg,
        deviation: changeRatio,
        description: `Spending pattern ${direction} by ${(changeRatio * 100).toFixed(1)}% in recent transactions`,
        detectedAt: new Date()
      });
    }
  }

  return anomalies;
}
