/**
 * Casper Financial Analytics Dashboard - Budget Tracker Service
 * 
 * Service for managing budgets, tracking spending against budgets,
 * and generating budget alerts when thresholds are reached.
 * 
 * @module @casper/financial/dashboard/services/budget-tracker
 */

import { PlaidTransaction } from '../../../integrations/plaid/types';
import { TransactionCategory } from '../../categorization/types';
import {
  Budget,
  BudgetStatus,
  BudgetAlert,
  DateRange,
  DashboardPeriod,
  DashboardConfig
} from '../types';
import { DataAggregator, createDataAggregator } from '../utils/data-aggregator';
import {
  getDateRangeForPeriod,
  getDaysRemaining,
  getDaysInRange,
  projectEndOfPeriodSpending,
  calculateDailyAverage
} from '../utils/period-calculator';
import {
  getDashboardConfig,
  getAlertLevel,
  getAlertMessage,
  ALERT_THRESHOLD_LABELS
} from '../config';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Budget Tracker Service
 * 
 * Manages budget creation, monitoring, and alert generation:
 * - Budget CRUD operations
 * - Real-time budget monitoring
 * - Threshold-based alerts
 * - Budget variance analysis
 * - Spending projections
 */
export class BudgetTracker {
  private config: DashboardConfig;
  private dataAggregator: DataAggregator;
  private logger: ReturnType<typeof getLogger>;
  private budgets: Map<string, Budget>;

  constructor(config?: Partial<DashboardConfig>) {
    this.config = getDashboardConfig(config);
    this.dataAggregator = createDataAggregator();
    this.logger = getLogger();
    this.budgets = new Map();
  }

  /**
   * Create a new budget
   */
  createBudget(budget: Omit<Budget, 'id' | 'createdAt' | 'updatedAt'>): Budget {
    const newBudget: Budget = {
      ...budget,
      id: `budget_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    this.budgets.set(newBudget.id, newBudget);
    this.logger.info('Budget created', { budgetId: newBudget.id, categoryId: newBudget.categoryId });

    return newBudget;
  }

  /**
   * Update an existing budget
   */
  updateBudget(budgetId: string, updates: Partial<Budget>): Budget | null {
    const existing = this.budgets.get(budgetId);
    if (!existing) {
      this.logger.warn('Budget not found for update', { budgetId });
      return null;
    }

    const updated: Budget = {
      ...existing,
      ...updates,
      updatedAt: new Date()
    };

    this.budgets.set(budgetId, updated);
    this.logger.info('Budget updated', { budgetId });

    return updated;
  }

  /**
   * Delete a budget
   */
  deleteBudget(budgetId: string): boolean {
    const deleted = this.budgets.delete(budgetId);
    if (deleted) {
      this.logger.info('Budget deleted', { budgetId });
    }
    return deleted;
  }

  /**
   * Get a budget by ID
   */
  getBudget(budgetId: string): Budget | undefined {
    return this.budgets.get(budgetId);
  }

  /**
   * Get all budgets for a user
   */
  getUserBudgets(userId: string): Budget[] {
    return Array.from(this.budgets.values()).filter(b => b.userId === userId && b.isActive);
  }

  /**
   * Get budgets by category
   */
  getBudgetsByCategory(userId: string, categoryId: string): Budget[] {
    return this.getUserBudgets(userId).filter(b => b.categoryId === categoryId);
  }

  /**
   * Get budget status for a specific budget
   */
  async getBudgetStatus(
    budgetId: string,
    transactions: PlaidTransaction[],
    categories: Map<string, TransactionCategory>
  ): Promise<BudgetStatus | null> {
    const budget = this.budgets.get(budgetId);
    if (!budget) {
      this.logger.warn('Budget not found', { budgetId });
      return null;
    }

    const dateRange = this.getBudgetDateRange(budget);
    const filteredTransactions = this.dataAggregator.filterTransactionsByDate(transactions, dateRange);

    // Calculate spent amount
    let spentAmount = 0;
    if (budget.categoryId) {
      // Category-specific budget
      const categorySpending = this.dataAggregator.calculateSpendingByCategory(filteredTransactions, categories);
      const categoryData = categorySpending.find(c => c.categoryId === budget.categoryId);
      spentAmount = categoryData?.amount || 0;
    } else {
      // Overall budget
      const { expenses } = this.dataAggregator.calculateIncomeAndExpenses(filteredTransactions);
      spentAmount = expenses;
    }

    const remainingAmount = budget.amount - spentAmount;
    const usagePercent = (spentAmount / budget.amount) * 100;
    const daysRemaining = getDaysRemaining(dateRange);
    const projectedSpending = projectEndOfPeriodSpending(spentAmount, dateRange);
    const dailyAverage = calculateDailyAverage(spentAmount, dateRange);

    // Determine status
    let status: 'on_track' | 'warning' | 'critical' | 'exceeded' = 'on_track';
    if (usagePercent >= 100) status = 'exceeded';
    else if (usagePercent >= 90) status = 'critical';
    else if (usagePercent >= 75) status = 'warning';

    // Check thresholds reached
    const thresholdsReached = budget.alertThresholds.filter(t => usagePercent >= t);

    // Generate recommendations
    const recommendations = this.generateRecommendations(
      budget,
      spentAmount,
      usagePercent,
      daysRemaining,
      projectedSpending,
      status
    );

    return {
      budgetId: budget.id,
      categoryId: budget.categoryId,
      categoryName: budget.categoryName || 'Overall',
      budgetAmount: budget.amount,
      spentAmount,
      remainingAmount,
      usagePercent,
      period: dateRange,
      dailyAverage,
      projectedSpending,
      daysRemaining,
      thresholdsReached,
      status,
      recommendations
    };
  }

  /**
   * Get all budget statuses for a user
   */
  async getAllBudgetStatuses(
    userId: string,
    transactions: PlaidTransaction[],
    categories: Map<string, TransactionCategory>
  ): Promise<BudgetStatus[]> {
    const userBudgets = this.getUserBudgets(userId);
    const statuses: BudgetStatus[] = [];

    for (const budget of userBudgets) {
      const status = await this.getBudgetStatus(budget.id, transactions, categories);
      if (status) {
        statuses.push(status);
      }
    }

    return statuses.sort((a, b) => b.usagePercent - a.usagePercent);
  }

  /**
   * Check for budget alerts
   */
  async checkBudgetAlerts(
    userId: string,
    transactions: PlaidTransaction[],
    categories: Map<string, TransactionCategory>
  ): Promise<BudgetAlert[]> {
    const userBudgets = this.getUserBudgets(userId);
    const alerts: BudgetAlert[] = [];

    for (const budget of userBudgets) {
      const status = await this.getBudgetStatus(budget.id, transactions, categories);
      if (!status) continue;

      // Check each threshold
      for (const threshold of budget.alertThresholds) {
        if (status.usagePercent >= threshold && !status.thresholdsReached.includes(threshold - 1)) {
          const alertLevel = getAlertLevel(status.usagePercent);
          const message = getAlertMessage(
            status.categoryName,
            status.usagePercent,
            status.spentAmount,
            status.budgetAmount,
            status.daysRemaining
          );

          alerts.push({
            id: `alert_${budget.id}_${threshold}`,
            categoryId: budget.categoryId || 'overall',
            categoryName: status.categoryName,
            budgetAmount: status.budgetAmount,
            spentAmount: status.spentAmount,
            remainingAmount: status.remainingAmount,
            usagePercent: status.usagePercent,
            threshold,
            alertLevel,
            message,
            daysRemaining: status.daysRemaining,
            projectedSpending: status.projectedSpending
          });
        }
      }
    }

    return alerts.sort((a, b) => b.usagePercent - a.usagePercent);
  }

  /**
   * Get budget date range
   */
  private getBudgetDateRange(budget: Budget): DateRange {
    if (budget.periodStart && budget.periodEnd) {
      return {
        startDate: budget.periodStart,
        endDate: budget.periodEnd,
        period: 'custom'
      };
    }

    return getDateRangeForPeriod(budget.period);
  }

  /**
   * Generate budget recommendations
   */
  private generateRecommendations(
    budget: Budget,
    spentAmount: number,
    usagePercent: number,
    daysRemaining: number,
    projectedSpending: number,
    status: string
  ): string[] {
    const recommendations: string[] = [];

    if (status === 'exceeded') {
      recommendations.push('🚨 Budget exceeded! Consider reducing spending in this category.');
      recommendations.push(`💡 You've spent ${((projectedSpending - budget.amount) / budget.amount * 100).toFixed(0)}% more than planned.`);
    } else if (status === 'critical') {
      recommendations.push('⚠️ You\'re close to your budget limit. Slow down spending.');
      const dailyBudget = daysRemaining > 0 ? (budget.amount - spentAmount) / daysRemaining : 0;
      if (dailyBudget > 0) {
        recommendations.push(`📊 You can spend $${dailyBudget.toFixed(2)}/day to stay within budget.`);
      }
    } else if (status === 'warning') {
      recommendations.push('📊 Budget usage is high. Monitor your spending closely.');
    } else if (usagePercent < 30 && daysRemaining < getDaysInRange(this.getBudgetDateRange(budget)) / 2) {
      recommendations.push('✅ You\'re well under budget. Great job managing your finances!');
    }

    if (projectedSpending > budget.amount && status !== 'exceeded') {
      recommendations.push(`📈 At current rate, you'll exceed your budget by $${(projectedSpending - budget.amount).toFixed(2)}.`);
    }

    return recommendations;
  }

  /**
   * Get budget summary for dashboard
   */
  async getBudgetSummary(
    userId: string,
    transactions: PlaidTransaction[],
    categories: Map<string, TransactionCategory>
  ): Promise<{
    totalBudgets: number;
    totalBudgetAmount: number;
    totalSpent: number;
    overallUsagePercent: number;
    alertsCount: number;
    statuses: BudgetStatus[];
  }> {
    const statuses = await this.getAllBudgetStatuses(userId, transactions, categories);
    const alerts = await this.checkBudgetAlerts(userId, transactions, categories);

    const totalBudgetAmount = statuses.reduce((sum, s) => sum + s.budgetAmount, 0);
    const totalSpent = statuses.reduce((sum, s) => sum + s.spentAmount, 0);
    const overallUsagePercent = totalBudgetAmount > 0 ? (totalSpent / totalBudgetAmount) * 100 : 0;

    return {
      totalBudgets: statuses.length,
      totalBudgetAmount,
      totalSpent,
      overallUsagePercent,
      alertsCount: alerts.length,
      statuses
    };
  }

  /**
   * Load budgets from storage (placeholder)
   */
  async loadBudgets(userId: string): Promise<Budget[]> {
    // Placeholder - would integrate with database
    this.logger.info('Loading budgets for user', { userId });
    return this.getUserBudgets(userId);
  }

  /**
   * Save budgets to storage (placeholder)
   */
  async saveBudgets(budgets: Budget[]): Promise<void> {
    // Placeholder - would integrate with database
    for (const budget of budgets) {
      this.budgets.set(budget.id, budget);
    }
    this.logger.info('Budgets saved', { count: budgets.length });
  }
}

/**
 * Create a new budget tracker instance
 */
export function createBudgetTracker(config?: Partial<DashboardConfig>): BudgetTracker {
  return new BudgetTracker(config);
}
