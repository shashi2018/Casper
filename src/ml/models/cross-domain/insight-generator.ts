/**
 * Casper Cross-Domain Recommendation Engine - Insight Generator
 * 
 * Generates holistic insights from cross-domain correlations,
 * providing meaningful narratives and actionable intelligence.
 * 
 * @module @casper/ml/models/cross-domain/insight-generator
 */

import {
  CrossDomainCorrelation,
  HolisticInsight,
  CrossDomainRecommendation,
  MetricChange,
  CrossDomainModelConfig,
  DEFAULT_CROSS_DOMAIN_CONFIG,
  RecommendationActionType,
  RecommendationUrgency,
  RecommendationImpact,
  EvidenceItem,
  ActionStep,
  RiskItem
} from './types';

import { DataDomain, UnifiedDataPoint, InsightCategory, EventPriority } from '../../../pipeline/types';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); },
  debug: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.debug(msg, meta ?? {}); }
};

/**
 * Cross-Domain Insight Generator
 * 
 * Transforms correlation data into meaningful insights with narratives,
 * recommendations, and supporting evidence.
 */
export class InsightGenerator {
  private readonly config: CrossDomainModelConfig;
  private readonly logger: ServiceLogger;
  private readonly insights: Map<string, HolisticInsight> = new Map();

  /**
   * Create a new insight generator
   * 
   * @param config - Model configuration
   * @param logger - Optional logger
   */
  constructor(
    config?: Partial<CrossDomainModelConfig>,
    logger?: ServiceLogger
  ) {
    this.config = { ...DEFAULT_CROSS_DOMAIN_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Generate insights from correlations
   * 
   * @param userId - User identifier
   * @param correlations - Detected correlations
   * @param dataPoints - Supporting data points
   * @returns Generated insights
   */
  generateInsights(
    userId: string,
    correlations: CrossDomainCorrelation[],
    dataPoints: UnifiedDataPoint[]
  ): HolisticInsight[] {
    if (!this.config.insightGeneration.enabled) {
      this.logger.debug('Insight generation is disabled');
      return [];
    }

    this.logger.info('Generating insights from correlations', {
      userId,
      correlationCount: correlations.length
    });

    const insights: HolisticInsight[] = [];

    // Group correlations by domain pairs
    const groupedCorrelations = this.groupByDomainPairs(correlations);

    // Generate insights for each group
    for (const [pairKey, pairCorrelations] of groupedCorrelations) {
      if (pairCorrelations.length === 0) continue;

      const insight = this.createInsight(
        userId,
        pairCorrelations,
        dataPoints
      );

      if (insight && insight.confidence >= this.config.insightGeneration.minConfidence) {
        insights.push(insight);
        this.insights.set(insight.id, insight);
      }

      if (insights.length >= this.config.insightGeneration.maxInsights) {
        break;
      }
    }

    // Sort by confidence and priority
    insights.sort((a, b) => {
      if (a.priority !== b.priority) {
        return this.priorityOrder(a.priority) - this.priorityOrder(b.priority);
      }
      return b.confidence - a.confidence;
    });

    this.logger.info('Insight generation completed', {
      userId,
      insightCount: insights.length
    });

    return insights;
  }

  /**
   * Generate recommendations for an insight
   * 
   * @param insight - Insight to generate recommendations for
   * @returns Generated recommendations
   */
  generateRecommendations(insight: HolisticInsight): CrossDomainRecommendation[] {
    if (!this.config.recommendationEngine.enabled) {
      return [];
    }

    const recommendations: CrossDomainRecommendation[] = [];

    // Generate recommendations based on insight category and correlations
    for (const correlation of insight.correlations) {
      const recs = this.createRecommendationsForCorrelation(insight, correlation);
      recommendations.push(...recs);

      if (recommendations.length >= this.config.recommendationEngine.maxRecommendationsPerInsight * insight.correlations.length) {
        break;
      }
    }

    // Filter by minimum impact score
    return recommendations.filter(r => r.impactScore >= this.config.recommendationEngine.minImpactScore);
  }

  /**
   * Get stored insights
   * 
   * @param userId - User identifier
   * @returns Array of insights
   */
  getInsights(userId: string): HolisticInsight[] {
    return Array.from(this.insights.values()).filter(i => i.userId === userId);
  }

  /**
   * Clear stored insights
   */
  clearInsights(): void {
    this.insights.clear();
  }

  /**
   * Group correlations by domain pairs
   */
  private groupByDomainPairs(correlations: CrossDomainCorrelation[]): Map<string, CrossDomainCorrelation[]> {
    const grouped = new Map<string, CrossDomainCorrelation[]>();

    for (const corr of correlations) {
      const key = corr.domains.sort().join('-');
      const existing = grouped.get(key) || [];
      existing.push(corr);
      grouped.set(key, existing);
    }

    return grouped;
  }

  /**
   * Create an insight from correlations
   */
  private createInsight(
    userId: string,
    correlations: CrossDomainCorrelation[],
    dataPoints: UnifiedDataPoint[]
  ): HolisticInsight | null {
    if (correlations.length === 0) return null;

    const domains = [...new Set(correlations.flatMap(c => c.domains))];
    const category = this.determineCategory(domains, correlations);
    const priority = this.determinePriority(correlations);
    const confidence = this.calculateInsightConfidence(correlations);

    // Generate narrative
    const narrative = this.generateNarrative(domains, correlations, category);
    const title = this.generateTitle(domains, category);

    // Extract key metrics
    const keyMetrics = this.extractKeyMetrics(correlations, dataPoints);

    const now = new Date();

    return {
      id: `insight-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId,
      title,
      narrative,
      domains,
      category,
      priority,
      confidence,
      correlations,
      recommendations: [],
      keyMetrics,
      createdAt: now,
      expiresAt: new Date(now.getTime() + this.config.insightGeneration.insightExpirationMs)
    };
  }

  /**
   * Determine insight category
   */
  private determineCategory(
    domains: DataDomain[],
    correlations: CrossDomainCorrelation[]
  ): InsightCategory {
    const domainSet = new Set(domains);

    if (domainSet.has(DataDomain.HEALTH) && domainSet.has(DataDomain.FINANCIAL)) {
      return InsightCategory.HEALTH_FINANCE;
    }
    if (domainSet.has(DataDomain.HEALTH) && domainSet.has(DataDomain.TRAVEL)) {
      return InsightCategory.HEALTH_TRAVEL;
    }
    if (domainSet.has(DataDomain.NEWS) && domainSet.has(DataDomain.HEALTH)) {
      return InsightCategory.NEWS_MOOD;
    }
    if (domainSet.has(DataDomain.FINANCIAL) && domainSet.has(DataDomain.TRAVEL)) {
      return InsightCategory.FINANCE_TRAVEL;
    }

    return InsightCategory.LIFESTYLE;
  }

  /**
   * Determine insight priority
   */
  private determinePriority(correlations: CrossDomainCorrelation[]): EventPriority {
    const maxCoefficient = Math.max(...correlations.map(c => Math.abs(c.coefficient)));

    if (maxCoefficient >= 0.7) return EventPriority.CRITICAL;
    if (maxCoefficient >= 0.5) return EventPriority.HIGH;
    if (maxCoefficient >= 0.3) return EventPriority.MEDIUM;
    return EventPriority.LOW;
  }

  /**
   * Calculate insight confidence
   */
  private calculateInsightConfidence(correlations: CrossDomainCorrelation[]): number {
    if (correlations.length === 0) return 0;

    const avgConfidence = correlations.reduce((sum, c) => sum + c.confidence, 0) / correlations.length;
    const correlationCountBonus = Math.min(0.2, correlations.length * 0.05);

    return Math.min(1, avgConfidence + correlationCountBonus);
  }

  /**
   * Generate insight narrative
   */
  private generateNarrative(
    domains: DataDomain[],
    correlations: CrossDomainCorrelation[],
    category: InsightCategory
  ): string {
    const domainNames = domains.map(d => d.toString()).join(' and ');
    const strongestCorr = correlations.reduce((max, c) =>
      Math.abs(c.coefficient) > Math.abs(max.coefficient) ? c : max
    , correlations[0]);

    const direction = strongestCorr.coefficient > 0 ? 'increases with' : 'decreases as';
    const strength = strongestCorr.strength;

    const narratives: Record<InsightCategory, string> = {
      [InsightCategory.HEALTH_FINANCE]:
        `We've detected a ${strength} relationship between your health and financial patterns. Your ${strongestCorr.factors[0]?.field || 'health metrics'} ${direction} your ${strongestCorr.factors[1]?.field || 'financial metrics'}. This suggests that improvements in one area could positively impact the other.`,
      [InsightCategory.HEALTH_TRAVEL]:
        `Your travel habits show a ${strength} correlation with your health metrics. Specifically, ${strongestCorr.factors[0]?.field || 'travel stress'} appears to ${direction} ${strongestCorr.factors[1]?.field || 'health indicators'}. Consider adjusting your travel routine for better health outcomes.`,
      [InsightCategory.NEWS_MOOD]:
        `There's a ${strength} connection between your news consumption and mood. Your ${strongestCorr.factors[0]?.field || 'news sentiment'} ${direction} your ${strongestCorr.factors[1]?.field || 'mood indicators'}. Being mindful of media consumption could improve your wellbeing.`,
      [InsightCategory.FINANCE_TRAVEL]:
        `Your financial and travel patterns are ${strength} correlated. ${strongestCorr.factors[0]?.field || 'Spending patterns'} ${direction} ${strongestCorr.factors[1]?.field || 'travel frequency'}. This insight could help optimize both your budget and travel plans.`,
      [InsightCategory.HEALTH_PRODUCTIVITY]:
        `Your health metrics show a ${strength} relationship with productivity indicators. ${strongestCorr.factors[0]?.field || 'Health factors'} ${direction} your productivity levels.`,
      [InsightCategory.LIFESTYLE]:
        `We've identified a ${strength} pattern between ${domainNames}. This cross-domain insight could help you make more informed lifestyle decisions.`,
      [InsightCategory.RISK_ALERT]:
        `Alert: A ${strength} correlation has been detected that may indicate a risk to your wellbeing. ${strongestCorr.factors[0]?.field || 'Factor A'} ${direction} ${strongestCorr.factors[1]?.field || 'Factor B'}.`,
      [InsightCategory.OPPORTUNITY]:
        `Opportunity detected! A ${strength} relationship between ${domainNames} suggests potential for improvement.`,
      [InsightCategory.GENERAL]:
        `Analysis reveals a ${strength} relationship between ${domainNames}. The correlation coefficient of ${strongestCorr.coefficient.toFixed(2)} suggests meaningful patterns worth exploring.`
    };

    return narratives[category] || narratives[InsightCategory.GENERAL];
  }

  /**
   * Generate insight title
   */
  private generateTitle(domains: DataDomain[], category: InsightCategory): string {
    const domainNames = domains.map(d => d.charAt(0).toUpperCase() + d.slice(1)).join(' & ');

    const titles: Record<InsightCategory, string> = {
      [InsightCategory.HEALTH_FINANCE]: `${domainNames} Connection Detected`,
      [InsightCategory.HEALTH_TRAVEL]: `${domainNames} Pattern Found`,
      [InsightCategory.NEWS_MOOD]: `Media Impact on Wellbeing`,
      [InsightCategory.FINANCE_TRAVEL]: `${domainNames} Relationship`,
      [InsightCategory.HEALTH_PRODUCTIVITY]: `Health-Productivity Link`,
      [InsightCategory.LIFESTYLE]: `${domainNames} Lifestyle Insight`,
      [InsightCategory.RISK_ALERT]: `Cross-Domain Risk Alert`,
      [InsightCategory.OPPORTUNITY]: `Cross-Domain Opportunity`,
      [InsightCategory.GENERAL]: `${domainNames} Pattern Detected`
    };

    return titles[category] || titles[InsightCategory.GENERAL];
  }

  /**
   * Extract key metrics from correlations
   */
  private extractKeyMetrics(
    correlations: CrossDomainCorrelation[],
    dataPoints: UnifiedDataPoint[]
  ): MetricChange[] {
    const metrics: MetricChange[] = [];

    for (const corr of correlations) {
      for (const factor of corr.factors) {
        if (factor.currentValue !== undefined) {
          metrics.push({
            name: factor.name,
            domain: factor.domain,
            previousValue: factor.currentValue * 0.9, // Simulated previous value
            currentValue: factor.currentValue,
            changePercent: 10,
            trend: factor.currentValue > 50 ? 'improving' : 'declining',
            significance: corr.strength === 'strong' || corr.strength === 'very_strong' ? 'high' : 'medium'
          });
        }
      }
    }

    return metrics.slice(0, 10);
  }

  /**
   * Create recommendations for a correlation
   */
  private createRecommendationsForCorrelation(
    insight: HolisticInsight,
    correlation: CrossDomainCorrelation
  ): CrossDomainRecommendation[] {
    const recommendations: CrossDomainRecommendation[] = [];

    // Generate based on correlation type and domains
    if (correlation.domains.includes(DataDomain.HEALTH) && correlation.domains.includes(DataDomain.FINANCIAL)) {
      if (correlation.coefficient > 0.4) {
        recommendations.push({
          id: `rec-${Date.now()}-1`,
          userId: insight.userId,
          title: 'Monitor Spending During High-Stress Periods',
          description: 'Your data shows that spending increases during high-stress periods. Consider tracking expenses more carefully when stress levels rise.',
          actionType: RecommendationActionType.START,
          category: InsightCategory.HEALTH_FINANCE,
          domains: [DataDomain.HEALTH, DataDomain.FINANCIAL],
          correlationIds: [correlation.id],
          priority: EventPriority.HIGH,
          urgency: RecommendationUrgency.SOON,
          impact: RecommendationImpact.MODERATE,
          impactScore: 65,
          effortLevel: 'low',
          timeframe: '1-2 weeks',
          actionSteps: [
            { stepNumber: 1, description: 'Enable spending notifications', estimatedMinutes: 5, isOptional: false },
            { stepNumber: 2, description: 'Log daily stress levels', estimatedMinutes: 2, isOptional: false },
            { stepNumber: 3, description: 'Review weekly spending report', estimatedMinutes: 15, isOptional: true }
          ],
          evidence: [
            { type: 'data_correlation', description: `Correlation coefficient: ${correlation.coefficient.toFixed(2)}`, strength: correlation.confidence }
          ],
          risks: [],
          modelType: this.config.recommendationEngine.defaultModelType,
          modelVersion: '1.0.0',
          confidence: correlation.confidence,
          createdAt: new Date()
        });
      }
    }

    if (correlation.domains.includes(DataDomain.NEWS) && correlation.domains.includes(DataDomain.HEALTH)) {
      recommendations.push({
        id: `rec-${Date.now()}-2`,
        userId: insight.userId,
        title: 'Optimize News Consumption for Better Mood',
        description: 'Your mood appears to be affected by news consumption patterns. Consider curating your news sources and limiting exposure to negative content.',
        actionType: RecommendationActionType.MODIFY,
        category: InsightCategory.NEWS_MOOD,
        domains: [DataDomain.NEWS, DataDomain.HEALTH],
        correlationIds: [correlation.id],
        priority: EventPriority.MEDIUM,
        urgency: RecommendationUrgency.THIS_WEEK,
        impact: RecommendationImpact.SIGNIFICANT,
        impactScore: 70,
        effortLevel: 'low',
        timeframe: '1 week',
        actionSteps: [
          { stepNumber: 1, description: 'Set daily news time limits', estimatedMinutes: 5, isOptional: false },
          { stepNumber: 2, description: 'Curate positive news sources', estimatedMinutes: 15, isOptional: false },
          { stepNumber: 3, description: 'Track mood after news consumption', estimatedMinutes: 2, isOptional: true }
        ],
        evidence: [
          { type: 'data_correlation', description: `News-mood correlation: ${correlation.coefficient.toFixed(2)}`, strength: correlation.confidence }
        ],
        risks: [
          { description: 'May miss important news', severity: 'low', probability: 0.3, mitigation: 'Set up alerts for critical news' }
        ],
        modelType: this.config.recommendationEngine.defaultModelType,
        modelVersion: '1.0.0',
        confidence: correlation.confidence,
        createdAt: new Date()
      });
    }

    return recommendations;
  }

  /**
   * Get priority order for sorting
   */
  private priorityOrder(priority: EventPriority): number {
    switch (priority) {
      case EventPriority.CRITICAL: return 0;
      case EventPriority.HIGH: return 1;
      case EventPriority.MEDIUM: return 2;
      case EventPriority.LOW: return 3;
      default: return 4;
    }
  }
}

/**
 * Factory function to create insight generator
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns InsightGenerator instance
 */
export function createInsightGenerator(
  config?: Partial<CrossDomainModelConfig>,
  logger?: ServiceLogger
): InsightGenerator {
  return new InsightGenerator(config, logger);
}
