/**
 * Casper Financial Analytics Dashboard - Formatter Utilities
 * 
 * Formatting utilities for currency, dates, percentages, and text-based
 * chart generation suitable for Telegram message display.
 * 
 * @module @casper/financial/dashboard/utils/formatter
 */

import { TextChartData, TextChartFormat, DashboardPeriod } from '../types';
import { PERIOD_LABELS, PREVIOUS_PERIOD_LABELS, getCategoryEmoji } from '../config';

/**
 * Format currency amount
 */
export function formatCurrency(
  amount: number,
  currency: string = 'USD',
  locale: string = 'en-US',
  showSymbol: boolean = true
): string {
  try {
    const formatter = new Intl.NumberFormat(locale, {
      style: showSymbol ? 'currency' : 'decimal',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return formatter.format(amount);
  } catch {
    return `${showSymbol ? '$' : ''}${amount.toFixed(2)}`;
  }
}

/**
 * Format percentage
 */
export function formatPercent(value: number, decimals: number = 1): string {
  return `${value.toFixed(decimals)}%`;
}

/**
 * Format date for display
 */
export function formatDate(date: Date, locale: string = 'en-US'): string {
  try {
    return date.toLocaleDateString(locale, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC'
    });
  } catch {
    return date.toISOString().split('T')[0];
  }
}

/**
 * Format date range for display
 */
export function formatDateRange(startDate: Date, endDate: Date, locale: string = 'en-US'): string {
  return `${formatDate(startDate, locale)} - ${formatDate(endDate, locale)}`;
}

/**
 * Format period label
 */
export function formatPeriodLabel(period: DashboardPeriod, isPrevious: boolean = false): string {
  if (isPrevious) {
    return PREVIOUS_PERIOD_LABELS[period] || 'Previous Period';
  }
  return PERIOD_LABELS[period] || 'Custom Period';
}

/**
 * Format large numbers with suffixes
 */
export function formatLargeNumber(value: number): string {
  if (value >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(1)}B`;
  }
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1)}K`;
  }
  return value.toFixed(2);
}

/**
 * Format number with commas
 */
export function formatNumber(value: number, decimals: number = 2): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

/**
 * Format change indicator with arrow
 */
export function formatChange(change: number, showArrow: boolean = true): string {
  const absChange = Math.abs(change);
  const arrow = change >= 0 ? (showArrow ? '↑' : '+') : (showArrow ? '↓' : '-');
  return `${arrow}${formatLargeNumber(absChange)}`;
}

/**
 * Format change percentage with color indicator
 */
export function formatChangePercent(changePercent: number): string {
  const absPercent = Math.abs(changePercent);
  const sign = changePercent >= 0 ? '+' : '-';
  const indicator = changePercent >= 0 ? '📈' : '📉';
  return `${indicator} ${sign}${absPercent.toFixed(1)}%`;
}

/**
 * Generate text-based bar chart
 */
export function generateBarChart(
  title: string,
  data: Array<{ label: string; value: number; indicator?: string }>,
  options: {
    width?: number;
    maxValue?: number;
    format?: Partial<TextChartFormat>;
    currency?: string;
    locale?: string;
  } = {}
): string {
  const {
    width = 30,
    maxValue = Math.max(...data.map(d => d.value), 1),
    format = {},
    currency = 'USD',
    locale = 'en-US'
  } = options;

  const {
    showValues = true,
    showPercentages = true,
    showIndicators = true,
    decimalPlaces = 2,
    barChar = '█',
    emptyBarChar = '░'
  } = format;

  const total = data.reduce((sum, d) => sum + d.value, 0);
  let result = `*${title}*\n\n`;

  for (const item of data) {
    const barLength = Math.round((item.value / maxValue) * width);
    const bar = barChar.repeat(barLength) + emptyBarChar.repeat(Math.max(0, width - barLength));
    const percent = total > 0 ? (item.value / total) * 100 : 0;
    const indicator = showIndicators && item.indicator ? item.indicator : '';
    const valueStr = showValues ? formatCurrency(item.value, currency, locale) : '';
    const percentStr = showPercentages ? ` (${percent.toFixed(1)}%)` : '';

    result += `${indicator} ${item.label}\n`;
    result += `${bar}\n`;
    result += `   ${valueStr}${percentStr}\n\n`;
  }

  return result.trim();
}

/**
 * Generate text-based progress bar
 */
export function generateProgressBar(
  label: string,
  current: number,
  target: number,
  options: {
    width?: number;
    showValues?: boolean;
    showPercent?: boolean;
    currency?: string;
    locale?: string;
  } = {}
): string {
  const {
    width = 20,
    showValues = true,
    showPercent = true,
    currency = 'USD',
    locale = 'en-US'
  } = options;

  const percent = target > 0 ? Math.min((current / target) * 100, 100) : 0;
  const filledLength = Math.round((percent / 100) * width);
  const emptyLength = width - filledLength;

  const filled = '🟩'.repeat(filledLength);
  const empty = '⬜'.repeat(emptyLength);

  let result = `${label}\n`;
  result += `${filled}${empty}\n`;

  if (showValues || showPercent) {
    const parts: string[] = [];
    if (showValues) {
      parts.push(`${formatCurrency(current, currency, locale)} / ${formatCurrency(target, currency, locale)}`);
    }
    if (showPercent) {
      parts.push(`${percent.toFixed(1)}%`);
    }
    result += `   ${parts.join(' • ')}`;
  }

  return result;
}

/**
 * Generate text-based line chart (simplified)
 */
export function generateLineChart(
  title: string,
  data: Array<{ label: string; value: number }>,
  options: {
    height?: number;
    width?: number;
    currency?: string;
    locale?: string;
  } = {}
): string {
  const {
    height = 10,
    width = 30,
    currency = 'USD',
    locale = 'en-US'
  } = options;

  if (data.length === 0) {
    return `*${title}*\n\nNo data available.`;
  }

  const values = data.map(d => d.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = maxVal - minVal || 1;

  // Create chart grid
  const grid: string[][] = Array.from({ length: height }, () => Array(width).fill(' '));

  // Plot points
  for (let i = 0; i < Math.min(data.length, width); i++) {
    const x = i;
    const normalizedY = (data[i].value - minVal) / range;
    const y = Math.round((1 - normalizedY) * (height - 1));
    grid[y][x] = '●';
  }

  let result = `*${title}*\n\n`;
  result += `\`${grid.map(row => row.join('')).join('\n')}\`\n\n`;

  // Add labels
  result += `Min: ${formatCurrency(minVal, currency, locale)} | Max: ${formatCurrency(maxVal, currency, locale)}\n`;
  result += `Period: ${data[0].label} - ${data[data.length - 1].label}`;

  return result;
}

/**
 * Generate text-based pie chart (simplified as list with percentages)
 */
export function generatePieChart(
  title: string,
  data: Array<{ label: string; value: number; indicator?: string }>,
  options: {
    showValues?: boolean;
    showPercentages?: boolean;
    currency?: string;
    locale?: string;
  } = {}
): string {
  const {
    showValues = true,
    showPercentages = true,
    currency = 'USD',
    locale = 'en-US'
  } = options;

  const total = data.reduce((sum, d) => sum + d.value, 0);

  // Pie chart segments (unicode)
  const pieSegments = ['🔵', '🟢', '🟡', '🟠', '🔴', '🟣', '🟤', '⚫', '⚪', '🔶'];

  let result = `*${title}*\n\n`;

  data.forEach((item, index) => {
    const percent = total > 0 ? (item.value / total) * 100 : 0;
    const segment = pieSegments[index % pieSegments.length];
    const indicator = item.indicator || '';
    const valueStr = showValues ? formatCurrency(item.value, currency, locale) : '';
    const percentStr = showPercentages ? `${percent.toFixed(1)}%` : '';

    result += `${segment}${indicator} ${item.label}`;
    if (valueStr || percentStr) {
      result += ` — ${valueStr} ${percentStr}`;
    }
    result += '\n';
  });

  result += `\n*Total:* ${formatCurrency(total, currency, locale)}`;

  return result;
}

/**
 * Generate spending summary table
 */
export function generateSpendingTable(
  title: string,
  data: Array<{
    category: string;
    amount: number;
    previousAmount: number;
    percentage: number;
    trend: 'increasing' | 'decreasing' | 'stable';
  }>,
  options: {
    currency?: string;
    locale?: string;
    maxRows?: number;
  } = {}
): string {
  const {
    currency = 'USD',
    locale = 'en-US',
    maxRows = 10
  } = options;

  const displayData = data.slice(0, maxRows);
  const totalAmount = data.reduce((sum, d) => sum + d.amount, 0);

  let result = `*${title}*\n\n`;
  result += `\`Category           Amount    Change\`\n`;
  result += `\`──────────────────────────────────\`\n`;

  for (const item of displayData) {
    const emoji = getCategoryEmoji(item.category);
    const amountStr = formatCurrency(item.amount, currency, locale);
    const change = item.previousAmount > 0
      ? ((item.amount - item.previousAmount) / item.previousAmount * 100).toFixed(1)
      : 'N/A';
    const changeStr = typeof change === 'string' && change !== 'N/A'
      ? `${item.trend === 'increasing' ? '↑' : '↓'}${change}%`
      : change;

    // Truncate category name to fit
    const catName = item.category.length > 15
      ? item.category.substring(0, 12) + '...'
      : item.category.padEnd(15);

    result += `\`${emoji} ${catName} ${amountStr.padStart(10)} ${changeStr.padStart(8)}\`\n`;
  }

  result += `\`──────────────────────────────────\`\n`;
  result += `\`Total         ${formatCurrency(totalAmount, currency, locale).padStart(19)}\``;

  return result;
}

/**
 * Format dashboard overview message
 */
export function formatDashboardOverview(data: {
  period: string;
  totalBalance: number;
  balanceChange: number;
  totalIncome: number;
  totalExpenses: number;
  netSavings: number;
  savingsRate: number;
  topCategories: Array<{ name: string; amount: number; percentage: number }>;
  alerts: string[];
  currency?: string;
  locale?: string;
}): string {
  const {
    period,
    totalBalance,
    balanceChange,
    totalIncome,
    totalExpenses,
    netSavings,
    savingsRate,
    topCategories,
    alerts,
    currency = 'USD',
    locale = 'en-US'
  } = data;

  let message = `📊 *Financial Dashboard*\n`;
  message += `📅 ${period}\n\n`;

  message += `*Account Balance*\n`;
  message += `💰 ${formatCurrency(totalBalance, currency, locale)}`;
  if (balanceChange !== 0) {
    message += ` ${formatChangePercent(balanceChange)}`;
  }
  message += `\n\n`;

  message += `*Income & Expenses*\n`;
  message += `📥 Income: ${formatCurrency(totalIncome, currency, locale)}\n`;
  message += `📤 Expenses: ${formatCurrency(totalExpenses, currency, locale)}\n`;
  message += `💵 Net Savings: ${formatCurrency(netSavings, currency, locale)}\n`;
  message += `📊 Savings Rate: ${formatPercent(savingsRate)}\n\n`;

  if (topCategories.length > 0) {
    message += `*Top Spending Categories*\n`;
    for (const cat of topCategories.slice(0, 5)) {
      const emoji = getCategoryEmoji(cat.name);
      message += `${emoji} ${cat.name}: ${formatCurrency(cat.amount, currency, locale)} (${cat.percentage.toFixed(1)}%)\n`;
    }
    message += '\n';
  }

  if (alerts.length > 0) {
    message += `*Alerts*\n`;
    for (const alert of alerts.slice(0, 3)) {
      message += `${alert}\n`;
    }
    message += '\n';
  }

  message += `\nUse /spending for detailed analysis`;
  message += `\nUse /budget for budget status`;
  message += `\nUse /portfolio for investments`;
  message += `\nUse /goals for financial goals`;

  return message;
}

/**
 * Escape markdown special characters
 */
export function escapeMarkdown(text: string): string {
  return text.replace(/([_*\[\]()~`>#+\-=|{}.!])/g, '\\$1');
}

/**
 * Truncate text with ellipsis
 */
export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + '...';
}
