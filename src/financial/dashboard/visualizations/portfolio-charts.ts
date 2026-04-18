/**
 * Casper Financial Analytics Dashboard - Portfolio Charts
 * 
 * Specialized chart generators for investment portfolio visualizations.
 * 
 * @module @casper/financial/dashboard/visualizations/portfolio-charts
 */

import { PortfolioOverview, PortfolioHolding, AssetAllocation } from '../types';
import {
  formatCurrency,
  formatPercent,
  generatePieChart,
  generateBarChart,
  generateProgressBar,
  escapeMarkdown
} from '../utils/formatter';
import { getAssetTypeEmoji, getCategoryColor } from '../config';

/**
 * Generate portfolio allocation pie chart
 */
export function generatePortfolioAllocationChart(
  title: string,
  allocations: AssetAllocation[],
  options: {
    currency?: string;
    locale?: string;
  } = {}
): string {
  const { currency = 'USD', locale = 'en-US' } = options;

  const chartData = allocations.map(item => ({
    label: item.assetType,
    value: item.value,
    percentage: item.percentage,
    indicator: getAssetTypeEmoji(item.assetType)
  }));

  return generatePieChart(title, chartData, {
    currency,
    locale
  });
}

/**
 * Generate portfolio summary card
 */
export function generatePortfolioSummaryCard(
  overview: PortfolioOverview,
  options: {
    currency?: string;
    locale?: string;
  } = {}
): string {
  const { currency = 'USD', locale = 'en-US' } = options;

  const gainEmoji = overview.totalGainLoss >= 0 ? '📈' : '📉';
  const dayEmoji = (overview.dayChange || 0) >= 0 ? '🟢' : '🔴';

  let result = `💼 *Portfolio Summary*\n\n`;
  result += `💰 Total Value: ${formatCurrency(overview.totalValue, currency, locale)}\n`;
  result += `${gainEmoji} Total Gain/Loss: ${overview.totalGainLoss >= 0 ? '+' : ''}${formatCurrency(overview.totalGainLoss, currency, locale)} (${overview.totalGainLossPercent >= 0 ? '+' : ''}${overview.totalGainLossPercent.toFixed(2)}%)\n`;

  if (overview.dayChange !== undefined) {
    result += `${dayEmoji} Day Change: ${overview.dayChange >= 0 ? '+' : ''}${formatCurrency(overview.dayChange, currency, locale)} (${overview.dayChangePercent >= 0 ? '+' : ''}${overview.dayChangePercent.toFixed(2)}%)\n`;
  }

  result += `\n*Asset Allocation*\n`;
  for (const alloc of overview.assetAllocations.slice(0, 5)) {
    const emoji = getAssetTypeEmoji(alloc.assetType);
    result += `${emoji} ${alloc.assetType}: ${formatPercent(alloc.percentage)}\n`;
  }

  return result;
}

/**
 * Generate top holdings chart
 */
export function generateTopHoldingsChart(
  title: string,
  holdings: PortfolioHolding[],
  options: {
    maxItems?: number;
    currency?: string;
    locale?: string;
  } = {}
): string {
  const { maxItems = 5, currency = 'USD', locale = 'en-US' } = options;

  const chartData = holdings.slice(0, maxItems).map(h => ({
    label: h.ticker || h.name,
    value: h.currentValue,
    indicator: getAssetTypeEmoji(h.type)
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
 * Generate holdings performance table
 */
export function generateHoldingsPerformanceTable(
  title: string,
  holdings: PortfolioHolding[],
  options: {
    maxItems?: number;
    currency?: string;
    locale?: string;
  } = {}
): string {
  const { maxItems = 10, currency = 'USD', locale = 'en-US' } = options;

  let result = `*${title}*\n\n`;
  result += '\`Name          Value     Gain/Loss  %Change\`\n';
  result += '\`───────────────────────────────────────────\`\n';

  for (const h of holdings.slice(0, maxItems)) {
    const name = (h.ticker || h.name).length > 12
      ? (h.ticker || h.name).substring(0, 10) + '..'
      : (h.ticker || h.name).padEnd(12);

    const valueStr = formatCurrency(h.currentValue, currency, locale).padStart(10);
    const gainStr = (h.gainLoss >= 0 ? '+' : '') + formatCurrency(h.gainLoss, currency, locale).padStart(10);
    const pctStr = (h.gainLossPercent >= 0 ? '+' : '') + h.gainLossPercent.toFixed(1) + '%';

    result += `\`${name} ${valueStr} ${gainStr} ${pctStr.padStart(8)}\`\n`;
  }

  return result;
}

/**
 * Generate diversification analysis
 */
export function generateDiversificationAnalysis(
  holdings: PortfolioHolding[],
  allocations: AssetAllocation[],
  options: {
    currency?: string;
    locale?: string;
  } = {}
): string {
  const { currency = 'USD', locale = 'en-US' } = options;

  // Calculate diversification score (HHI-based)
  const totalValue = holdings.reduce((sum, h) => sum + h.currentValue, 0);
  const hhi = holdings.reduce((sum, h) => {
    const weight = totalValue > 0 ? h.currentValue / totalValue : 0;
    return sum + weight * weight;
  }, 0);
  const diversificationScore = Math.max(0, Math.min(100, (1 - hhi) * 100));

  let result = `📊 *Diversification Analysis*\n\n`;
  result += generateProgressBar('Diversification Score', diversificationScore, 100, {
    width: 20,
    showValues: true,
    showPercent: true
  });
  result += `\n\n`;

  result += `*Holdings:* ${holdings.length}\n`;
  result += `*Asset Classes:* ${allocations.length}\n\n`;

  // Check for concentration risk
  if (totalValue > 0) {
    const largestHolding = holdings.reduce((max, h) => h.currentValue > max.currentValue ? h : max, holdings[0]);
    const largestPercent = (largestHolding.currentValue / totalValue) * 100;

    if (largestPercent > 25) {
      result += `⚠️ *Concentration Risk:* ${largestHolding.name} represents ${largestPercent.toFixed(1)}% of your portfolio.\n`;
    } else {
      result += `✅ *Well Diversified:* No single holding exceeds 25% of portfolio.\n`;
    }
  }

  return result;
}
