/**
 * Casper Financial Analytics Dashboard - Main Dashboard Service
 * 
 * Core service that orchestrates all dashboard components including
 * spending analysis, budget tracking, portfolio management, and goal tracking.
 * 
 * @module @casper/financial/dashboard/services/dashboard-service
 */

import { PlaidTransaction, PlaidAccount } from '../../../integrations/plaid/types';
import { TransactionCategory, SpendingAnalysisSummary } from '../../categorization/types';
import {
  DashboardOverview,
  DateRange,
  DashboardPeriod,
  DashboardConfig,
  CategorySpending,
  TransactionSummary,
  BudgetAlert,
  GoalProgressUpdate,
  DashboardDependencies
} from '../types';
import { DataAggregator, createDataAggregator } from '../utils/data-aggregator';
import { getDateRangeForPeriod, getPreviousPeriodRange, getDaysRemaining } from '../utils/period-calculator';
import { getDashboardConfig, getAlertLevel, getAlertMessage } from '../config';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Dashboard Service
 * 
 * Main service for the financial analytics dashboard.
 * Aggregates data from multiple sources and provides
 * unified dashboard data for Telegram display.
 */
export class DashboardService {
  private config: DashboardConfig;
  private dataAggregator: DataAggregator;
  private dependencies: DashboardDependencies;
  private logger: ReturnType<typeof getLogger>;

  constructor(
    dependencies: DashboardDependencies,
    config?: Partial<DashboardConfig>
  ) {
    this.dependencies = dependencies;
    this.config = getDashboardConfig(config);
    this.dataAggregator = createDataAggregator();
    this.logger = getLogger();
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<DashboardConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get dashboard overview for a user
   */
  async getDashboardOverview(
    userId: string,
    period: DashboardPeriod = this.config.defaultPeriod,
    customDays?: number
  ): Promise<DashboardOverview> {
    this.logger.info('Generating dashboard overview', { userId, period });

    try {
      // Fetch data from services
      const [accounts, transactions, categories] = await Promise.all([
        this.dependencies.accountService.getAccounts(userId),
        this.dependencies.transactionService.getTransactions(userId),
        this.dependencies.categorizationService.getCategories()
      ]);

      // Calculate date ranges
      const currentDateRange = getDateRangeForPeriod(period, new Date(), customDays);
      const previousDateRange = getPreviousPeriodRange(currentDateRange);

      // Filter transactions for current and previous periods
      const currentTransactions = this.dataAggregator.filterTransactionsByDate(transactions, currentDateRange);
      const previousTransactions = this.dataAggregator.filterTransactionsByDate(transactions, previousDateRange);

      // Calculate balances
      const totalBalance = this.dataAggregator.calculateTotalBalance(accounts);
      
      // Calculate income and expenses
      const { income: totalIncome, expenses: totalExpenses } = this.dataAggregator.calculateIncomeAndExpenses(currentTransactions);
      const { income: prevIncome, expenses: prevExpenses } = this.dataAggregator.calculateIncomeAndExpenses(previousTransactions);

      // Calculate net savings and rate
      const netSavings = totalIncome - totalExpenses;
      const savingsRate = this.dataAggregator.calculateSavingsRate(totalIncome, totalExpenses);

      // Calculate balance change
      const prevTotalBalance = this.dataAggregator.calculateTotalBalance(accounts); // Would need historical data
      const balanceChange = 0; // Placeholder - would need historical balance data
      const balanceChangePercent = 0;

      // Calculate spending by category
      const spendingByCategory = this.dataAggregator.calculateSpendingByCategory(
        currentTransactions,
        categories,
        previousTransactions
      );

      // Get recent transactions
      const recentTransactions = this.dataAggregator.getRecentTransactions(
        currentTransactions,
        categories,
        5
      );

      // Get budget alerts (placeholder - would need budget service)
      const budgetAlerts: BudgetAlert[] = [];

      // Get goal updates (placeholder - would need goal service)
      const goalUpdates: GoalProgressUpdate[] = [];

      const overview: DashboardOverview = {
        userId,
        period: currentDateRange,
        previousPeriod: previousDateRange,
        totalBalance,
        balanceChange,
        balanceChangePercent,
        totalIncome,
        totalExpenses,
        netSavings,
        savingsRate,
        spendingByCategory,
        recentTransactions,
        budgetAlerts,
        goalUpdates,
        generatedAt: new Date()
      };

      this.logger.info('Dashboard overview generated successfully', {
        userId,
        transactionCount: currentTransactions.length,
        categoryCount: spendingByCategory.length
      });

      return overview;
    } catch (error) {
      this.logger.error('Failed to generate dashboard overview', {
        userId,
        error: (error as Error).message
      });
      throw error;
    }
  }

  /**
   * Get spending analysis for a period
   */
  async getSpendingAnalysis(
    userId: string,
    period: DashboardPeriod = this.config.defaultPeriod,
    customDays?: number
  ): Promise<SpendingAnalysisSummary> {
    this.logger.info('Generating spending analysis', { userId, period });

    const [transactions, categories] = await Promise.all([
      this.dependencies.transactionService.getTransactions(userId),
      this.dependencies.categorizationService.getCategories()
    ]);

    const dateRange = getDateRangeForPeriod(period, new Date(), customDays);
    const filteredTransactions = this.dataAggregator.filterTransactionsByDate(transactions, dateRange);

    // Build category map for pattern analyzer
    const categoryMap = new Map<string, { name: string }>();
    for (const [id, cat] of categories.entries()) {
      categoryMap.set(id, { name: cat.name });
    }

    // Use pattern analyzer for comprehensive analysis
    const analysis = this.dependencies.patternAnalyzer.analyzeSpending(
      filteredTransactions,
      userId,
      categoryMap,
      {
        startDate: dateRange.startDate,
        endDate: dateRange.endDate
      }
    );

    return analysis;
  }

  /**
   * Get category spending breakdown
   */
  async getCategorySpending(
    userId: string,
    period: DashboardPeriod = this.config.defaultPeriod
  ): Promise<CategorySpending[]> {
    const [transactions, categories] = await Promise.all([
      this.dependencies.transactionService.getTransactions(userId),
      this.dependencies.categorizationService.getCategories()
    ]);

    const currentDateRange = getDateRangeForPeriod(period);
    const previousDateRange = getPreviousPeriodRange(currentDateRange);

    const currentTransactions = this.dataAggregator.filterTransactionsByDate(transactions, currentDateRange);
    const previousTransactions = this.dataAggregator.filterTransactionsByDate(transactions, previousDateRange);

    return this.dataAggregator.calculateSpendingByCategory(
      currentTransactions,
      categories,
      previousTransactions
    );
  }

  /**
   * Get recent transactions
   */
  async getRecentTransactions(
    userId: string,
    limit: number = 10
  ): Promise<TransactionSummary[]> {
    const [transactions, categories] = await Promise.all([
      this.dependencies.transactionService.getTransactions(userId),
      this.dependencies.categorizationService.getCategories()
    ]);

    // Sort by date and take most recent
    const sorted = [...transactions].sort((a, b) => 
      new Date(b.date).getTime() - new Date(a.date).getTime()
    );

    return this.dataAggregator.getRecentTransactions(
      sorted.slice(0, limit * 2), // Get more to filter by date range
      categories,
      limit
    );
  }

  /**
   * Get accounts summary
   */
  async getAccountsSummary(userId: string): Promise<{
    accounts: PlaidAccount[];
    totalBalance: number;
    totalAvailable: number;
  }> {
    const accounts = await this.dependencies.accountService.getAccounts(userId);
    
    return {
      accounts,
      totalBalance: this.dataAggregator.calculateTotalBalance(accounts),
      totalAvailable: this.dataAggregator.calculateAvailableBalance(accounts)
    };
  }

  /**
   * Get spending trend data
   */
  async getSpendingTrend(
    userId: string,
    months: number = 6
  ): Promise<Array<{ month: string; amount: number; transactionCount: number }>> {
    const transactions = await this.dependencies.transactionService.getTransactions(userId);
    
    // Group by month
    const monthlyData = this.dataAggregator.groupTransactionsByMonth(transactions);
    
    // Get last N months
    const result: Array<{ month: string; amount: number; transactionCount: number }> = [];
    const now = new Date();
    
    for (let i = months - 1; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const monthLabel = date.toLocaleString('en-US', { month: 'short', year: 'numeric' });
      
      const monthTransactions = monthlyData.get(monthKey) || [];
      const amount = monthTransactions
        .filter(tx => tx.amount > 0)
        .reduce((sum, tx) => sum + tx.amount, 0);
      
      result.push({
        month: monthLabel,
        amount,
        transactionCount: monthTransactions.length
      });
    }
    
    return result;
  }

  /**
   * Dispose of resources
   */
  dispose(): void {
    this.logger.info('Dashboard service disposed');
  }
}

/**
 * Create a new dashboard service instance
 */
export function createDashboardService(
  dependencies: DashboardDependencies,
  config?: Partial<DashboardConfig>
): DashboardService {
  return new DashboardService(dependencies, config);
}
