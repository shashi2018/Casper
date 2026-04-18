/**
 * Casper Financial Analytics Dashboard - Spending Analyzer Service
 * 
 * Service for analyzing spending patterns, trends, and providing
 * detailed spending breakdowns for different periods.
 * 
 * @module @casper/financial/dashboard/services/spending-analyzer
 */

import { PlaidTransaction } from '../../../integrations/plaid/types';
import { TransactionCategory } from '../../categorization/types';
import {
  SpendingTrendAnalysis,
  CategoryTrend,
  DateRange,
  DashboardPeriod,
  TrendDirection,
  SpendingPatternInsight,
  SpendingPrediction,
  MonthlyAverage,
  TimeSeriesPoint,
  DashboardConfig
} from '../types';
import { DataAggregator, createDataAggregator } from '../utils/data-aggregator';
import {
  getDateRangeForPeriod,
  getPreviousPeriodRange,
  getDaysInRange,
  splitIntoMonths,
  calculateSimpleGrowthRate,
  determineTrend,
  calculateMovingAverage
} from '../utils/period-calculator';
import { getDashboardConfig } from '../config';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Spending Analyzer Service
 * 
 * Provides comprehensive spending analysis including:
 * - Trend analysis across categories
 * - Pattern detection
 * - Spending predictions
 * - Monthly averages
 */
export class SpendingAnalyzer {
  private config: DashboardConfig;
  private dataAggregator: DataAggregator;
  private logger: ReturnType<typeof getLogger>;

  constructor(config?: Partial<DashboardConfig>) {
    this.config = getDashboardConfig(config);
    this.dataAggregator = createDataAggregator();
    this.logger = getLogger();
  }

  /**
   * Analyze spending trends for a user
   */
  async analyzeSpendingTrends(
    userId: string,
    transactions: PlaidTransaction[],
    categories: Map<string, TransactionCategory>,
    period: DashboardPeriod = this.config.defaultPeriod
  ): Promise<SpendingTrendAnalysis> {
    this.logger.info('Analyzing spending trends', { userId, period });

    const currentDateRange = getDateRangeForPeriod(period);
    const previousDateRange = getPreviousPeriodRange(currentDateRange);

    const currentTransactions = this.dataAggregator.filterTransactionsByDate(transactions, currentDateRange);
    const previousTransactions = this.dataAggregator.filterTransactionsByDate(transactions, previousDateRange);

    // Calculate category spending for both periods
    const currentSpending = this.dataAggregator.calculateSpendingByCategory(
      currentTransactions,
      categories
    );
    const previousSpending = this.dataAggregator.calculateSpendingByCategory(
      previousTransactions,
      categories
    );

    // Build previous spending map
    const previousMap = new Map<string, number>();
    for (const item of previousSpending) {
      previousMap.set(item.categoryId, item.amount);
    }

    // Calculate category trends
    const categoryTrends: CategoryTrend[] = currentSpending.map(current => {
      const previousAmount = previousMap.get(current.categoryId) || 0;
      const changePercent = previousAmount > 0
        ? ((current.amount - previousAmount) / previousAmount) * 100
        : 0;
      const trend = determineTrend(changePercent) as TrendDirection;

      // Get historical data points
      const history = this.getCategoryHistory(
        transactions,
        current.categoryId,
        categories
      );

      return {
        categoryId: current.categoryId,
        categoryName: current.categoryName,
        trend,
        currentAmount: current.amount,
        previousAmount,
        changePercent,
        history
      };
    });

    // Calculate overall trend
    const currentTotal = currentSpending.reduce((sum, c) => sum + c.amount, 0);
    const previousTotal = previousSpending.reduce((sum, c) => sum + c.amount, 0);
    const overallChangePercent = previousTotal > 0
      ? ((currentTotal - previousTotal) / previousTotal) * 100
      : 0;
    const overallTrend = determineTrend(overallChangePercent) as TrendDirection;

    // Calculate monthly averages
    const monthlyAverages = this.calculateMonthlyAverages(transactions, categories);

    // Detect patterns
    const patterns = this.detectSpendingPatterns(currentTransactions, categories);

    // Generate predictions
    const predictions = this.generateSpendingPredictions(categoryTrends);

    return {
      userId,
      period: currentDateRange,
      overallTrend,
      overallChangePercent,
      categoryTrends,
      monthlyAverages,
      patterns,
      predictions,
      generatedAt: new Date()
    };
  }

  /**
   * Get category history for trend visualization
   */
  private getCategoryHistory(
    transactions: PlaidTransaction[],
    categoryId: string,
    categories: Map<string, TransactionCategory>
  ): TimeSeriesPoint[] {
    const monthlyData = this.dataAggregator.groupTransactionsByMonth(transactions);
    const history: TimeSeriesPoint[] = [];

    for (const [monthKey, txs] of monthlyData.entries()) {
      const amount = txs
        .filter(tx => {
          const txCategoryId = this.getCategoryId(tx, categories);
          return txCategoryId === categoryId && tx.amount > 0;
        })
        .reduce((sum, tx) => sum + tx.amount, 0);

      if (amount > 0) {
        const [year, month] = monthKey.split('-');
        const date = new Date(parseInt(year), parseInt(month) - 1, 1);
        history.push({
          date,
          value: amount,
          label: monthKey
        });
      }
    }

    return history.sort((a, b) => a.date.getTime() - b.date.getTime());
  }

  /**
   * Calculate monthly averages
   */
  private calculateMonthlyAverages(
    transactions: PlaidTransaction[],
    categories: Map<string, TransactionCategory>
  ): MonthlyAverage[] {
    const monthlyData = this.dataAggregator.groupTransactionsByMonth(transactions);
    const result: MonthlyAverage[] = [];

    for (const [monthKey, txs] of monthlyData.entries()) {
      const [year, month] = monthKey.split('-');
      const date = new Date(parseInt(year), parseInt(month) - 1, 1);
      const monthName = date.toLocaleString('en-US', { month: 'long' });

      const expenses = txs.filter(tx => tx.amount > 0);
      const total = expenses.reduce((sum, tx) => sum + tx.amount, 0);
      const daysInMonth = new Date(parseInt(year), parseInt(month), 0).getDate();

      result.push({
        month: monthName,
        year: parseInt(year),
        averageDaily: daysInMonth > 0 ? total / daysInMonth : 0,
        total,
        transactionCount: expenses.length
      });
    }

    return result.sort((a, b) => b.year - a.year || b.month.localeCompare(a.month));
  }

  /**
   * Detect spending patterns
   */
  private detectSpendingPatterns(
    transactions: PlaidTransaction[],
    categories: Map<string, TransactionCategory>
  ): SpendingPatternInsight[] {
    const patterns: SpendingPatternInsight[] = [];
    const dailyData = this.dataAggregator.groupTransactionsByDay(transactions);

    // Detect recurring patterns
    const categoryTotals = new Map<string, { amount: number; count: number }>();
    for (const tx of transactions) {
      if (tx.amount <= 0) continue;
      const categoryId = this.getCategoryId(tx, categories);
      const existing = categoryTotals.get(categoryId) || { amount: 0, count: 0 };
      existing.amount += tx.amount;
      existing.count += 1;
      categoryTotals.set(categoryId, existing);
    }

    // Find categories with regular transactions
    for (const [categoryId, data] of categoryTotals.entries()) {
      const categoryName = categories.get(categoryId)?.name || categoryId;
      
      // Check for recurring pattern (multiple transactions)
      if (data.count >= 3) {
        patterns.push({
          type: 'recurring',
          description: `${categoryName} shows regular spending pattern (${data.count} transactions)`,
          categoryId,
          confidence: Math.min(data.count / 10, 1),
          data: { transactionCount: data.count, totalAmount: data.amount }
        });
      }
    }

    // Detect anomalies (unusually high spending days)
    const dailyTotals = Array.from(dailyData.entries()).map(([date, txs]) => ({
      date,
      total: txs.filter(tx => tx.amount > 0).reduce((sum, tx) => sum + tx.amount, 0)
    }));

    if (dailyTotals.length > 0) {
      const values = dailyTotals.map(d => d.total);
      const avg = values.reduce((sum, v) => sum + v, 0) / values.length;
      const stdDev = Math.sqrt(
        values.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / values.length
      );

      for (const day of dailyTotals) {
        if (day.total > avg + 2 * stdDev) {
          patterns.push({
            type: 'anomaly',
            description: `Unusually high spending on ${day.date}: $${day.total.toFixed(2)}`,
            confidence: Math.min((day.total - avg) / (3 * stdDev), 1),
            data: { date: day.date, amount: day.total, average: avg }
          });
        }
      }
    }

    return patterns;
  }

  /**
   * Generate spending predictions
   */
  private generateSpendingPredictions(
    categoryTrends: CategoryTrend[]
  ): SpendingPrediction[] {
    return categoryTrends.map(trend => {
      // Simple prediction based on trend
      const trendFactor = trend.trend === 'increasing' ? 1.1 :
                          trend.trend === 'decreasing' ? 0.9 : 1.0;
      
      const predictedAmount = trend.currentAmount * trendFactor;
      const confidence = Math.min(Math.abs(trend.changePercent) / 50, 0.9);

      return {
        categoryId: trend.categoryId,
        categoryName: trend.categoryName,
        predictedAmount,
        confidenceLow: predictedAmount * 0.8,
        confidenceHigh: predictedAmount * 1.2,
        confidence
      };
    });
  }

  /**
   * Get category ID from transaction
   */
  private getCategoryId(
    tx: PlaidTransaction,
    categories: Map<string, TransactionCategory>
  ): string {
    if (tx.personal_finance_category?.detailed) {
      return tx.personal_finance_category.detailed;
    }
    if (tx.category && tx.category.length > 0) {
      return tx.category[0];
    }
    return 'UNCATEGORIZED';
  }

  /**
   * Get spending breakdown by time period
   */
  getSpendingByTimePeriod(
    transactions: PlaidTransaction[],
    categories: Map<string, TransactionCategory>,
    period: 'day' | 'week' | 'month'
  ): Map<string, number> {
    let grouped: Map<string, PlaidTransaction[]>;

    switch (period) {
      case 'day':
        grouped = this.dataAggregator.groupTransactionsByDay(transactions);
        break;
      case 'week':
        grouped = this.dataAggregator.groupTransactionsByWeek(transactions);
        break;
      case 'month':
        grouped = this.dataAggregator.groupTransactionsByMonth(transactions);
        break;
    }

    const result = new Map<string, number>();
    for (const [key, txs] of grouped.entries()) {
      const total = txs.filter(tx => tx.amount > 0).reduce((sum, tx) => sum + tx.amount, 0);
      result.set(key, total);
    }

    return result;
  }

  /**
   * Get top spending categories
   */
  getTopSpendingCategories(
    transactions: PlaidTransaction[],
    categories: Map<string, TransactionCategory>,
    limit: number = 5
  ): Array<{ categoryId: string; categoryName: string; amount: number; count: number }> {
    const spendingByCategory = this.dataAggregator.calculateSpendingByCategory(transactions, categories);
    
    return spendingByCategory
      .slice(0, limit)
      .map(item => ({
        categoryId: item.categoryId,
        categoryName: item.categoryName,
        amount: item.amount,
        count: item.transactionCount
      }));
  }

  /**
   * Get spending comparison between two periods
   */
  getSpendingComparison(
    transactions: PlaidTransaction[],
    categories: Map<string, TransactionCategory>,
    currentPeriod: DateRange,
    previousPeriod: DateRange
  ): {
    current: { total: number; byCategory: Array<{ name: string; amount: number }> };
    previous: { total: number; byCategory: Array<{ name: string; amount: number }> };
    change: { total: number; percent: number };
  } {
    const currentTransactions = this.dataAggregator.filterTransactionsByDate(transactions, currentPeriod);
    const previousTransactions = this.dataAggregator.filterTransactionsByDate(transactions, previousPeriod);

    const currentSpending = this.dataAggregator.calculateSpendingByCategory(currentTransactions, categories);
    const previousSpending = this.dataAggregator.calculateSpendingByCategory(previousTransactions, categories);

    const currentTotal = currentSpending.reduce((sum, c) => sum + c.amount, 0);
    const previousTotal = previousSpending.reduce((sum, c) => sum + c.amount, 0);

    return {
      current: {
        total: currentTotal,
        byCategory: currentSpending.map(c => ({ name: c.categoryName, amount: c.amount }))
      },
      previous: {
        total: previousTotal,
        byCategory: previousSpending.map(c => ({ name: c.categoryName, amount: c.amount }))
      },
      change: {
        total: currentTotal - previousTotal,
        percent: previousTotal > 0 ? ((currentTotal - previousTotal) / previousTotal) * 100 : 0
      }
    };
  }
}

/**
 * Create a new spending analyzer instance
 */
export function createSpendingAnalyzer(config?: Partial<DashboardConfig>): SpendingAnalyzer {
  return new SpendingAnalyzer(config);
}
