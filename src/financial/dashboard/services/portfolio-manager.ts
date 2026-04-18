/**
 * Casper Financial Analytics Dashboard - Portfolio Manager Service
 * 
 * Service for managing investment portfolio data, calculating performance
 * metrics, and providing portfolio analysis and visualization data.
 * 
 * @module @casper/financial/dashboard/services/portfolio-manager
 */

import { PlaidAccount, PlaidAccountType } from '../../../integrations/plaid/types';
import {
  PortfolioOverview,
  PortfolioHolding,
  AssetAllocation,
  PerformanceDataPoint,
  DashboardConfig
} from '../types';
import { getAssetTypeEmoji, getCategoryColor } from '../config';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Portfolio Manager Service
 * 
 * Manages investment portfolio data:
 * - Portfolio value tracking
 * - Performance metrics calculation
 * - Asset allocation analysis
 * - Gain/loss tracking
 * - Portfolio diversification analysis
 */
export class PortfolioManager {
  private config: DashboardConfig;
  private logger: ReturnType<typeof getLogger>;

  constructor(config?: Partial<DashboardConfig>) {
    this.config = {
      currency: 'USD',
      locale: 'en-US',
      ...config
    } as DashboardConfig;
    this.logger = getLogger();
  }

  /**
   * Get portfolio overview for a user
   */
  async getPortfolioOverview(
    userId: string,
    accounts: PlaidAccount[],
    holdings: PortfolioHolding[]
  ): Promise<PortfolioOverview> {
    this.logger.info('Generating portfolio overview', { userId });

    // Filter investment accounts
    const investmentAccounts = accounts.filter(
      a => a.type === PlaidAccountType.INVESTMENT
    );

    // Calculate total portfolio value
    const totalValue = holdings.reduce((sum, h) => sum + h.currentValue, 0);
    const totalCostBasis = holdings.reduce((sum, h) => sum + h.totalCostBasis, 0);
    const totalGainLoss = totalValue - totalCostBasis;
    const totalGainLossPercent = totalCostBasis > 0
      ? (totalGainLoss / totalCostBasis) * 100
      : 0;

    // Calculate asset allocations
    const assetAllocations = this.calculateAssetAllocations(holdings, totalValue);

    // Calculate performance history (placeholder - would need historical data)
    const performanceHistory = this.generatePerformanceHistory(holdings);

    return {
      userId,
      totalValue,
      totalCostBasis,
      totalGainLoss,
      totalGainLossPercent,
      dayChange: 0, // Placeholder - would need daily price data
      dayChangePercent: 0,
      assetAllocations,
      holdings,
      performanceHistory,
      updatedAt: new Date()
    };
  }

  /**
   * Calculate asset allocations
   */
  calculateAssetAllocations(
    holdings: PortfolioHolding[],
    totalValue: number
  ): AssetAllocation[] {
    const allocationMap = new Map<string, {
      value: number;
      type: string;
      count: number;
    }>();

    for (const holding of holdings) {
      const type = holding.type.toLowerCase();
      const existing = allocationMap.get(type) || { value: 0, type, count: 0 };
      existing.value += holding.currentValue;
      existing.count += 1;
      allocationMap.set(type, existing);
    }

    const allocations: AssetAllocation[] = [];
    let index = 0;

    for (const [assetType, data] of allocationMap.entries()) {
      const percentage = totalValue > 0 ? (data.value / totalValue) * 100 : 0;
      allocations.push({
        assetClass: this.getAssetClass(assetType),
        assetType,
        value: data.value,
        percentage,
        color: getCategoryColor(index++)
      });
    }

    return allocations.sort((a, b) => b.value - a.value);
  }

  /**
   * Get asset class from asset type
   */
  private getAssetClass(assetType: string): string {
    const type = assetType.toLowerCase();
    if (type.includes('stock') || type.includes('equity')) return 'Equities';
    if (type.includes('bond') || type.includes('fixed')) return 'Fixed Income';
    if (type.includes('cash') || type.includes('money')) return 'Cash & Equivalents';
    if (type.includes('fund') || type.includes('etf')) return 'Funds';
    if (type.includes('crypto')) return 'Cryptocurrency';
    if (type.includes('real') || type.includes('property')) return 'Real Estate';
    if (type.includes('commodity') || type.includes('gold')) return 'Commodities';
    return 'Other';
  }

  /**
   * Generate performance history (placeholder)
   */
  private generatePerformanceHistory(holdings: PortfolioHolding[]): PerformanceDataPoint[] {
    // Placeholder - would need historical price data
    const history: PerformanceDataPoint[] = [];
    const now = new Date();

    // Generate last 30 days of data points
    for (let i = 30; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      history.push({
        date,
        value: 0, // Would be calculated from historical prices
        dayChange: 0,
        dayChangePercent: 0,
        cumulativeReturn: 0
      });
    }

    return history;
  }

  /**
   * Get portfolio summary for display
   */
  async getPortfolioSummary(
    userId: string,
    accounts: PlaidAccount[],
    holdings: PortfolioHolding[]
  ): Promise<{
    totalValue: string;
    totalGainLoss: string;
    gainLossPercent: string;
    topHoldings: Array<{ name: string; value: string; gainLoss: string }>;
    allocation: Array<{ type: string; percentage: string; emoji: string }>;
  }> {
    const overview = await this.getPortfolioOverview(userId, accounts, holdings);

    const topHoldings = holdings
      .sort((a, b) => b.currentValue - a.currentValue)
      .slice(0, 5)
      .map(h => ({
        name: h.name,
        value: this.formatCurrency(h.currentValue),
        gainLoss: `${h.gainLoss >= 0 ? '+' : ''}${this.formatCurrency(h.gainLoss)} (${h.gainLossPercent >= 0 ? '+' : ''}${h.gainLossPercent.toFixed(1)}%)`
      }));

    const allocation = overview.assetAllocations.map(a => ({
      type: a.assetType,
      percentage: `${a.percentage.toFixed(1)}%`,
      emoji: getAssetTypeEmoji(a.assetType)
    }));

    return {
      totalValue: this.formatCurrency(overview.totalValue),
      totalGainLoss: `${overview.totalGainLoss >= 0 ? '+' : ''}${this.formatCurrency(overview.totalGainLoss)}`,
      gainLossPercent: `${overview.totalGainLossPercent >= 0 ? '+' : ''}${overview.totalGainLossPercent.toFixed(1)}%`,
      topHoldings,
      allocation
    };
  }

  /**
   * Calculate portfolio diversification score
   */
  calculateDiversificationScore(holdings: PortfolioHolding[]): number {
    if (holdings.length === 0) return 0;

    const totalValue = holdings.reduce((sum, h) => sum + h.currentValue, 0);
    if (totalValue === 0) return 0;

    // Calculate Herfindahl-Hirschman Index
    const hhi = holdings.reduce((sum, h) => {
      const weight = h.currentValue / totalValue;
      return sum + weight * weight;
    }, 0);

    // Convert to 0-100 score (lower HHI = more diversified)
    const score = Math.max(0, Math.min(100, (1 - hhi) * 100));
    return Math.round(score);
  }

  /**
   * Get holdings by institution
   */
  getHoldingsByInstitution(holdings: PortfolioHolding[]): Map<string, PortfolioHolding[]> {
    const byInstitution = new Map<string, PortfolioHolding[]>();

    for (const holding of holdings) {
      const institution = holding.institutionName || 'Unknown';
      const existing = byInstitution.get(institution) || [];
      existing.push(holding);
      byInstitution.set(institution, existing);
    }

    return byInstitution;
  }

  /**
   * Get holdings by account
   */
  getHoldingsByAccount(holdings: PortfolioHolding[]): Map<string, PortfolioHolding[]> {
    const byAccount = new Map<string, PortfolioHolding[]>();

    for (const holding of holdings) {
      const accountId = holding.accountId || 'unknown';
      const existing = byAccount.get(accountId) || [];
      existing.push(holding);
      byAccount.set(accountId, existing);
    }

    return byAccount;
  }

  /**
   * Format currency
   */
  private formatCurrency(amount: number): string {
    try {
      return new Intl.NumberFormat(this.config.locale, {
        style: 'currency',
        currency: this.config.currency
      }).format(amount);
    } catch {
      return `$${amount.toFixed(2)}`;
    }
  }

  /**
   * Calculate total gain/loss for holdings
   */
  calculateTotalGainLoss(holdings: PortfolioHolding[]): {
    totalGainLoss: number;
    totalGainLossPercent: number;
    totalValue: number;
    totalCostBasis: number;
  } {
    const totalValue = holdings.reduce((sum, h) => sum + h.currentValue, 0);
    const totalCostBasis = holdings.reduce((sum, h) => sum + h.totalCostBasis, 0);
    const totalGainLoss = totalValue - totalCostBasis;
    const totalGainLossPercent = totalCostBasis > 0
      ? (totalGainLoss / totalCostBasis) * 100
      : 0;

    return { totalGainLoss, totalGainLossPercent, totalValue, totalCostBasis };
  }

  /**
   * Get best and worst performing holdings
   */
  getBestWorstPerformers(holdings: PortfolioHolding[]): {
    best: PortfolioHolding | null;
    worst: PortfolioHolding | null;
  } {
    if (holdings.length === 0) {
      return { best: null, worst: null };
    }

    const sorted = [...holdings].sort((a, b) => b.gainLossPercent - a.gainLossPercent);
    return {
      best: sorted[0],
      worst: sorted[sorted.length - 1]
    };
  }
}

/**
 * Create a new portfolio manager instance
 */
export function createPortfolioManager(config?: Partial<DashboardConfig>): PortfolioManager {
  return new PortfolioManager(config);
}
