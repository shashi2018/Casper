/**
 * Casper Transaction Categorization Engine - Pattern Analyzer
 * 
 * Analyzes spending patterns across categories including trend detection,
 * anomaly identification, and predictive spending insights.
 * 
 * @module @casper/financial/categorization/services/pattern-analyzer
 */

import { PlaidTransaction } from '../../../integrations/plaid/types';
import {
  SpendingPattern,
  SpendingAnalysisSummary,
  AnomalyDetectionResult,
  BudgetVarianceResult,
  TrendAnalysisResult,
  PredictiveSpendingInsight,
  TimeSeriesDataPoint
} from '../types';
import { analyzeSpendingPatterns } from '../algorithms/spending-patterns';
import { analyzeTrends } from '../algorithms/trend-analysis';
import { detectAnomalies } from '../algorithms/anomaly-detection';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Pattern Analyzer configuration
 */
export interface PatternAnalyzerConfig {
  /** Minimum data points for analysis */
  minDataPoints: number;
  /** Anomaly detection sensitivity (0-1) */
  anomalySensitivity: number;
  /** Trend analysis window (days) */
  trendWindowDays: number;
  /** Prediction horizon (days) */
  predictionHorizonDays: number;
  /** Budget variance thresholds */
  budgetThresholds: {
    /** Warning threshold percentage */
    warningPercent: number;
    /** Critical threshold percentage */
    criticalPercent: number;
  };
}

/**
 * Default pattern analyzer configuration
 */
export const DEFAULT_PATTERN_ANALYZER_CONFIG: PatternAnalyzerConfig = {
  minDataPoints: 10,
  anomalySensitivity: 0.8,
  trendWindowDays: 90,
  predictionHorizonDays: 30,
  budgetThresholds: {
    warningPercent: 80,
    criticalPercent: 100
  }
};

/**
 * Budget configuration for a category
 */
export interface CategoryBudget {
  /** Category ID */
  categoryId: string;
  /** Budgeted amount for period */
  budgetedAmount: number;
  /** Budget period */
  period: 'daily' | 'weekly' | 'monthly' | 'yearly';
  /** Currency code */
  currency: string;
}

/**
 * Pattern Analyzer
 * 
 * Provides comprehensive spending pattern analysis:
 * - Spending by category analysis
 * - Trend detection
 * - Anomaly identification
 * - Budget variance analysis
 * - Predictive spending insights
 */
export class PatternAnalyzer {
  private config: PatternAnalyzerConfig;
  private budgets: Map<string, CategoryBudget>;
  private logger: ReturnType<typeof getLogger>;

  /**
   * Create a new pattern analyzer
   * 
   * @param config - Analyzer configuration
   */
  constructor(config: PatternAnalyzerConfig = DEFAULT_PATTERN_ANALYZER_CONFIG) {
    this.config = config;
    this.budgets = new Map();
    this.logger = getLogger();
  }

  /**
   * Update configuration
   * 
   * @param config - Partial configuration
   */
  updateConfig(config: Partial<PatternAnalyzerConfig>): void {
    this.config = { ...this.config, ...config };
    this.logger.debug('Pattern analyzer config updated');
  }

  /**
   * Set budgets for categories
   * 
   * @param budgets - Array of category budgets
   */
  setBudgets(budgets: CategoryBudget[]): void {
    this.budgets.clear();
    for (const budget of budgets) {
      this.budgets.set(budget.categoryId, budget);
    }
    this.logger.info('Budgets set', { count: budgets.length });
  }

  /**
   * Add or update a budget
   * 
   * @param budget - Budget to add
   */
  setBudget(budget: CategoryBudget): void {
    this.budgets.set(budget.categoryId, budget);
  }

  /**
   * Remove a budget
   * 
   * @param categoryId - Category ID
   */
  removeBudget(categoryId: string): void {
    this.budgets.delete(categoryId);
  }

  /**
   * Analyze spending patterns for a user
   * 
   * @param transactions - User transactions
   * @param userId - User ID
   * @param categoryMap - Category lookup
   * @param options - Analysis options
   * @returns Spending analysis summary
   */
  analyzeSpending(
    transactions: PlaidTransaction[],
    userId: string,
    categoryMap: Map<string, { name: string }>,
    options: {
      startDate?: Date;
      endDate?: Date;
    } = {}
  ): SpendingAnalysisSummary {
    // Filter transactions by date
    const filteredTransactions = this.filterTransactionsByDate(transactions, options.startDate, options.endDate);

    if (filteredTransactions.length < this.config.minDataPoints) {
      this.logger.warn('Insufficient data for spending analysis', {
        transactionCount: filteredTransactions.length,
        minRequired: this.config.minDataPoints
      });
    }

    // Calculate spending by category
    const spendingByCategory = this.calculateSpendingByCategory(filteredTransactions, categoryMap);

    // Calculate total spending
    const totalSpending = spendingByCategory.reduce((sum, c) => sum + c.amount, 0);

    // Calculate percentages
    for (const category of spendingByCategory) {
      category.percentage = totalSpending > 0 ? (category.amount / totalSpending) * 100 : 0;
    }

    // Analyze trends
    const trends = this.analyzeTrends(filteredTransactions, categoryMap);

    // Detect patterns
    const patterns = this.detectPatterns(filteredTransactions, categoryMap);

    // Detect anomalies
    const anomalies = this.detectAnomalies(filteredTransactions, categoryMap);

    // Calculate budget variance
    const budgetVariance = this.calculateBudgetVariance(spendingByCategory);

    const startDate = options.startDate || (filteredTransactions.length > 0 ? new Date(filteredTransactions[filteredTransactions.length - 1].date) : new Date());
    const endDate = options.endDate || (filteredTransactions.length > 0 ? new Date(filteredTransactions[0].date) : new Date());

    return {
      userId,
      period: { start: startDate, end: endDate },
      totalSpending,
      spendingByCategory,
      trends,
      patterns,
      anomalies,
      budgetVariance,
      generatedAt: new Date()
    };
  }

  /**
   * Filter transactions by date range
   */
  private filterTransactionsByDate(
    transactions: PlaidTransaction[],
    startDate?: Date,
    endDate?: Date
  ): PlaidTransaction[] {
    return transactions.filter(tx => {
      const txDate = new Date(tx.date);
      if (startDate && txDate < startDate) return false;
      if (endDate && txDate > endDate) return false;
      return true;
    });
  }

  /**
   * Calculate spending by category
   */
  private calculateSpendingByCategory(
    transactions: PlaidTransaction[],
    categoryMap: Map<string, { name: string }>
  ): Array<{
    categoryId: string;
    categoryName: string;
    amount: number;
    percentage: number;
    transactionCount: number;
    averageTransaction: number;
  }> {
    const categorySpending = new Map<string, { amount: number; count: number }>();

    for (const tx of transactions) {
      // Only count expenses (positive amounts)
      if (tx.amount <= 0) continue;

      // Use Plaid's personal finance category if available
      const categoryId = tx.personal_finance_category?.detailed?.toLowerCase() || 'uncategorized';
      const existing = categorySpending.get(categoryId) || { amount: 0, count: 0 };
      existing.amount += tx.amount;
      existing.count++;
      categorySpending.set(categoryId, existing);
    }

    return Array.from(categorySpending.entries()).map(([categoryId, data]) => ({
      categoryId,
      categoryName: categoryMap.get(categoryId)?.name || categoryId,
      amount: data.amount,
      percentage: 0,
      transactionCount: data.count,
      averageTransaction: data.count > 0 ? data.amount / data.count : 0
    })).sort((a, b) => b.amount - a.amount);
  }

  /**
   * Analyze spending trends
   */
  private analyzeTrends(
    transactions: PlaidTransaction[],
    categoryMap: Map<string, { name: string }>
  ): Array<{
    categoryId: string;
    categoryName: string;
    trend: 'increasing' | 'decreasing' | 'stable';
    changePercent: number;
    previousAmount: number;
    currentAmount: number;
  }> {
    if (transactions.length < this.config.minDataPoints) {
      return [];
    }

    // Sort by date
    const sorted = [...transactions].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    const midPoint = Math.floor(sorted.length / 2);

    const firstHalf = sorted.slice(0, midPoint);
    const secondHalf = sorted.slice(midPoint);

    // Calculate spending by category for each half
    const firstHalfSpending = this.calculateCategoryTotals(firstHalf);
    const secondHalfSpending = this.calculateCategoryTotals(secondHalf);

    const trends: Array<{
      categoryId: string;
      categoryName: string;
      trend: 'increasing' | 'decreasing' | 'stable';
      changePercent: number;
      previousAmount: number;
      currentAmount: number;
    }> = [];

    const allCategories = new Set([...firstHalfSpending.keys(), ...secondHalfSpending.keys()]);

    for (const categoryId of allCategories) {
      const previousAmount = firstHalfSpending.get(categoryId) || 0;
      const currentAmount = secondHalfSpending.get(categoryId) || 0;

      if (previousAmount === 0 && currentAmount === 0) continue;

      const changePercent = previousAmount > 0 
        ? ((currentAmount - previousAmount) / previousAmount) * 100 
        : 100;

      let trend: 'increasing' | 'decreasing' | 'stable';
      if (changePercent > 10) {
        trend = 'increasing';
      } else if (changePercent < -10) {
        trend = 'decreasing';
      } else {
        trend = 'stable';
      }

      trends.push({
        categoryId,
        categoryName: categoryMap.get(categoryId)?.name || categoryId,
        trend,
        changePercent,
        previousAmount,
        currentAmount
      });
    }

    return trends.sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent));
  }

  /**
   * Calculate category totals
   */
  private calculateCategoryTotals(transactions: PlaidTransaction[]): Map<string, number> {
    const totals = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.amount <= 0) continue;
      const categoryId = tx.personal_finance_category?.detailed?.toLowerCase() || 'uncategorized';
      totals.set(categoryId, (totals.get(categoryId) || 0) + tx.amount);
    }
    return totals;
  }

  /**
   * Detect spending patterns
   */
  private detectPatterns(
    transactions: PlaidTransaction[],
    categoryMap: Map<string, { name: string }>
  ): SpendingPattern[] {
    return analyzeSpendingPatterns(transactions, categoryMap, {
      minDataPoints: this.config.minDataPoints
    });
  }

  /**
   * Detect anomalies in spending
   */
  private detectAnomalies(
    transactions: PlaidTransaction[],
    categoryMap: Map<string, { name: string }>
  ): AnomalyDetectionResult[] {
    return detectAnomalies(transactions, categoryMap, {
      sensitivity: this.config.anomalySensitivity
    });
  }

  /**
   * Calculate budget variance
   */
  private calculateBudgetVariance(
    spendingByCategory: Array<{
      categoryId: string;
      categoryName: string;
      amount: number;
      percentage: number;
      transactionCount: number;
      averageTransaction: number;
    }>
  ): BudgetVarianceResult | undefined {
    if (this.budgets.size === 0) {
      return undefined;
    }

    const results: BudgetVarianceResult[] = [];

    for (const spending of spendingByCategory) {
      const budget = this.budgets.get(spending.categoryId);
      if (!budget) continue;

      // Normalize to monthly
      let monthlyBudget = budget.budgetedAmount;
      switch (budget.period) {
        case 'daily':
          monthlyBudget *= 30;
          break;
        case 'weekly':
          monthlyBudget *= 4.33;
          break;
        case 'yearly':
          monthlyBudget /= 12;
          break;
      }

      const variance = spending.amount - monthlyBudget;
      const variancePercent = monthlyBudget > 0 ? (variance / monthlyBudget) * 100 : 0;

      let status: 'under_budget' | 'on_track' | 'over_budget' | 'critical';
      if (variancePercent < 0) {
        status = 'under_budget';
      } else if (variancePercent < this.config.budgetThresholds.warningPercent) {
        status = 'on_track';
      } else if (variancePercent < this.config.budgetThresholds.criticalPercent) {
        status = 'over_budget';
      } else {
        status = 'critical';
      }

      // Calculate days remaining in month
      const now = new Date();
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      const daysRemaining = Math.max(0, Math.ceil((endOfMonth.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));
      const daysInMonth = endOfMonth.getDate();
      const daysElapsed = daysInMonth - daysRemaining;

      // Project spending
      const dailyRate = daysElapsed > 0 ? spending.amount / daysElapsed : spending.amount;
      const projectedSpending = dailyRate * daysInMonth;

      results.push({
        budgetId: `${spending.categoryId}_budget`,
        categoryId: spending.categoryId,
        budgetedAmount: monthlyBudget,
        actualSpending: spending.amount,
        variance,
        variancePercent,
        status,
        daysRemaining,
        projectedSpending,
        recommendations: this.generateBudgetRecommendations(status, variancePercent, projectedSpending, monthlyBudget)
      });
    }

    return results.length > 0 ? results[0] : undefined;
  }

  /**
   * Generate budget recommendations
   */
  private generateBudgetRecommendations(
    status: string,
    variancePercent: number,
    projectedSpending: number,
    budgetedAmount: number
  ): string[] {
    const recommendations: string[] = [];

    if (status === 'over_budget' || status === 'critical') {
      recommendations.push(`You are ${variancePercent.toFixed(1)}% over budget for this category`);
      recommendations.push(`Consider reducing spending by $${(projectedSpending - budgetedAmount).toFixed(2)} to stay within budget`);
    } else if (status === 'on_track') {
      recommendations.push(`You are approaching your budget limit. Monitor spending closely.`);
    } else {
      recommendations.push(`You are under budget. Great job managing your finances!`);
    }

    return recommendations;
  }

  /**
   * Get predictive spending insights
   * 
   * @param transactions - User transactions
   * @param categoryMap - Category lookup
   * @returns Array of predictive insights
   */
  getPredictiveInsights(
    transactions: PlaidTransaction[],
    categoryMap: Map<string, { name: string }>
  ): PredictiveSpendingInsight[] {
    if (transactions.length < this.config.minDataPoints) {
      return [];
    }

    const insights: PredictiveSpendingInsight[] = [];
    const categoryTotals = this.calculateCategoryTotals(transactions);

    // Calculate average daily spending per category
    const dates = transactions.map(tx => new Date(tx.date).getTime());
    const minDate = Math.min(...dates);
    const maxDate = Math.max(...dates);
    const daysSpan = Math.max(1, (maxDate - minDate) / (1000 * 60 * 60 * 24));

    for (const [categoryId, total] of categoryTotals.entries()) {
      const dailyAverage = total / daysSpan;
      const predictedMonthly = dailyAverage * 30;

      // Simple confidence interval based on variance
      const categoryTransactions = transactions.filter(tx => 
        (tx.personal_finance_category?.detailed?.toLowerCase() || 'uncategorized') === categoryId &&
        tx.amount > 0
      );

      const amounts = categoryTransactions.map(tx => tx.amount);
      const stdDev = this.calculateStandardDeviation(amounts);
      const marginOfError = stdDev * 1.96 / Math.sqrt(Math.max(1, amounts.length));

      insights.push({
        id: `insight_${categoryId}`,
        categoryId,
        categoryName: categoryMap.get(categoryId)?.name || categoryId,
        type: 'next_month',
        predictedAmount: predictedMonthly,
        confidenceInterval: {
          lower: Math.max(0, predictedMonthly - marginOfError * 30),
          upper: predictedMonthly + marginOfError * 30,
          confidence: 0.95
        },
        basis: `Based on ${amounts.length} transactions over ${Math.ceil(daysSpan)} days`,
        generatedAt: new Date()
      });
    }

    return insights.sort((a, b) => b.predictedAmount - a.predictedAmount);
  }

  /**
   * Calculate standard deviation
   */
  private calculateStandardDeviation(values: number[]): number {
    if (values.length < 2) return 0;
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const squaredDiffs = values.map(v => Math.pow(v - mean, 2));
    const variance = squaredDiffs.reduce((a, b) => a + b, 0) / (values.length - 1);
    return Math.sqrt(variance);
  }

  /**
   * Get time series data for a category
   * 
   * @param transactions - User transactions
   * @param categoryId - Category ID
   * @param granularity - Time granularity
   * @returns Time series data
   */
  getTimeSeriesData(
    transactions: PlaidTransaction[],
    categoryId: string,
    granularity: 'daily' | 'weekly' | 'monthly' = 'daily'
  ): TimeSeriesDataPoint[] {
    const categoryTransactions = transactions.filter(tx => 
      (tx.personal_finance_category?.detailed?.toLowerCase() || 'uncategorized') === categoryId &&
      tx.amount > 0
    );

    const dataPoints = new Map<string, number>();

    for (const tx of categoryTransactions) {
      const date = new Date(tx.date);
      let key: string;

      switch (granularity) {
        case 'daily':
          key = date.toISOString().split('T')[0];
          break;
        case 'weekly':
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay());
          key = weekStart.toISOString().split('T')[0];
          break;
        case 'monthly':
          key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
          break;
      }

      dataPoints.set(key, (dataPoints.get(key) || 0) + tx.amount);
    }

    return Array.from(dataPoints.entries())
      .map(([timestamp, value]) => ({
        timestamp: new Date(timestamp),
        value,
        categoryId
      }))
      .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }
}

/**
 * Create a new pattern analyzer
 */
export function createPatternAnalyzer(config?: PatternAnalyzerConfig): PatternAnalyzer {
  return new PatternAnalyzer(config);
}
