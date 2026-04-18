/**
 * Casper Financial Analytics Dashboard - Budget Charts
 * 
 * Specialized chart generators for budget tracking visualizations.
 * 
 * @module @casper/financial/dashboard/visualizations/budget-charts
 */

import { BudgetStatus, BudgetAlert } from '../types';
import {
  formatCurrency,
  formatPercent,
  generateProgressBar,
  generateBarChart,
  escapeMarkdown
} from '../utils/formatter';
import { getAlertLevel, ALERT_THRESHOLD_LABELS } from '../config';

/**
 * Generate budget status overview chart
 */
export function generateBudgetStatusChart(
  title: string,
  statuses: BudgetStatus[],
  options: {
    width?: number;
    currency?: string;
    locale?: string;
    maxItems?: number;
  } = {}
): string {
  const { width = 20, currency = 'USD', locale = 'en-US', maxItems = 10 } = options;

  let result = `*${title}*\n\n`;

  for (const status of statuses.slice(0, maxItems)) {
    const emoji = status.status === 'exceeded' ? '🚨' :
                  status.status === 'critical' ? '⚠️' :
                  status.status === 'warning' ? '📊' : '✅';

    result += `${emoji} *${status.categoryName}*\n`;
    result += generateProgressBar('', status.spentAmount, status.budgetAmount, {
      width,
      currency,
      locale
    });
    result += `\n   ${formatCurrency(status.spentAmount, currency, locale)} / ${formatCurrency(status.budgetAmount, currency, locale)} (${status.usagePercent.toFixed(1)}%)\n`;

    if (status.daysRemaining > 0) {
      result += `   📅 ${status.daysRemaining} days remaining`;
      if (status.projectedSpending) {
        result += ` | Projected: ${formatCurrency(status.projectedSpending, currency, locale)}`;
      }
    }
    result += '\n\n';
  }

  return result.trim();
}

/**
 * Generate budget alerts message
 */
export function generateBudgetAlertsMessage(
  alerts: BudgetAlert[],
  options: {
    currency?: string;
    locale?: string;
  } = {}
): string {
  const { currency = 'USD', locale = 'en-US' } = options;

  if (alerts.length === 0) {
    return '✅ *Budget Status*\n\nAll budgets are on track! No alerts at this time.';
  }

  let result = `🔔 *Budget Alerts* (${alerts.length})\n\n`;

  for (const alert of alerts) {
    const emoji = alert.alertLevel === 'exceeded' ? '🚨' :
                  alert.alertLevel === 'critical' ? '⚠️' :
                  alert.alertLevel === 'warning' ? '📊' : 'ℹ️';

    result += `${emoji} *${alert.categoryName}*\n`;
    result += `   ${alert.message}\n`;

    if (alert.daysRemaining !== undefined) {
      result += `   📅 ${alert.daysRemaining} days remaining\n`;
    }
    if (alert.projectedSpending !== undefined) {
      result += `   📈 Projected: ${formatCurrency(alert.projectedSpending, currency, locale)}\n`;
    }
    result += '\n';
  }

  return result.trim();
}

/**
 * Generate budget summary card
 */
export function generateBudgetSummaryCard(
  totalBudget: number,
  totalSpent: number,
  alertsCount: number,
  options: {
    currency?: string;
    locale?: string;
  } = {}
): string {
  const { currency = 'USD', locale = 'en-US' } = options;

  const remaining = totalBudget - totalSpent;
  const usagePercent = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;
  const status = getAlertLevel(usagePercent);
  const emoji = status === 'exceeded' ? '🚨' :
                status === 'critical' ? '⚠️' :
                status === 'warning' ? '📊' : '✅';

  let result = `${emoji} *Budget Summary*\n\n`;
  result += generateProgressBar('', totalSpent, totalBudget, {
    width: 20,
    currency,
    locale
  });
  result += `\n\n`;
  result += `💰 Total Budget: ${formatCurrency(totalBudget, currency, locale)}\n`;
  result += `💸 Total Spent: ${formatCurrency(totalSpent, currency, locale)}\n`;
  result += `💵 Remaining: ${formatCurrency(remaining, currency, locale)}\n`;
  result += `📊 Usage: ${formatPercent(usagePercent)}\n`;

  if (alertsCount > 0) {
    result += `🔔 Active Alerts: ${alertsCount}\n`;
  }

  return result;
}

/**
 * Generate budget comparison chart (current vs previous period)
 */
export function generateBudgetComparisonChart(
  title: string,
  currentStatuses: BudgetStatus[],
  previousStatuses: BudgetStatus[],
  options: {
    currency?: string;
    locale?: string;
  } = {}
): string {
  const { currency = 'USD', locale = 'en-US' } = options;

  const previousMap = new Map<string, number>();
  for (const status of previousStatuses) {
    previousMap.set(status.categoryId || 'overall', status.spentAmount);
  }

  let result = `*${title}*\n\n`;
  result += '\`Category        Current   Previous  Change\`\n';
  result += '\`────────────────────────────────────────\`\n';

  for (const status of currentStatuses.slice(0, 8)) {
    const key = status.categoryId || 'overall';
    const previous = previousMap.get(key) || 0;
    const change = previous > 0 ? ((status.spentAmount - previous) / previous) * 100 : 0;
    const changeStr = change >= 0 ? `+${change.toFixed(1)}%` : `${change.toFixed(1)}%`;
    const arrow = change > 0 ? '↑' : change < 0 ? '↓' : '→';

    const catName = status.categoryName.length > 12
      ? status.categoryName.substring(0, 10) + '..'
      : status.categoryName.padEnd(12);

    result += `\`${catName} ${formatCurrency(status.spentAmount, currency, locale).padStart(10)} ${formatCurrency(previous, currency, locale).padStart(10)} ${arrow}${changeStr.padStart(7)}\`\n`;
  }

  return result;
}
