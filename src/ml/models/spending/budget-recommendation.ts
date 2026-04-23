/**
 * Casper Spending Pattern Analysis Model - Budget Recommendation Engine
 * 
 * Implements budget recommendation engine for budget optimization including:
 * - Category-level budget recommendations
 * - Budget optimization plans
 * - Priority actions for budget improvement
 * - Risk assessment for budget changes
 * 
 * @module @casper/ml/models/spending/budget-recommendation
 */

import {
  BudgetRecommendation,
  BudgetOptimizationPlan,
  PriorityAction,
  SpendingTransaction,
  TimeGranularity
} from './types';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Logger interface
 */
interface BudgetLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
}

/**
 * Default logger implementation
 */
const defaultLogger: BudgetLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); }
};

/**
 * Budget Recommendation Configuration
 */
export interface BudgetRecommendationConfig {
  /** Risk tolerance level */
  riskTolerance: 'conservative' | 'moderate' | 'aggressive';
  /** Minimum confidence for recommendations */
  minConfidence: number;
  /** Consider seasonal patterns */
  considerSeasonality: boolean;
  /** Buffer percentage for unexpected expenses */
  bufferPercentage: number;
  /** Budget period (monthly, weekly, etc.) */
  budgetPeriod: 'weekly' | 'monthly' | 'quarterly';
}

/**
 * Category spending summary
 */
interface CategorySummary {
  categoryId: string;
  categoryName: string;
  totalSpending: number;
  averageSpending: number;
  maxSpending: number;
  minSpending: number;
  transactionCount: number;
  trend: 'increasing' | 'decreasing' | 'stable';
  trendPercent: number;
  volatility: number;
}

/**
 * Budget Recommendation Service
 * 
 * Provides personalized budget recommendations based on spending
 * analysis and financial goals.
 */
export class BudgetRecommendationService {
  private config: BudgetRecommendationConfig;
  private logger: BudgetLogger;

  constructor(config: BudgetRecommendationConfig, logger?: BudgetLogger) {
    this.config = config;
    this.logger = logger || defaultLogger;
  }

  /**
   * Generate budget recommendations for all categories
   * 
   * @param transactions - Historical transactions
   * @param categoryMetadata - Category metadata
   * @param currentBudgets - Current budget amounts (if any)
   * @returns Array of budget recommendations
   */
  generateRecommendations(
    transactions: SpendingTransaction[],
    categoryMetadata: Record<string, { name: string; type?: string; priority?: string }>,
    currentBudgets?: Record<string, number>
  ): BudgetRecommendation[] {
    if (transactions.length === 0) {
      this.logger.warn('No transactions provided for budget recommendations');
      return [];
    }

    // Calculate category summaries
    const summaries = this.calculateCategorySummaries(transactions, categoryMetadata);
    
    const recommendations: BudgetRecommendation[] = [];

    for (const summary of summaries) {
      const recommendation = this.generateCategoryRecommendation(
        summary,
        currentBudgets?.[summary.categoryId],
        categoryMetadata[summary.categoryId]
      );

      if (recommendation && recommendation.confidence >= this.config.minConfidence) {
        recommendations.push(recommendation);
      }
    }

    // Sort by priority (highest change impact first)
    return recommendations.sort((a, b) => 
      Math.abs(b.recommendedChange.percentage) - Math.abs(a.recommendedChange.percentage)
    );
  }

  /**
   * Generate budget optimization plan
   * 
   * @param userId - User ID
   * @param recommendations - Budget recommendations
   * @returns Budget optimization plan
   */
  generateOptimizationPlan(
    userId: string,
    recommendations: BudgetRecommendation[]
  ): BudgetOptimizationPlan {
    const totalCurrent = recommendations.reduce(
      (sum, r) => sum + (r.currentAmount || r.recommendedAmount), 0
    );
    const totalRecommended = recommendations.reduce(
      (sum, r) => sum + r.recommendedAmount, 0
    );

    const overallChange = totalRecommended - totalCurrent;
    const overallChangePercent = totalCurrent !== 0 ? (overallChange / totalCurrent) * 100 : 0;

    // Calculate potential savings
    const savingsCategories = recommendations
      .filter(r => r.recommendedChange.type === 'decrease')
      .map(r => r.categoryName);
    
    const monthlySavings = recommendations
      .filter(r => r.recommendedChange.type === 'decrease')
      .reduce((sum, r) => sum + r.recommendedChange.amount, 0);

    // Generate priority actions
    const priorityActions = this.generatePriorityActions(recommendations);

    return {
      userId,
      planId: `plan-${userId}-${Date.now()}`,
      totalCurrentBudget: Math.round(totalCurrent * 100) / 100,
      totalRecommendedBudget: Math.round(totalRecommended * 100) / 100,
      overallChange: {
        amount: Math.round(overallChange * 100) / 100,
        percentage: Math.round(overallChangePercent * 100) / 100
      },
      categoryRecommendations: recommendations,
      potentialSavings: {
        monthlySavings: Math.round(monthlySavings * 100) / 100,
        annualSavings: Math.round(monthlySavings * 12 * 100) / 100,
        savingsCategories
      },
      priorityActions,
      generatedAt: new Date()
    };
  }

  /**
   * Calculate category spending summaries
   */
  private calculateCategorySummaries(
    transactions: SpendingTransaction[],
    categoryMetadata: Record<string, { name: string }>
  ): CategorySummary[] {
    // Group by category
    const byCategory = new Map<string, SpendingTransaction[]>();
    
    for (const tx of transactions) {
      const existing = byCategory.get(tx.categoryId) || [];
      existing.push(tx);
      byCategory.set(tx.categoryId, existing);
    }

    const summaries: CategorySummary[] = [];

    for (const [categoryId, categoryTransactions] of byCategory.entries()) {
      const amounts = categoryTransactions.map(t => Math.abs(t.amount));
      const total = amounts.reduce((a, b) => a + b, 0);
      const sorted = [...amounts].sort((a, b) => a - b);

      // Calculate trend (compare first half to second half)
      const midPoint = Math.floor(categoryTransactions.length / 2);
      const firstHalf = categoryTransactions.slice(0, midPoint);
      const secondHalf = categoryTransactions.slice(midPoint);
      
      const firstHalfTotal = firstHalf.reduce((sum, t) => sum + Math.abs(t.amount), 0);
      const secondHalfTotal = secondHalf.reduce((sum, t) => sum + Math.abs(t.amount), 0);
      
      const trendPercent = firstHalfTotal !== 0
        ? ((secondHalfTotal - firstHalfTotal) / firstHalfTotal) * 100
        : 0;

      let trend: 'increasing' | 'decreasing' | 'stable';
      if (trendPercent > 10) trend = 'increasing';
      else if (trendPercent < -10) trend = 'decreasing';
      else trend = 'stable';

      // Calculate volatility (coefficient of variation)
      const mean = total / amounts.length;
      const variance = amounts.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / amounts.length;
      const volatility = mean !== 0 ? Math.sqrt(variance) / mean : 0;

      summaries.push({
        categoryId,
        categoryName: categoryMetadata[categoryId]?.name || categoryId,
        totalSpending: total,
        averageSpending: mean,
        maxSpending: sorted[sorted.length - 1] || 0,
        minSpending: sorted[0] || 0,
        transactionCount: categoryTransactions.length,
        trend,
        trendPercent,
        volatility
      });
    }

    return summaries;
  }

  /**
   * Generate recommendation for a single category
   */
  private generateCategoryRecommendation(
    summary: CategorySummary,
    currentBudget?: number,
    metadata?: { name: string; type?: string; priority?: string }
  ): BudgetRecommendation | null {
    // Calculate recommended budget based on historical spending
    let recommendedAmount = this.calculateRecommendedBudget(summary);

    // Apply buffer for unexpected expenses
    recommendedAmount *= (1 + this.config.bufferPercentage / 100);

    // Round to nearest dollar
    recommendedAmount = Math.round(recommendedAmount);

    // Determine change type
    const currentAmount = currentBudget || summary.totalSpending;
    const changeAmount = recommendedAmount - currentAmount;
    const changePercent = currentAmount !== 0 ? (changeAmount / currentAmount) * 100 : 0;

    let type: 'increase' | 'decrease' | 'maintain';
    if (changePercent > 5) type = 'increase';
    else if (changePercent < -5) type = 'decrease';
    else type = 'maintain';

    // Calculate confidence based on data quality
    const confidence = this.calculateConfidence(summary);

    // Generate basis for recommendation
    const basis = this.generateBasis(summary, type, changePercent);

    // Risk assessment
    const riskAssessment = this.assessRisk(summary, type, changePercent, metadata);

    return {
      id: `budget-${summary.categoryId}-${Date.now()}`,
      categoryId: summary.categoryId,
      categoryName: summary.categoryName,
      recommendedAmount,
      currentAmount: currentBudget,
      recommendedChange: {
        type,
        amount: Math.round(Math.abs(changeAmount) * 100) / 100,
        percentage: Math.round(Math.abs(changePercent) * 100) / 100
      },
      confidence,
      basis,
      riskAssessment,
      period: {
        start: new Date(),
        end: this.getPeriodEnd()
      },
      generatedAt: new Date()
    };
  }

  /**
   * Calculate recommended budget for a category
   */
  private calculateRecommendedBudget(summary: CategorySummary): number {
    let baseAmount: number;

    // Use different strategies based on trend and volatility
    if (summary.trend === 'increasing') {
      // For increasing trends, use recent average with upward adjustment
      baseAmount = summary.averageSpending * (1 + summary.trendPercent / 200);
    } else if (summary.trend === 'decreasing') {
      // For decreasing trends, use recent average
      baseAmount = summary.averageSpending;
    } else {
      // For stable trends, use overall average
      baseAmount = summary.averageSpending;
    }

    // Adjust for volatility
    if (summary.volatility > 0.5) {
      // High volatility - add more buffer
      baseAmount *= 1.2;
    } else if (summary.volatility > 0.3) {
      // Medium volatility
      baseAmount *= 1.1;
    }

    // Adjust for risk tolerance
    switch (this.config.riskTolerance) {
      case 'conservative':
        baseAmount *= 1.15;
        break;
      case 'aggressive':
        baseAmount *= 0.9;
        break;
      case 'moderate':
      default:
        break;
    }

    return baseAmount;
  }

  /**
   * Calculate confidence in recommendation
   */
  private calculateConfidence(summary: CategorySummary): number {
    let confidence = 0.5;

    // More transactions = higher confidence
    if (summary.transactionCount >= 30) confidence += 0.2;
    else if (summary.transactionCount >= 15) confidence += 0.1;
    else if (summary.transactionCount >= 5) confidence += 0.05;

    // Lower volatility = higher confidence
    if (summary.volatility < 0.2) confidence += 0.15;
    else if (summary.volatility < 0.4) confidence += 0.1;
    else if (summary.volatility < 0.6) confidence += 0.05;

    // Stable trend = higher confidence
    if (summary.trend === 'stable') confidence += 0.1;

    return Math.min(1, confidence);
  }

  /**
   * Generate basis for recommendation
   */
  private generateBasis(
    summary: CategorySummary,
    type: string,
    changePercent: number
  ): string[] {
    const basis: string[] = [];

    basis.push(`Based on ${summary.transactionCount} transactions`);
    basis.push(`Average spending: $${summary.averageSpending.toFixed(2)}`);

    if (summary.trend === 'increasing') {
      basis.push(`Spending trend is increasing (${summary.trendPercent.toFixed(1)}%)`);
    } else if (summary.trend === 'decreasing') {
      basis.push(`Spending trend is decreasing (${summary.trendPercent.toFixed(1)}%)`);
    }

    if (summary.volatility > 0.5) {
      basis.push('High spending volatility detected');
    }

    if (type === 'increase') {
      basis.push(`Recommend ${changePercent.toFixed(0)}% increase to accommodate growth`);
    } else if (type === 'decrease') {
      basis.push(`Potential ${changePercent.toFixed(0)}% savings opportunity`);
    }

    return basis;
  }

  /**
   * Assess risk for budget change
   */
  private assessRisk(
    summary: CategorySummary,
    type: string,
    changePercent: number,
    metadata?: { type?: string; priority?: string }
  ): { level: 'low' | 'medium' | 'high'; factors: string[]; mitigations: string[] } {
    const factors: string[] = [];
    const mitigations: string[] = [];
    let riskScore = 0;

    // Volatility risk
    if (summary.volatility > 0.5) {
      factors.push('High spending volatility');
      mitigations.push('Consider setting aside emergency fund');
      riskScore += 2;
    }

    // Trend risk
    if (summary.trend === 'increasing' && type === 'decrease') {
      factors.push('Budget decrease recommended despite increasing trend');
      mitigations.push('Monitor spending closely after budget change');
      riskScore += 2;
    }

    // Essential category risk
    if (metadata?.type === 'essential' && type === 'decrease') {
      factors.push('Essential category budget reduction');
      mitigations.push('Ensure minimum needs are met before reducing');
      riskScore += 1;
    }

    // Large change risk
    if (Math.abs(changePercent) > 20) {
      factors.push(`Significant budget change (${changePercent.toFixed(0)}%)`);
      mitigations.push('Consider gradual adjustment over 2-3 months');
      riskScore += 1;
    }

    let level: 'low' | 'medium' | 'high';
    if (riskScore >= 4) level = 'high';
    else if (riskScore >= 2) level = 'medium';
    else level = 'low';

    if (mitigations.length === 0) {
      mitigations.push('No specific mitigations needed');
    }

    return { level, factors, mitigations };
  }

  /**
   * Generate priority actions
   */
  private generatePriorityActions(recommendations: BudgetRecommendation[]): PriorityAction[] {
    const actions: PriorityAction[] = [];

    for (const rec of recommendations) {
      if (rec.recommendedChange.type === 'decrease' && rec.recommendedChange.percentage > 10) {
        actions.push({
          id: `action-${rec.id}-reduce`,
          type: 'reduce_spending',
          priority: Math.min(10, Math.round(rec.recommendedChange.percentage / 5)),
          categoryId: rec.categoryId,
          categoryName: rec.categoryName,
          description: `Reduce ${rec.categoryName} spending by $${rec.recommendedChange.amount.toFixed(0)} (${rec.recommendedChange.percentage.toFixed(0)}%)`,
          expectedImpact: {
            amount: rec.recommendedChange.amount,
            timeframe: 'monthly'
          },
          implementation: `Review ${rec.categoryName} expenses and identify areas for reduction`
        });
      }

      if (rec.riskAssessment.level === 'high') {
        actions.push({
          id: `action-${rec.id}-review`,
          type: 'review_pattern',
          priority: 8,
          categoryId: rec.categoryId,
          categoryName: rec.categoryName,
          description: `Review ${rec.categoryName} spending pattern due to high risk`,
          expectedImpact: {
            amount: 0,
            timeframe: 'ongoing'
          },
          implementation: 'Analyze spending patterns and consider setting up alerts'
        });
      }
    }

    return actions.sort((a, b) => b.priority - a.priority);
  }

  /**
   * Get period end date based on budget period
   */
  private getPeriodEnd(): Date {
    const end = new Date();
    switch (this.config.budgetPeriod) {
      case 'weekly':
        end.setDate(end.getDate() + 7);
        break;
      case 'monthly':
        end.setMonth(end.getMonth() + 1);
        break;
      case 'quarterly':
        end.setMonth(end.getMonth() + 3);
        break;
    }
    return end;
  }
}

/**
 * Factory function to create BudgetRecommendationService
 * 
 * @param config - Budget recommendation configuration
 * @param logger - Optional logger instance
 * @returns BudgetRecommendationService instance
 */
export function createBudgetRecommendationService(
  config: BudgetRecommendationConfig,
  logger?: BudgetLogger
): BudgetRecommendationService {
  return new BudgetRecommendationService(config, logger);
}
