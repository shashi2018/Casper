/**
 * Casper Financial Analytics Dashboard - Chart Generator
 * 
 * Generates text-based charts and visualizations suitable for
 * Telegram message display.
 * 
 * @module @casper/financial/dashboard/visualizations/chart-generator
 */

import { TextChartData, TextChartPoint, TextChartFormat } from '../types';
import {
  generateBarChart,
  generateProgressBar,
  generatePieChart,
  generateSpendingTable,
  formatCurrency,
  formatPercent,
  formatChangePercent
} from '../utils/formatter';
import { getCategoryEmoji, TREND_INDICATORS } from '../config';

/**
 * Generate a spending breakdown chart
 */
export function createSpendingBreakdownChart(
  title: string,
  data: Array<{ name: string; amount: number; previousAmount?: number }>,
  options: {
    width?: number;
    currency?: string;
    locale?: string;
    maxItems?: number;
  } = {}
): string {
  const {
    width = 30,
    currency = 'USD',
    locale = 'en-US',
    maxItems = 10
  } = options;

  const chartData = data.slice(0, maxItems).map(item => ({
    label: item.name,
    value: item.amount,
    indicator: getCategoryEmoji(item.name)
  }));

  return generateBarChart(title, chartData, {
    width,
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
 * Generate a budget progress chart
 */
export function createBudgetProgressChart(
  title: string,
  data: Array<{
    name: string;
    spent: number;
    budget: number;
    status: 'on_track' | 'warning' | 'critical' | 'exceeded';
  }>,
  options: {
    width?: number;
    currency?: string;
    locale?: string;
  } = {}
): string {
  const {
    width = 20,
    currency = 'USD',
    locale = 'en-US'
  } = options;

  let result = `*${title}*\n\n`;

  for (const item of data) {
    const percent = item.budget > 0 ? (item.spent / item.budget) * 100 : 0;
    const emoji = item.status === 'exceeded' ? '🚨' :
                  item.status === 'critical' ? '⚠️' :
                  item.status === 'warning' ? '📊' : '✅';

    result += `${emoji} *${item.name}*\n`;
    result += generateProgressBar('', item.spent, item.budget, {
      width,
      currency,
      locale
    });
    result += '\n\n';
  }

  return result.trim();
}

/**
 * Generate a goal progress chart
 */
export function createGoalProgressChart(
  title: string,
  data: Array<{
    name: string;
    current: number;
    target: number;
    type: string;
  }>,
  options: {
    width?: number;
    currency?: string;
    locale?: string;
  } = {}
): string {
  const {
    width = 20,
    currency = 'USD',
    locale = 'en-US'
  } = options;

  let result = `*${title}*\n\n`;

  for (const item of data) {
    const emoji = getCategoryEmoji(item.type) || '🎯';
    const percent = item.target > 0 ? (item.current / item.target) * 100 : 0;

    result += `${emoji} *${item.name}* (${percent.toFixed(1)}%)\n`;
    result += generateProgressBar('', item.current, item.target, {
      width,
      currency,
      locale
    });
    result += '\n\n';
  }

  return result.trim();
}

/**
 * Generate a portfolio allocation chart
 */
export function createPortfolioAllocationChart(
  title: string,
  data: Array<{
    type: string;
    value: number;
    percentage: number;
  }>,
  options: {
    currency?: string;
    locale?: string;
  } = {}
): string {
  const {
    currency = 'USD',
    locale = 'en-US'
  } = options;

  const chartData = data.map(item => ({
    label: item.type,
    value: item.value,
    percentage: item.percentage,
    indicator: getCategoryEmoji(item.type)
  }));

  return generatePieChart(title, chartData, {
    currency,
    locale
  });
}

/**
 * Generate a trend comparison chart
 */
export function createTrendComparisonChart(
  title: string,
  data: Array<{
    name: string;
    current: number;
    previous: number;
    trend: 'increasing' | 'decreasing' | 'stable';
  }>,
  options: {
    currency?: string;
    locale?: string;
    maxItems?: number;
  } = {}
): string {
  const {
    currency = 'USD',
    locale = 'en-US',
    maxItems = 10
  } = options;

  const displayData = data.slice(0, maxItems).map(item => ({
    category: item.name,
    amount: item.current,
    previousAmount: item.previous,
    percentage: 0,
    trend: item.trend
  }));

  return generateSpendingTable(title, displayData, {
    currency,
    locale
  });
}

/**
 * Generate a simple text-based line chart
 */
export function createLineChart(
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
  result += `Min: ${formatCurrency(minVal, currency, locale)} | Max: ${formatCurrency(maxVal, currency, locale)}`;

  return result;
}

/**
 * Generate a summary statistics block
 */
export function createSummaryBlock(
  title: string,
  items: Array<{
    label: string;
    value: string;
    indicator?: string;
  }>
): string {
  let result = `*${title}*\n\n`;

  for (const item of items) {
    const indicator = item.indicator || '•';
    result += `${indicator} *${item.label}:* ${item.value}\n`;
  }

  return result.trim();
}

/**
 * Generate a comparison table
 */
export function createComparisonTable(
  title: string,
  headers: string[],
  rows: string[][]
): string {
  let result = `*${title}*\n\n`;

  // Calculate column widths
  const colWidths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map(r => (r[i] || '').length))
  );

  // Header
  result += '`';
  result += headers.map((h, i) => h.padEnd(colWidths[i])).join(' | ');
  result += '`\n';

  // Separator
  result += '`';
  result += colWidths.map(w => '-'.repeat(w)).join('-+-');
  result += '`\n';

  // Rows
  for (const row of rows) {
    result += '`';
    result += row.map((cell, i) => cell.padEnd(colWidths[i])).join(' | ');
    result += '`\n';
  }

  return result.trim();
}
