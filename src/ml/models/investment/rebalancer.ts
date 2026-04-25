/**
 * Casper Investment Strategy - Rebalancing Recommendations
 * 
 * Implements target allocation vs current allocation analysis,
 * threshold-based rebalancing triggers, tax-efficient rebalancing
 * strategies, and cost-benefit analysis of rebalancing actions.
 * 
 * @module @casper/ml/models/investment/rebalancer
 */

import {
  PortfolioHolding,
  AssetAllocation,
  AssetClass,
  RebalancingRecommendation,
  RebalancingTriggerType,
  AllocationDrift,
  RecommendedTrade,
  TaxLotInfo,
  TaxImpactAnalysis,
  HarvestingOpportunity,
  CostBenefitAnalysis
} from './types';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
}

const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); }
};

/**
 * Target allocation for an asset class
 */
export interface TargetAllocation {
  assetClass: AssetClass;
  targetPercent: number;
  minPercent?: number;
  maxPercent?: number;
}

/**
 * Configuration for rebalancing service
 */
export interface RebalancerConfig {
  /** Default drift threshold percentage */
  defaultDriftThreshold: number;
  /** Minimum trade size in dollars */
  minTradeSize: number;
  /** Whether to consider tax implications */
  taxAware: boolean;
  /** Short-term capital gains tax rate */
  shortTermTaxRate: number;
  /** Long-term capital gains tax rate */
  longTermTaxRate: number;
  /** Transaction cost percentage */
  transactionCostPercent: number;
}

const DEFAULT_CONFIG: RebalancerConfig = {
  defaultDriftThreshold: 5,
  minTradeSize: 100,
  taxAware: true,
  shortTermTaxRate: 0.37,
  longTermTaxRate: 0.20,
  transactionCostPercent: 0.001
};

/**
 * Rebalancing Recommendation Service
 * 
 * Analyzes portfolio allocation drift and generates rebalancing
 * recommendations with tax-efficient strategies.
 */
export class RebalancerService {
  private config: RebalancerConfig;
  private logger: ServiceLogger;

  constructor(config?: Partial<RebalancerConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Analyze portfolio and generate rebalancing recommendations
   * 
   * @param portfolioId - Portfolio identifier
   * @param holdings - Current portfolio holdings
   * @param targetAllocations - Target asset allocations
   * @param cashBalance - Available cash
   * @param triggerType - What triggered the rebalancing check
   * @returns Rebalancing recommendations
   */
  analyzeAndRecommend(
    portfolioId: string,
    holdings: PortfolioHolding[],
    targetAllocations: TargetAllocation[],
    cashBalance: number = 0,
    triggerType: RebalancingTriggerType = RebalancingTriggerType.THRESHOLD
  ): RebalancingRecommendation | null {
    const totalValue = holdings.reduce((sum, h) => sum + h.marketValue, 0) + cashBalance;
    if (totalValue === 0) return null;

    // Calculate current allocation
    const currentAllocation = this.calculateCurrentAllocation(holdings, totalValue, cashBalance);
    
    // Calculate drift from targets
    const drifts = this.calculateDrifts(currentAllocation, targetAllocations);
    
    // Check if any drift exceeds threshold
    const exceedsThreshold = drifts.some(d => d.exceedsThreshold);
    if (!exceedsThreshold && triggerType === RebalancingTriggerType.THRESHOLD) {
      return null;
    }

    // Generate recommended trades
    const trades = this.generateTrades(holdings, targetAllocations, totalValue, cashBalance);
    
    if (trades.length === 0) return null;

    // Calculate tax impact if tax-aware
    let taxImpact: TaxImpactAnalysis | undefined;
    if (this.config.taxAware) {
      taxImpact = this.calculateTaxImpact(trades, holdings);
    }

    // Cost-benefit analysis
    const costBenefit = this.analyzeCostBenefit(trades, taxImpact, totalValue);

    return {
      id: `rebal-${Date.now()}`,
      portfolioId,
      triggerType,
      triggerDescription: this.getTriggerDescription(triggerType),
      allocationDrift: drifts,
      recommendedTrades: trades,
      taxImpact,
      costBenefit,
      priority: this.determinePriority(drifts, costBenefit),
      confidence: this.calculateConfidence(drifts, costBenefit),
      generatedAt: new Date()
    };
  }

  /**
   * Calculate current asset allocation
   */
  private calculateCurrentAllocation(
    holdings: PortfolioHolding[],
    totalValue: number,
    cashBalance: number = 0
  ): Map<AssetClass, number> {
    const allocation = new Map<AssetClass, number>();
    for (const holding of holdings) {
      const current = allocation.get(holding.assetClass) || 0;
      allocation.set(holding.assetClass, current + holding.marketValue);
    }
    if (cashBalance > 0) {
      const existingCash = allocation.get(AssetClass.CASH) || 0;
      allocation.set(AssetClass.CASH, existingCash + cashBalance);
    }
    // Convert to percentages
    for (const [key, value] of allocation.entries()) {
      allocation.set(key, (value / totalValue) * 100);
    }
    return allocation;
  }

  /**
   * Calculate allocation drifts from targets
   */
  private calculateDrifts(
    currentAllocation: Map<AssetClass, number>,
    targetAllocations: TargetAllocation[]
  ): AllocationDrift[] {
    const drifts: AllocationDrift[] = [];
    
    for (const target of targetAllocations) {
      const current = currentAllocation.get(target.assetClass) || 0;
      const driftAmount = current - target.targetPercent;
      const driftPercent = target.targetPercent > 0 
        ? (driftAmount / target.targetPercent) * 100 
        : 0;
      const threshold = target.minPercent !== undefined && target.maxPercent !== undefined
        ? Math.min(
            Math.abs(target.targetPercent - target.minPercent),
            Math.abs(target.maxPercent - target.targetPercent)
          )
        : this.config.defaultDriftThreshold;

      drifts.push({
        assetClass: target.assetClass,
        currentAllocation: current,
        targetAllocation: target.targetPercent,
        driftAmount: driftAmount,
        driftPercent: driftPercent,
        exceedsThreshold: Math.abs(driftAmount) > threshold,
        threshold
      });
    }

    return drifts;
  }

  /**
   * Generate trades to rebalance portfolio
   */
  private generateTrades(
    holdings: PortfolioHolding[],
    targetAllocations: TargetAllocation[],
    totalValue: number,
    cashBalance: number
  ): RecommendedTrade[] {
    const trades: RecommendedTrade[] = [];
    const targetMap = new Map(targetAllocations.map(t => [t.assetClass, t.targetPercent]));

    // Calculate current values by asset class
    const currentValues = new Map<AssetClass, number>();
    for (const holding of holdings) {
      const current = currentValues.get(holding.assetClass) || 0;
      currentValues.set(holding.assetClass, current + holding.marketValue);
    }

    // Determine buys and sells
    const buys: { assetClass: AssetClass; shortfall: number }[] = [];
    const sells: { assetClass: AssetClass; excess: number }[] = [];

    for (const target of targetAllocations) {
      const targetValue = totalValue * (target.targetPercent / 100);
      const currentValue = currentValues.get(target.assetClass) || 0;
      const difference = targetValue - currentValue;

      if (difference > this.config.minTradeSize) {
        buys.push({ assetClass: target.assetClass, shortfall: difference });
      } else if (difference < -this.config.minTradeSize) {
        sells.push({ assetClass: target.assetClass, excess: Math.abs(difference) });
      }
    }

    // Generate sell trades
    for (const sell of sells) {
      const holdingsInClass = holdings.filter(h => h.assetClass === sell.assetClass);
      let remainingToSell = sell.excess;

      // Sort by tax efficiency (sell highest cost basis first for tax efficiency)
      const sortedHoldings = [...holdingsInClass].sort((a, b) => {
        const gainA = (a.currentPrice - a.averageCost) / a.averageCost;
        const gainB = (b.currentPrice - b.averageCost) / b.averageCost;
        return gainA - gainB; // Sell lowest gains first (tax-efficient)
      });

      for (const holding of sortedHoldings) {
        if (remainingToSell <= 0) break;
        
        const sellValue = Math.min(remainingToSell, holding.marketValue);
        const quantity = sellValue / holding.currentPrice;
        
        if (quantity > 0.01) { // Minimum fraction of a share
          trades.push({
            assetId: holding.assetId,
            assetName: holding.assetName,
            action: 'sell',
            quantity,
            estimatedPrice: holding.currentPrice,
            estimatedValue: sellValue,
            currentQuantity: holding.quantity,
            estimatedTaxImpact: this.estimateTaxImpact(holding, sellValue)
          });
          remainingToSell -= sellValue;
        }
      }
    }

    // Generate buy trades
    for (const buy of buys) {
      // For buys, we recommend buying broad market ETFs or index funds
      // In a real system, this would select specific securities
      trades.push({
        assetId: `new-${buy.assetClass}`,
        assetName: `Index Fund - ${buy.assetClass}`,
        action: 'buy',
        quantity: buy.shortfall / 100, // Assuming $100/share average
        estimatedPrice: 100,
        estimatedValue: buy.shortfall
      });
    }

    return trades;
  }

  /**
   * Calculate tax impact of proposed trades
   */
  private calculateTaxImpact(
    trades: RecommendedTrade[],
    holdings: PortfolioHolding[]
  ): TaxImpactAnalysis {
    let shortTermGains = 0;
    let longTermGains = 0;
    let capitalLosses = 0;
    const harvestingOpportunities: HarvestingOpportunity[] = [];

    for (const trade of trades) {
      if (trade.action === 'sell') {
        const holding = holdings.find(h => h.assetId === trade.assetId);
        if (holding) {
          const gainLoss = (trade.estimatedPrice - holding.averageCost) * trade.quantity;
          // Simplified: assume long-term if held > 1 year
          const isLongTerm = true; // Would check actual holding period
          
          if (gainLoss > 0) {
            if (isLongTerm) longTermGains += gainLoss;
            else shortTermGains += gainLoss;
          } else {
            capitalLosses += Math.abs(gainLoss);
            
            // Check for harvesting opportunity
            if (Math.abs(gainLoss) > 500) { // Minimum loss threshold
              harvestingOpportunities.push({
                assetId: trade.assetId,
                assetName: trade.assetName,
                lossAmount: Math.abs(gainLoss),
                taxBenefit: Math.abs(gainLoss) * this.config.longTermTaxRate,
                washSaleRisk: 'low',
                replacementAsset: `alt-${trade.assetId}`
              });
            }
          }
        }
      }
    }

    const netGain = shortTermGains + longTermGains - capitalLosses;
    const estimatedTaxLiability = 
      shortTermGains * this.config.shortTermTaxRate + 
      longTermGains * this.config.longTermTaxRate -
      Math.min(capitalLosses, 3000) * this.config.longTermTaxRate; // $3000 annual loss deduction limit

    return {
      shortTermGains,
      longTermGains,
      capitalLosses,
      estimatedTaxLiability,
      harvestingOpportunities,
      netTaxImpact: estimatedTaxLiability
    };
  }

  /**
   * Analyze cost-benefit of rebalancing
   */
  private analyzeCostBenefit(
    trades: RecommendedTrade[],
    taxImpact: TaxImpactAnalysis | undefined,
    portfolioValue: number
  ): CostBenefitAnalysis {
    const transactionCosts = trades.reduce(
      (sum, t) => sum + (t.estimatedValue * this.config.transactionCostPercent), 0
    );
    
    const taxCosts = taxImpact?.estimatedTaxLiability || 0;
    const totalCosts = transactionCosts + taxCosts;
    
    // Estimate benefit as risk reduction (simplified)
    const totalTradeValue = trades.reduce((sum, t) => sum + t.estimatedValue, 0);
    const expectedBenefit = (totalTradeValue / portfolioValue) * 0.5; // 0.5% benefit per 1% rebalanced

    const netBenefit = expectedBenefit - totalCosts;
    const benefitCostRatio = totalCosts > 0 ? expectedBenefit / totalCosts : Infinity;

    return {
      expectedBenefit,
      transactionCosts,
      taxCosts,
      totalCosts,
      netBenefit,
      benefitCostRatio,
      recommendation: benefitCostRatio > 2 ? 'proceed' : benefitCostRatio > 1 ? 'partial' : 'defer'
    };
  }

  /**
   * Estimate tax impact for a single trade
   */
  private estimateTaxImpact(holding: PortfolioHolding, sellValue: number): number {
    const gainPercent = (holding.currentPrice - holding.averageCost) / holding.averageCost;
    const gainAmount = sellValue * gainPercent;
    const taxRate = gainAmount > 0 ? this.config.longTermTaxRate : 0;
    return gainAmount * taxRate;
  }

  /**
   * Determine priority of rebalancing
   */
  private determinePriority(
    drifts: AllocationDrift[],
    costBenefit: CostBenefitAnalysis
  ): 'low' | 'medium' | 'high' | 'urgent' {
    const maxDrift = Math.max(...drifts.map(d => Math.abs(d.driftAmount)));
    
    if (maxDrift > 15 || costBenefit.recommendation === 'defer') return 'urgent';
    if (maxDrift > 10) return 'high';
    if (maxDrift > 5) return 'medium';
    return 'low';
  }

  /**
   * Calculate confidence in recommendation
   */
  private calculateConfidence(
    drifts: AllocationDrift[],
    costBenefit: CostBenefitAnalysis
  ): number {
    const driftScore = Math.min(1, drifts.reduce((sum, d) => sum + Math.abs(d.driftAmount), 0) / 50);
    const costScore = costBenefit.benefitCostRatio > 2 ? 1 : costBenefit.benefitCostRatio / 2;
    return Math.round((driftScore * 0.6 + costScore * 0.4) * 100) / 100;
  }

  /**
   * Get human-readable trigger description
   */
  private getTriggerDescription(triggerType: RebalancingTriggerType): string {
    switch (triggerType) {
      case RebalancingTriggerType.TIME_BASED: return 'Scheduled periodic rebalancing';
      case RebalancingTriggerType.THRESHOLD: return 'Allocation drift exceeded threshold';
      case RebalancingTriggerType.EVENT_DRIVEN: return 'Market event triggered rebalancing';
      case RebalancingTriggerType.TAX_LOSS_HARVESTING: return 'Tax-loss harvesting opportunity detected';
      default: return 'Manual rebalancing request';
    }
  }
}

/**
 * Factory function to create RebalancerService
 */
export function createRebalancerService(
  config?: Partial<RebalancerConfig>,
  logger?: ServiceLogger
): RebalancerService {
  return new RebalancerService(config, logger);
}
