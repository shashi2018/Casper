/**
 * Casper Financial Analytics Dashboard - Data Aggregator
 * 
 * Aggregates financial data from multiple sources (Plaid, categorization engine)
 * and provides unified data access for dashboard components.
 * 
 * @module @casper/financial/dashboard/utils/data-aggregator
 */

import { PlaidTransaction, PlaidAccount, PlaidAccountBalance } from '../../../integrations/plaid/types';
import { TransactionCategory, SpendingAnalysisSummary } from '../../categorization/types';
import { DateRange, CategorySpending, TransactionSummary, DashboardPeriod } from '../types';
import { getCategoryEmoji } from '../config';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Aggregated financial data for a user
 */
export interface AggregatedFinancialData {
  /** User ID */
  userId: string;
  /** Accounts */
  accounts: PlaidAccount[];
  /** Transactions */
  transactions: PlaidTransaction[];
  /** Categories */
  categories: Map<string, TransactionCategory>;
  /** Date range */
  dateRange: DateRange;
  /** Aggregated at */
  aggregatedAt: Date;
}

/**
 * Data Aggregator
 * 
 * Aggregates and processes financial data from multiple sources
 * to provide unified data for dashboard components.
 */
export class DataAggregator {
  private logger: ReturnType<typeof getLogger>;

  constructor() {
    this.logger = getLogger();
  }

  /**
   * Aggregate financial data for a user
   */
  async aggregateData(
    userId: string,
    accounts: PlaidAccount[],
    transactions: PlaidTransaction[],
    categories: Map<string, TransactionCategory>,
    dateRange: DateRange
  ): Promise<AggregatedFinancialData> {
    this.logger.info('Aggregating financial data', {
      userId,
      accountCount: accounts.length,
      transactionCount: transactions.length,
      categoryCount: categories.size
    });

    // Filter transactions by date range
    const filteredTransactions = this.filterTransactionsByDate(transactions, dateRange);

    return {
      userId,
      accounts,
      transactions: filteredTransactions,
      categories,
      dateRange,
      aggregatedAt: new Date()
    };
  }

  /**
   * Filter transactions by date range
   */
  filterTransactionsByDate(
    transactions: PlaidTransaction[],
    dateRange: DateRange
  ): PlaidTransaction[] {
    return transactions.filter(tx => {
      const txDate = new Date(tx.date);
      return txDate >= dateRange.startDate && txDate <= dateRange.endDate;
    });
  }

  /**
   * Calculate total balance across all accounts
   */
  calculateTotalBalance(accounts: PlaidAccount[]): number {
    return accounts.reduce((total, account) => {
      const balance = account.balances?.current || 0;
      return total + balance;
    }, 0);
  }

  /**
   * Calculate total available balance
   */
  calculateAvailableBalance(accounts: PlaidAccount[]): number {
    return accounts.reduce((total, account) => {
      const balance = account.balances?.available || 0;
      return total + balance;
    }, 0);
  }

  /**
   * Calculate spending by category
   */
  calculateSpendingByCategory(
    transactions: PlaidTransaction[],
    categories: Map<string, TransactionCategory>,
    previousTransactions?: PlaidTransaction[]
  ): CategorySpending[] {
    const categoryMap = new Map<string, {
      name: string;
      amount: number;
      count: number;
      icon?: string;
      color?: string;
    }>();

    // Process current transactions
    for (const tx of transactions) {
      // Only count expenses (positive amounts are debits/expenses in Plaid)
      if (tx.amount <= 0) continue;

      const categoryId = this.getCategoryId(tx, categories);
      const existing = categoryMap.get(categoryId) || {
        name: this.getCategoryName(tx, categories),
        amount: 0,
        count: 0,
        icon: getCategoryEmoji(this.getCategoryName(tx, categories)),
        color: undefined
      };

      existing.amount += tx.amount;
      existing.count += 1;
      categoryMap.set(categoryId, existing);
    }

    // Calculate previous period amounts
    const previousAmounts = new Map<string, number>();
    if (previousTransactions) {
      for (const tx of previousTransactions) {
        if (tx.amount <= 0) continue;
        const categoryId = this.getCategoryId(tx, categories);
        previousAmounts.set(
          categoryId,
          (previousAmounts.get(categoryId) || 0) + tx.amount
        );
      }
    }

    // Calculate totals for percentages
    const totalSpending = Array.from(categoryMap.values()).reduce((sum, c) => sum + c.amount, 0);

    // Build result
    const result: CategorySpending[] = [];
    for (const [categoryId, data] of categoryMap.entries()) {
      const previousAmount = previousAmounts.get(categoryId) || 0;
      const changeAmount = data.amount - previousAmount;
      const changePercent = previousAmount > 0
        ? (changeAmount / previousAmount) * 100
        : 0;

      let trend: 'increasing' | 'decreasing' | 'stable' = 'stable';
      if (changePercent > 5) trend = 'increasing';
      else if (changePercent < -5) trend = 'decreasing';

      result.push({
        categoryId,
        categoryName: data.name,
        categoryIcon: data.icon,
        categoryColor: data.color,
        amount: data.amount,
        percentage: totalSpending > 0 ? (data.amount / totalSpending) * 100 : 0,
        transactionCount: data.count,
        averageTransaction: data.count > 0 ? data.amount / data.count : 0,
        previousAmount,
        changeAmount,
        changePercent,
        trend
      });
    }

    // Sort by amount descending
    return result.sort((a, b) => b.amount - a.amount);
  }

  /**
   * Get category ID from transaction
   */
  private getCategoryId(
    tx: PlaidTransaction,
    categories: Map<string, TransactionCategory>
  ): string {
    // Try to get from personal finance category first
    if (tx.personal_finance_category?.detailed) {
      return tx.personal_finance_category.detailed;
    }
    // Fall back to legacy category
    if (tx.category && tx.category.length > 0) {
      return tx.category[0];
    }
    return 'UNCATEGORIZED';
  }

  /**
   * Get category name from transaction
   */
  private getCategoryName(
    tx: PlaidTransaction,
    categories: Map<string, TransactionCategory>
  ): string {
    const categoryId = this.getCategoryId(tx, categories);
    const category = categories.get(categoryId);
    if (category) {
      return category.name;
    }
    // Use Plaid category as fallback
    if (tx.personal_finance_category?.detailed) {
      return tx.personal_finance_category.detailed.replace(/_/g, ' ');
    }
    if (tx.category && tx.category.length > 0) {
      return tx.category[0];
    }
    return 'Other';
  }

  /**
   * Calculate income and expenses
   */
  calculateIncomeAndExpenses(
    transactions: PlaidTransaction[]
  ): { income: number; expenses: number } {
    let income = 0;
    let expenses = 0;

    for (const tx of transactions) {
      // In Plaid, negative amounts are credits (income), positive are debits (expenses)
      if (tx.amount < 0) {
        income += Math.abs(tx.amount);
      } else if (tx.amount > 0) {
        expenses += tx.amount;
      }
    }

    return { income, expenses };
  }

  /**
   * Get recent transactions
   */
  getRecentTransactions(
    transactions: PlaidTransaction[],
    categories: Map<string, TransactionCategory>,
    limit: number = 10
  ): TransactionSummary[] {
    // Sort by date descending
    const sorted = [...transactions].sort((a, b) => {
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });

    return sorted.slice(0, limit).map(tx => ({
      id: tx.transaction_id,
      merchantName: tx.merchant_name || tx.name,
      category: this.getCategoryName(tx, categories),
      amount: -tx.amount, // Negate for display (negative = expense)
      currency: tx.iso_currency_code,
      date: new Date(tx.date),
      pending: tx.pending,
      icon: getCategoryEmoji(this.getCategoryName(tx, categories))
    }));
  }

  /**
   * Calculate savings rate
   */
  calculateSavingsRate(income: number, expenses: number): number {
    if (income === 0) return 0;
    return ((income - expenses) / income) * 100;
  }

  /**
   * Group transactions by day
   */
  groupTransactionsByDay(
    transactions: PlaidTransaction[]
  ): Map<string, PlaidTransaction[]> {
    const grouped = new Map<string, PlaidTransaction[]>();

    for (const tx of transactions) {
      const dateKey = tx.date;
      const existing = grouped.get(dateKey) || [];
      existing.push(tx);
      grouped.set(dateKey, existing);
    }

    return grouped;
  }

  /**
   * Group transactions by week
   */
  groupTransactionsByWeek(
    transactions: PlaidTransaction[]
  ): Map<string, PlaidTransaction[]> {
    const grouped = new Map<string, PlaidTransaction[]>();

    for (const tx of transactions) {
      const date = new Date(tx.date);
      const weekStart = this.getWeekStartDate(date);
      const weekKey = weekStart.toISOString().split('T')[0];
      const existing = grouped.get(weekKey) || [];
      existing.push(tx);
      grouped.set(weekKey, existing);
    }

    return grouped;
  }

  /**
   * Group transactions by month
   */
  groupTransactionsByMonth(
    transactions: PlaidTransaction[]
  ): Map<string, PlaidTransaction[]> {
    const grouped = new Map<string, PlaidTransaction[]>();

    for (const tx of transactions) {
      const date = new Date(tx.date);
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const existing = grouped.get(monthKey) || [];
      existing.push(tx);
      grouped.set(monthKey, existing);
    }

    return grouped;
  }

  /**
   * Get week start date
   */
  private getWeekStartDate(date: Date): Date {
    const result = new Date(date);
    result.setDate(result.getDate() - result.getDay()); // Start of week (Sunday)
    return result;
  }

  /**
   * Calculate daily spending averages
   */
  calculateDailySpendingAverages(
    transactions: PlaidTransaction[],
    dateRange: DateRange
  ): Map<string, number> {
    const grouped = this.groupTransactionsByDay(transactions);
    const averages = new Map<string, number>();

    for (const [date, txs] of grouped.entries()) {
      const total = txs.reduce((sum, tx) => sum + (tx.amount > 0 ? tx.amount : 0), 0);
      averages.set(date, total);
    }

    return averages;
  }

  /**
   * Get transactions by type
   */
  getTransactionsByType(
    transactions: PlaidTransaction[],
    type: 'income' | 'expense' | 'transfer'
  ): PlaidTransaction[] {
    return transactions.filter(tx => {
      switch (type) {
        case 'income':
          return tx.amount < 0;
        case 'expense':
          return tx.amount > 0;
        case 'transfer':
          return tx.transaction_type === 'transfer';
        default:
          return true;
      }
    });
  }

  /**
   * Calculate balance change between periods
   */
  calculateBalanceChange(
    currentBalance: number,
    previousBalance: number
  ): { change: number; changePercent: number } {
    const change = currentBalance - previousBalance;
    const changePercent = previousBalance !== 0
      ? (change / Math.abs(previousBalance)) * 100
      : 0;

    return { change, changePercent };
  }
}

/**
 * Create a new data aggregator instance
 */
export function createDataAggregator(): DataAggregator {
  return new DataAggregator();
}
