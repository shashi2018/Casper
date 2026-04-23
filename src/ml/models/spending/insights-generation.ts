/**
 * Casper Spending Pattern Analysis Model - Insights Generation
 * 
 * Implements personalized insights generation including:
 * - Spending trend insights
 * - Anomaly insights
 * - Savings opportunity insights
 * - Recurring expense insights
 * - Seasonal pattern insights
 * - Predictive insights
 * 
 * @module @casper/ml/models/spending/insights-generation
 */

import {
  PersonalizedInsight,
  InsightType,
  SpendingTransaction,
  TimeSeriesAnalysisResult,
  EnhancedAnomalyResult,
  PredictiveForecastResult,
  BudgetRecommendation,
  SpendingModelConfig
} from './types';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Logger interface
 */
interface InsightsLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
}

/**
 * Default logger implementation
 */
const defaultLogger: InsightsLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); }
};

/**
 * Insights Generation Configuration
 */
export interface InsightsConfig {
  /** Maximum insights to generate */
  maxInsights: number;
  /** Minimum relevance score */
  minRelevanceScore: number;
  /** Insight types to generate */
  insightTypes: InsightType[];
  /** Personalization factors */
  personalizationFactors: {
    considerSpendingHistory: boolean;
    considerFinancialGoals: boolean;
    considerRiskProfile: boolean;
  };
}

/**
 * Insights Generation Service
 * 
 * Generates meaningful, actionable insights about user spending
 * habits and financial behavior.
 */
export class InsightsGenerationService {
  private config: InsightsConfig;
  private logger: InsightsLogger;

  constructor(config: InsightsConfig, logger?: InsightsLogger) {
    this.config = config;
    this.logger = logger || defaultLogger;
  }

  /**
   * Generate personalized insights
   * 
   * @param transactions - Historical transactions
   * @param timeSeriesResults - Time series analysis results
   * @param anomalyResults - Anomaly detection results
   * @param forecastResults - Predictive forecast results
   * @param budgetRecommendations - Budget recommendations
   * @param categoryMetadata - Category metadata
   * @returns Array of personalized insights
   */
  generateInsights(
    transactions: SpendingTransaction[],
    timeSeriesResults: TimeSeriesAnalysisResult[],
    anomalyResults: EnhancedAnomalyResult[],
    forecastResults: PredictiveForecastResult[],
    budgetRecommendations: BudgetRecommendation[],
    categoryMetadata: Record<string, { name: string; type?: string }>
  ): PersonalizedInsight[] {
    const insights: PersonalizedInsight[] = [];

    // Generate different types of insights
    if (this.config.insightTypes.includes(InsightType.SPENDING_TREND)) {
      insights.push(...this.generateSpendingTrendInsights(timeSeriesResults, categoryMetadata));
    }

    if (this.config.insightTypes.includes(InsightType.ANOMALY)) {
      insights.push(...this.generateAnomalyInsights(anomalyResults, categoryMetadata));
    }

    if (this.config.insightTypes.includes(InsightType.SAVINGS_OPPORTUNITY)) {
      insights.push(...this.generateSavingsOpportunityInsights(budgetRecommendations, categoryMetadata));
    }

    if (this.config.insightTypes.includes(InsightType.RECURRING_EXPENSE)) {
      insights.push(...this.generateRecurringExpenseInsights(transactions, categoryMetadata));
    }

    if (this.config.insightTypes.includes(InsightType.SEASONAL_PATTERN)) {
      insights.push(...this.generateSeasonalPatternInsights(timeSeriesResults, categoryMetadata));
    }

    if (this.config.insightTypes.includes(InsightType.PREDICTIVE)) {
      insights.push(...this.generatePredictiveInsights(forecastResults, categoryMetadata));
    }

    if (this.config.insightTypes.includes(InsightType.CATEGORY_COMPARISON)) {
      insights.push(...this.generateCategoryComparisonInsights(timeSeriesResults, categoryMetadata));
    }

    // Filter by minimum relevance score
    const filtered = insights.filter(i => i.relevanceScore >= this.config.minRelevanceScore);

    // Sort by relevance score and priority
    filtered.sort((a, b) => {
      const scoreDiff = b.relevanceScore - a.relevanceScore;
      if (scoreDiff !== 0) return scoreDiff;
      return this.priorityValue(b.priority) - this.priorityValue(a.priority);
    });

    // Limit to max insights
    return filtered.slice(0, this.config.maxInsights);
  }

  /**
   * Generate spending trend insights
   */
  private generateSpendingTrendInsights(
    timeSeriesResults: TimeSeriesAnalysisResult[],
    categoryMetadata: Record<string, { name: string }>
  ): PersonalizedInsight[] {
    const insights: PersonalizedInsight[] = [];

    for (const result of timeSeriesResults) {
      const trend = result.trend;
      const categoryName = categoryMetadata[result.categoryId]?.name || result.categoryName;

      if (trend.direction === 'increasing') {
        const changePercent = trend.slope !== 0 ? (trend.slope / (result.statistics.mean || 1)) * 100 : 0;
        
        insights.push({
          id: `trend-increasing-${result.categoryId}`,
          type: InsightType.SPENDING_TREND,
          title: `${categoryName} spending is increasing`,
          description: `Your ${categoryName} spending has been trending upward.`,
          details: `Over the analyzed period, your ${categoryName} spending increased by approximately ${changePercent.toFixed(1)}% per period. Your average spending is $${result.statistics.mean.toFixed(2)}.`,
          supportingData: {
            trend: trend.direction,
            slope: trend.slope,
            rSquared: trend.rSquared,
            averageSpending: result.statistics.mean
          },
          recommendations: [
            `Review your ${categoryName} expenses to identify areas for reduction`,
            'Set a budget limit for this category',
            'Consider alternatives that might be more cost-effective'
          ],
          relevanceScore: Math.min(1, trend.strength * 1.2),
          priority: trend.strength > 0.7 ? 'high' : 'medium',
          categoryIds: [result.categoryId],
          viewed: false,
          actedUpon: false,
          generatedAt: new Date()
        });
      } else if (trend.direction === 'decreasing') {
        insights.push({
          id: `trend-decreasing-${result.categoryId}`,
          type: InsightType.SPENDING_TREND,
          title: `Great job! ${categoryName} spending is decreasing`,
          description: `Your ${categoryName} spending has been trending downward.`,
          details: `Over the analyzed period, your ${categoryName} spending has been decreasing. This is a positive trend for your financial health.`,
          supportingData: {
            trend: trend.direction,
            slope: trend.slope,
            rSquared: trend.rSquared
          },
          recommendations: [
            'Keep up the good work!',
            'Consider redirecting the savings to your emergency fund or investments'
          ],
          relevanceScore: Math.min(1, trend.strength),
          priority: 'low',
          categoryIds: [result.categoryId],
          viewed: false,
          actedUpon: false,
          generatedAt: new Date()
        });
      }
    }

    return insights;
  }

  /**
   * Generate anomaly insights
   */
  private generateAnomalyInsights(
    anomalyResults: EnhancedAnomalyResult[],
    categoryMetadata: Record<string, { name: string }>
  ): PersonalizedInsight[] {
    const insights: PersonalizedInsight[] = [];

    // Group anomalies by category
    const byCategory = new Map<string, EnhancedAnomalyResult[]>();
    for (const anomaly of anomalyResults) {
      const existing = byCategory.get(anomaly.categoryId) || [];
      existing.push(anomaly);
      byCategory.set(anomaly.categoryId, existing);
    }

    for (const [categoryId, anomalies] of byCategory.entries()) {
      const categoryName = categoryMetadata[categoryId]?.name || categoryId;
      const highSeverity = anomalies.filter(a => a.severity === 'high' || a.severity === 'critical');

      if (highSeverity.length > 0) {
        insights.push({
          id: `anomaly-${categoryId}`,
          type: InsightType.ANOMALY,
          title: `Unusual spending detected in ${categoryName}`,
          description: `We found ${highSeverity.length} unusual transaction(s) in your ${categoryName} category.`,
          details: `The largest anomaly was $${Math.max(...highSeverity.map(a => a.actualValue)).toFixed(2)}, which is significantly higher than your typical spending of $${highSeverity[0].statisticalContext.historicalMean.toFixed(2)}.`,
          supportingData: {
            anomalyCount: anomalies.length,
            highSeverityCount: highSeverity.length,
            maxAnomaly: Math.max(...anomalies.map(a => a.actualValue))
          },
          recommendations: [
            'Review the flagged transactions',
            'Verify these transactions with your records',
            'Consider setting up transaction alerts for this category'
          ],
          relevanceScore: Math.min(1, highSeverity.length * 0.3 + 0.4),
          priority: highSeverity.length > 2 ? 'urgent' : 'high',
          categoryIds: [categoryId],
          viewed: false,
          actedUpon: false,
          generatedAt: new Date()
        });
      }
    }

    return insights;
  }

  /**
   * Generate savings opportunity insights
   */
  private generateSavingsOpportunityInsights(
    budgetRecommendations: BudgetRecommendation[],
    categoryMetadata: Record<string, { name: string }>
  ): PersonalizedInsight[] {
    const insights: PersonalizedInsight[] = [];

    const decreaseRecs = budgetRecommendations.filter(r => r.recommendedChange.type === 'decrease');

    if (decreaseRecs.length > 0) {
      const totalSavings = decreaseRecs.reduce((sum, r) => sum + r.recommendedChange.amount, 0);
      const topCategories = decreaseRecs.slice(0, 3).map(r => r.categoryName);

      insights.push({
        id: 'savings-opportunity',
        type: InsightType.SAVINGS_OPPORTUNITY,
        title: `Potential monthly savings of $${totalSavings.toFixed(0)}`,
        description: 'We identified opportunities to reduce your spending in several categories.',
        details: `You could potentially save $${totalSavings.toFixed(0)} per month by adjusting your spending in ${topCategories.join(', ')}. This adds up to $${(totalSavings * 12).toFixed(0)} annually.`,
        supportingData: {
          totalMonthlySavings: totalSavings,
          totalAnnualSavings: totalSavings * 12,
          categories: topCategories
        },
        recommendations: [
          `Focus on reducing spending in ${topCategories[0]}`,
          'Set specific budget limits for each category',
          'Track your progress weekly'
        ],
        relevanceScore: Math.min(1, 0.5 + totalSavings / 500),
        priority: totalSavings > 200 ? 'high' : 'medium',
        categoryIds: decreaseRecs.map(r => r.categoryId),
        viewed: false,
        actedUpon: false,
        generatedAt: new Date()
      });
    }

    return insights;
  }

  /**
   * Generate recurring expense insights
   */
  private generateRecurringExpenseInsights(
    transactions: SpendingTransaction[],
    categoryMetadata: Record<string, { name: string }>
  ): PersonalizedInsight[] {
    const insights: PersonalizedInsight[] = [];

    // Find recurring patterns (same merchant, similar amount, regular frequency)
    const merchantGroups = new Map<string, SpendingTransaction[]>();
    
    for (const tx of transactions) {
      if (!tx.merchantName) continue;
      const key = `${tx.categoryId}-${tx.merchantName.toLowerCase()}`;
      const existing = merchantGroups.get(key) || [];
      existing.push(tx);
      merchantGroups.set(key, existing);
    }

    const recurringExpenses: Array<{ merchant: string; category: string; amount: number; frequency: string }> = [];

    for (const [key, txs] of merchantGroups.entries()) {
      if (txs.length >= 2) {
        // Check for regular frequency
        const sorted = [...txs].sort((a, b) => a.date.getTime() - b.date.getTime());
        const intervals: number[] = [];
        for (let i = 1; i < sorted.length; i++) {
          const daysDiff = (sorted[i].date.getTime() - sorted[i - 1].date.getTime()) / (1000 * 60 * 60 * 24);
          intervals.push(daysDiff);
        }

        if (intervals.length > 0) {
          const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
          const avgAmount = txs.reduce((sum, t) => sum + Math.abs(t.amount), 0) / txs.length;

          let frequency = 'irregular';
          if (avgInterval >= 25 && avgInterval <= 35) frequency = 'monthly';
          else if (avgInterval >= 12 && avgInterval <= 18) frequency = 'biweekly';
          else if (avgInterval >= 6 && avgInterval <= 10) frequency = 'weekly';
          else if (avgInterval >= 85 && avgInterval <= 95) frequency = 'quarterly';

          if (frequency !== 'irregular') {
            const parts = key.split('-');
            const categoryId = parts[0];
            recurringExpenses.push({
              merchant: txs[0].merchantName || 'Unknown',
              category: categoryMetadata[categoryId]?.name || categoryId,
              amount: avgAmount,
              frequency
            });
          }
        }
      }
    }

    if (recurringExpenses.length > 0) {
      const totalMonthly = recurringExpenses.reduce((sum, r) => {
        switch (r.frequency) {
          case 'weekly': return sum + r.amount * 4.33;
          case 'biweekly': return sum + r.amount * 2.17;
          case 'monthly': return sum + r.amount;
          case 'quarterly': return sum + r.amount / 3;
          default: return sum + r.amount;
        }
      }, 0);

      insights.push({
        id: 'recurring-expenses',
        type: InsightType.RECURRING_EXPENSE,
        title: `You have ${recurringExpenses.length} recurring expenses totaling $${totalMonthly.toFixed(0)}/month`,
        description: 'We identified several recurring expenses in your spending history.',
        details: `Your recurring expenses include ${recurringExpenses.slice(0, 3).map(r => `${r.merchant} ($${r.amount.toFixed(0)}/${r.frequency})`).join(', ')}. These total approximately $${totalMonthly.toFixed(0)} per month.`,
        supportingData: {
          recurringCount: recurringExpenses.length,
          totalMonthly: totalMonthly,
          expenses: recurringExpenses.slice(0, 10)
        },
        recommendations: [
          'Review your recurring expenses for any subscriptions you no longer use',
          'Consider negotiating better rates for essential recurring expenses',
          'Set up alerts for any new recurring charges'
        ],
        relevanceScore: Math.min(1, 0.4 + recurringExpenses.length * 0.05),
        priority: totalMonthly > 500 ? 'high' : 'medium',
        categoryIds: [...new Set(recurringExpenses.map(r => r.category))],
        viewed: false,
        actedUpon: false,
        generatedAt: new Date()
      });
    }

    return insights;
  }

  /**
   * Generate seasonal pattern insights
   */
  private generateSeasonalPatternInsights(
    timeSeriesResults: TimeSeriesAnalysisResult[],
    categoryMetadata: Record<string, { name: string }>
  ): PersonalizedInsight[] {
    const insights: PersonalizedInsight[] = [];

    for (const result of timeSeriesResults) {
      for (const pattern of result.seasonalPatterns) {
        const categoryName = categoryMetadata[result.categoryId]?.name || result.categoryName;
        
        insights.push({
          id: `seasonal-${result.categoryId}-${pattern.type}`,
          type: InsightType.SEASONAL_PATTERN,
          title: `${categoryName} has a ${pattern.type} spending pattern`,
          description: `We detected a ${pattern.type} pattern in your ${categoryName} spending.`,
          details: `Your ${categoryName} spending shows a consistent ${pattern.type} pattern with ${Math.round(pattern.confidence * 100)}% confidence. Spending tends to vary by approximately $${pattern.amplitude.toFixed(2)} throughout the cycle.`,
          supportingData: {
            patternType: pattern.type,
            period: pattern.period,
            strength: pattern.strength,
            confidence: pattern.confidence,
            amplitude: pattern.amplitude
          },
          recommendations: [
            `Plan your ${categoryName} budget accounting for this pattern`,
            'Consider setting aside extra funds during high-spending periods',
            'Look for opportunities to shift discretionary spending to lower periods'
          ],
          relevanceScore: pattern.confidence * pattern.strength,
          priority: pattern.strength > 0.5 ? 'medium' : 'low',
          categoryIds: [result.categoryId],
          viewed: false,
          actedUpon: false,
          generatedAt: new Date()
        });
      }
    }

    return insights;
  }

  /**
   * Generate predictive insights
   */
  private generatePredictiveInsights(
    forecastResults: PredictiveForecastResult[],
    categoryMetadata: Record<string, { name: string }>
  ): PersonalizedInsight[] {
    const insights: PersonalizedInsight[] = [];

    for (const forecast of forecastResults) {
      const categoryName = categoryMetadata[forecast.categoryId]?.name || forecast.categoryName;

      insights.push({
        id: `predictive-${forecast.categoryId}`,
        type: InsightType.PREDICTIVE,
        title: `Predicted ${categoryName} spending: $${forecast.summary.totalPredictedSpending.toFixed(0)} in next ${forecast.horizonDays} days`,
        description: `Based on your spending patterns, we predict your ${categoryName} expenses for the next ${forecast.horizonDays} days.`,
        details: `We predict you'll spend approximately $${forecast.summary.totalPredictedSpending.toFixed(0)} on ${categoryName} over the next ${forecast.horizonDays} days. This is ${forecast.summary.trendDirection.includes('increasing') ? 'higher' : forecast.summary.trendDirection.includes('decreasing') ? 'lower' : 'similar'} to your historical average.`,
        supportingData: {
          predictedTotal: forecast.summary.totalPredictedSpending,
          averageSpending: forecast.summary.averageSpending,
          trendDirection: forecast.summary.trendDirection,
          modelAccuracy: forecast.modelMetrics
        },
        recommendations: [
          `Budget $${forecast.summary.totalPredictedSpending.toFixed(0)} for ${categoryName}`,
          'Monitor your actual spending against this prediction',
          forecast.summary.trendDirection.includes('increasing') 
            ? 'Consider ways to reduce spending in this category'
            : 'Your spending is on track'
        ],
        relevanceScore: Math.min(1, forecast.modelMetrics.rSquared + 0.3),
        priority: forecast.summary.trendDirection.includes('strongly') ? 'high' : 'medium',
        categoryIds: [forecast.categoryId],
        viewed: false,
        actedUpon: false,
        generatedAt: new Date()
      });
    }

    return insights;
  }

  /**
   * Generate category comparison insights
   */
  private generateCategoryComparisonInsights(
    timeSeriesResults: TimeSeriesAnalysisResult[],
    categoryMetadata: Record<string, { name: string }>
  ): PersonalizedInsight[] {
    const insights: PersonalizedInsight[] = [];

    if (timeSeriesResults.length < 2) return insights;

    // Find top spending categories
    const sorted = [...timeSeriesResults].sort((a, b) => b.statistics.sum - a.statistics.sum);
    const top3 = sorted.slice(0, 3);
    const totalSpending = sorted.reduce((sum, r) => sum + r.statistics.sum, 0);

    if (totalSpending > 0) {
      const topCategoryNames = top3.map(r => categoryMetadata[r.categoryId]?.name || r.categoryName);
      const topPercentages = top3.map(r => ((r.statistics.sum / totalSpending) * 100).toFixed(0));

      insights.push({
        id: 'category-comparison',
        type: InsightType.CATEGORY_COMPARISON,
        title: `Your top spending categories`,
        description: `Your spending is concentrated in a few categories.`,
        details: `Your top 3 spending categories are ${topCategoryNames.join(', ')}, accounting for ${topPercentages.join('%') + '%'} of your total spending.`,
        supportingData: {
          topCategories: top3.map((r, i) => ({
            name: topCategoryNames[i],
            amount: r.statistics.sum,
            percentage: parseFloat(topPercentages[i])
          })),
          totalSpending
        },
        recommendations: [
          `Focus budgeting efforts on ${topCategoryNames[0]}`,
          'Review if spending distribution aligns with your priorities',
          'Consider if any categories can be reduced'
        ],
        relevanceScore: 0.7,
        priority: 'medium',
        categoryIds: top3.map(r => r.categoryId),
        viewed: false,
        actedUpon: false,
        generatedAt: new Date()
      });
    }

    return insights;
  }

  /**
   * Get numeric value for priority
   */
  private priorityValue(priority: string): number {
    switch (priority) {
      case 'urgent': return 4;
      case 'high': return 3;
      case 'medium': return 2;
      case 'low': return 1;
      default: return 0;
    }
  }
}

/**
 * Factory function to create InsightsGenerationService
 * 
 * @param config - Insights generation configuration
 * @param logger - Optional logger instance
 * @returns InsightsGenerationService instance
 */
export function createInsightsGenerationService(
  config: InsightsConfig,
  logger?: InsightsLogger
): InsightsGenerationService {
  return new InsightsGenerationService(config, logger);
}
