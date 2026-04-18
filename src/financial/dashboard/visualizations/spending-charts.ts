/**
 * Casper Financial Analytics Dashboard - Spending Charts
 * 
 * Specialized chart generators for spending analysis visualizations.
 * 
 * @module @casper/financial/dashboard/visualizations/spending-charts
 */

import { PlaidTransaction } from '../../../integrations/plaid/types';
import { TransactionCategory } from '../../categorization/types';
import { CategorySpending, TrendDirection, DashboardPeriod } from '../types';
import { DataAggregator, createDataAggregator } from '../utils/data-aggregator';
import {
  getDateRangeForPeriod,
  getPreviousPeriodRange,
  splitIntoMonths
} from '../utils/period-calculator';
import {
  formatCurrency,
  formatPercent,
  formatChangePercent,
  generateBarChart,
  generateSpendingTable,
  generateProgressBar,
  escapeMarkdown
} from '../utils/formatter';
import { getCategoryEmoji, TREND_INDICATORS, PERIOD_LABELS } from '../config';

/**
 * Generate spending by category visualization
 */
export function generateSpendingByCategoryChart(
  title: string,
  spending: CategorySpending[],
  options: {
    maxItems?: number;
    currency?: string;
    locale?: string;
  } = {}
): string {
  const { maxItems = 8, currency = 'USD', locale = 'en-US' } = options;

  const chartData = spending.slice(0, maxItems).map(item => ({
    label: item.categoryName,
    value: item.amount,
    indicator: item.categoryIcon || getCategoryEmoji(item.categoryName)
  }));

  return generateBarChart(title, chartData, {
    currency,
    locale,
    format: {
      showValues: true,
      showPercentages: true,
      showIndicators: true,
      decimalPlaces: 2
    }
  });
}

/**
 * Generate spending trend visualization
 */
export function generateSpendingTrendChart(
  title: string,
  trends: Array<{
    categoryId: string;
    categoryName: string;
    trend: TrendDirection;
    currentAmount: number;
    previousAmount: number;
    changePercent: number;
  }>,
  options: {
    currency?: string;
    locale?: string;
    maxItems?: number;
  } = {}
): string {
  const { currency = 'USD', locale = 'en-US', maxItems = 10 } = options;

  let result = `*${title}*\n\n`;

  for (const trend of trends.slice(0, maxItems)) {
    const emoji = TREND_INDICATORS[trend.trend];
    const changeStr = formatChangePercent(trend.changePercent);
    const currentStr = formatCurrency(trend.currentAmount, currency, locale);
    const previousStr = formatCurrency(trend.previousAmount, currency, locale);

    result += `${emoji} *${trend.categoryName}*\n`;
    result += `   Current: ${currentStr} | Previous: ${previousStr}\n`;
    result += `   ${changeStr}\n\n`;
  }

  return result.trim();
}

/**
 * Generate monthly spending comparison
 */
export function generateMonthlySpendingComparison(
  title: string,
  transactions: PlaidTransaction[],
  categories: Map<string, TransactionCategory>,
  options: {
    months?: number;
    currency?: string;
    locale?: string;
  } = {}
): string {
  const { months = 6, currency = 'USD', locale = 'en-US' } = options;

  const dataAggregator = createDataAggregator();
  const monthlyData = dataAggregator.groupTransactionsByMonth(transactions);

  const now = new Date();
  const monthlyTotals: Array<{ label: string; value: number }> = [];

  for (let i = months - 1; i >= 0; i--) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const monthLabel = date.toLocaleString('en-US', { month: 'short' });

    const monthTransactions = monthlyData.get(monthKey) || [];
    const total = monthTransactions
      .filter(tx => tx.amount > 0)
      .reduce((sum, tx) => sum + tx.amount, 0);

    monthlyTotals.push({ label: monthLabel, value: total });
  }

  return generateBarChart(title, monthlyTotals, {
    currency,
    locale,
    format: {
      showValues: true,
      showPercentages: false,
      showIndicators: true,
      decimalPlaces: 2
    }
  });
}

/**
 * Generate daily spending pattern visualization
 */
export function generateDailySpendingPattern(
  title: string,
  transactions: PlaidTransaction[],
  options: {
    currency?: string;
    locale?: string;
  } = {}
): string {
  const { currency = 'USD', locale = 'en-US' } = options;

  const dataAggregator = createDataAggregator();
  const dailyData = dataAggregator.groupTransactionsByDay(transactions);

  const dailyTotals = Array.from(dailyData.entries())
    .map(([date, txs]) => ({
      date,
      total: txs.filter(tx => tx.amount > 0).reduce((sum, tx) => sum + tx.amount, 0)
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-14); // Last 14 days

  const chartData = dailyTotals.map(d => ({
    label: new Date(d.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    value: d.total,
    indicator: '📅'
  }));

  return generateBarChart(title, chartData, {
    currency,
    locale,
    format: {
      showValues: true,
      showPercentages: false,
      showIndicators: true,
      decimalPlaces: 2
    }
  });
}

/**
 * Generate top spending insight
 */
export function generateTopSpendingInsight(
  spending: CategorySpending[],
  options: {
    currency?: string;
    locale?: string;
  } = {}
): string {
  const { currency = 'USD', locale = 'en-US' } = options;

  if (spending.length === 0) {
    return '💡 *Spending Insight*\n\nNo spending data available for analysis.';
  }

  const topCategory = spending[0];
  const totalSpending = spending.reduce((sum, c) => sum + c.amount, 0);
  const topPercent = totalSpending > 0 ? (topCategory.amount / totalSpending) * 100 : 0;

  let message = `💡 *Spending Insight*\n\n`;
  message += `Your top spending category is *${topCategory.categoryName}* `;
  message += `at ${formatCurrency(topCategory.amount, currency, locale)} `;
  message += `(${topPercent.toFixed(1)}% of total spending).\n\n`;

  if (topCategory.trend === 'increasing' && topCategory.changePercent > 10) {
    message += `⚠️ Spending in this category increased by ${topCategory.changePercent.toFixed(1)}% `;
    message += `compared to the previous period. Consider reviewing your expenses.`;
  } else if (topCategory.trend === 'decreasing') {
    message += `✅ Great job! Spending in this category decreased by ${Math.abs(topCategory.changePercent).toFixed(1)}%.`;
  } else {
    message += `📊 Spending in this category is relatively stable.`;
  }

  return message;
}

/**
 * Generate spending summary for a period
 */
export function generatePeriodSpendingSummary(
  period: DashboardPeriod,
  spending: CategorySpending[],
  totalExpenses: number,
  totalIncome: number,
  options: {
    currency?: string;
    locale?: string;
  } = {}
): string {
  const { currency = 'USD', locale = 'en-US' } = options;

  const periodLabel = PERIOD_LABELS[period];
  const netSavings = totalIncome - totalExpenses;
  const savingsRate = totalIncome > 0 ? (netSavings / totalIncome) * 100 : 0;

  let message = `📊 *Spending Summary - ${periodLabel}*\n\n`;
  message += `📥 Income: ${formatCurrency(totalIncome, currency, locale)}\n`;
  message += `📤 Expenses: ${formatCurrency(totalExpenses, currency, locale)}\n`;
  message += `💵 Net: ${formatCurrency(netSavings, currency, locale)}\n`;
  message += `📈 Savings Rate: ${formatPercent(savingsRate)}\n\n`;

  if (spending.length > 0) {
    message += `*Top Categories:*\n`;
    for (const cat of spending.slice(0, 5)) {
      const emoji = cat.categoryIcon || getCategoryEmoji(cat.categoryName);
      const trendEmoji = TREND_INDICATORS[cat.trend];
      message += `${emoji} ${cat.categoryName}: ${formatCurrency(cat.amount, currency, locale)} ${trendEmoji}\n`;
    }
  }

  return message;
}
