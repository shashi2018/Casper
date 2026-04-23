/**
 * Casper Cross-Domain Recommendation Engine - Recommendation Engine
 * 
 * Unified recommendation system that combines correlation analysis,
 * insight generation, and collaborative filtering to produce
 * personalized cross-domain recommendations.
 * 
 * @module @casper/ml/models/cross-domain/recommendation-engine
 */

import {
  CrossDomainRecommendation,
  HolisticInsight,
  CrossDomainCorrelation,
  RecommendationRequest,
  RecommendationResponse,
  DomainHealthSummary,
  DomainMetric,
  DomainAlert,
  CrossDomainModelConfig,
  DEFAULT_CROSS_DOMAIN_CONFIG,
  RecommendationModelType
} from './types';

import { DataDomain, UnifiedDataPoint, InsightCategory, EventPriority } from '../../../pipeline/types';

import { CorrelationAnalyzer, createCorrelationAnalyzer } from './correlation-analyzer';
import { InsightGenerator, createInsightGenerator } from './insight-generator';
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
 * Cross-Domain Recommendation Engine
 * 
 * Main engine that orchestrates correlation analysis, insight generation,
 * and recommendation creation for holistic life recommendations.
 */
export class RecommendationEngine {
  private readonly config: CrossDomainModelConfig;
  private readonly logger: ServiceLogger;
  private readonly correlationAnalyzer: CorrelationAnalyzer;
  private readonly insightGenerator: InsightGenerator;
  private readonly recommendations: Map<string, CrossDomainRecommendation> = new Map();

  /**
   * Create a new recommendation engine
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

    this.correlationAnalyzer = createCorrelationAnalyzer(this.config, this.logger);
    this.insightGenerator = createInsightGenerator(this.config, this.logger);
  }

  /**
   * Generate recommendations for a user
   * 
   * @param request - Recommendation request
   * @param dataPoints - User's unified data points
   * @returns Recommendation response
   */
  generateRecommendations(
    request: RecommendationRequest,
    dataPoints: UnifiedDataPoint[]
  ): RecommendationResponse {
    this.logger.info('Generating recommendations', {
      userId: request.userId,
      domains: request.domains
    });

    // Step 1: Analyze correlations
    const correlations = this.correlationAnalyzer.analyze(request.userId, dataPoints);

    // Step 2: Generate insights
    const insights = this.insightGenerator.generateInsights(request.userId, correlations, dataPoints);

    // Step 3: Generate recommendations for each insight
    const allRecommendations: CrossDomainRecommendation[] = [];
    for (const insight of insights) {
      const recs = this.insightGenerator.generateRecommendations(insight);
      insight.recommendations = recs;
      allRecommendations.push(...recs);

      // Store recommendations
      for (const rec of recs) {
        this.recommendations.set(rec.id, rec);
      }
    }

    // Step 4: Generate domain health summaries
    const domainHealth = this.generateDomainHealthSummaries(request.userId, dataPoints, request.domains);

    // Step 5: Calculate life balance score
    const lifeBalanceScore = this.calculateLifeBalanceScore(domainHealth);

    // Step 6: Filter and sort recommendations
    let filteredRecs = this.filterRecommendations(allRecommendations, request);
    filteredRecs = this.sortRecommendations(filteredRecs, request.sortBy);
    filteredRecs = filteredRecs.slice(0, request.maxRecommendations);

    const response: RecommendationResponse = {
      userId: request.userId,
      recommendations: filteredRecs,
      insights,
      domainHealth,
      lifeBalanceScore,
      generatedAt: new Date(),
      modelVersion: '1.0.0'
    };

    this.logger.info('Recommendation generation completed', {
      userId: request.userId,
      recommendationCount: filteredRecs.length,
      insightCount: insights.length
    });

    return response;
  }

  /**
   * Get stored recommendations
   * 
   * @param userId - User identifier
   * @returns Array of recommendations
   */
  getRecommendations(userId: string): CrossDomainRecommendation[] {
    return Array.from(this.recommendations.values()).filter(r => r.userId === userId);
  }

  /**
   * Get correlation analyzer
   */
  getCorrelationAnalyzer(): CorrelationAnalyzer {
    return this.correlationAnalyzer;
  }

  /**
   * Get insight generator
   */
  getInsightGenerator(): InsightGenerator {
    return this.insightGenerator;
  }

  /**
   * Generate domain health summaries
   */
  private generateDomainHealthSummaries(
    userId: string,
    dataPoints: UnifiedDataPoint[],
    domains: DataDomain[]
  ): DomainHealthSummary[] {
    const summaries: DomainHealthSummary[] = [];

    for (const domain of domains) {
      const domainData = dataPoints.filter(dp => dp.domain === domain);
      const metrics = this.extractDomainMetrics(domain, domainData);
      const alerts = this.generateDomainAlerts(domain, metrics);
      const healthScore = this.calculateDomainHealthScore(metrics);
      const trend = this.calculateDomainTrend(metrics);

      summaries.push({
        domain,
        healthScore,
        trend,
        keyMetrics: metrics,
        alerts,
        updatedAt: new Date()
      });
    }

    return summaries;
  }

  /**
   * Extract domain metrics from data points
   */
  private extractDomainMetrics(domain: DataDomain, dataPoints: UnifiedDataPoint[]): DomainMetric[] {
    const metrics: DomainMetric[] = [];

    // Aggregate numeric fields
    const fieldValues: Record<string, number[]> = {};
    for (const dp of dataPoints) {
      const data = dp.data as Record<string, unknown>;
      for (const [key, value] of Object.entries(data)) {
        if (typeof value === 'number') {
          if (!fieldValues[key]) fieldValues[key] = [];
          fieldValues[key].push(value);
        }
      }
    }

    for (const [field, values] of Object.entries(fieldValues)) {
      if (values.length > 0) {
        const avg = values.reduce((a, b) => a + b, 0) / values.length;
        const latest = values[values.length - 1];
        const previous = values.length > 1 ? values[values.length - 2] : latest;
        const trend = latest > previous ? 'improving' : latest < previous ? 'declining' : 'stable';

        metrics.push({
          name: field,
          value: latest,
          trend
        });
      }
    }

    return metrics.slice(0, 10);
  }

  /**
   * Generate domain alerts
   */
  private generateDomainAlerts(domain: DataDomain, metrics: DomainMetric[]): DomainAlert[] {
    const alerts: DomainAlert[] = [];

    for (const metric of metrics) {
      if (metric.normalRange) {
        if (metric.value > metric.normalRange.max) {
          alerts.push({
            type: 'warning',
            message: `${metric.name} is above normal range (${metric.value} > ${metric.normalRange.max})`,
            metricName: metric.name,
            triggeredAt: new Date()
          });
        } else if (metric.value < metric.normalRange.min) {
          alerts.push({
            type: 'warning',
            message: `${metric.name} is below normal range (${metric.value} < ${metric.normalRange.min})`,
            metricName: metric.name,
            triggeredAt: new Date()
          });
        }
      }
    }

    return alerts;
  }

  /**
   * Calculate domain health score
   */
  private calculateDomainHealthScore(metrics: DomainMetric[]): number {
    if (metrics.length === 0) return 50;

    const improvingCount = metrics.filter(m => m.trend === 'improving').length;
    const decliningCount = metrics.filter(m => m.trend === 'declining').length;

    const baseScore = 50;
    const trendBonus = (improvingCount - decliningCount) * 10;

    return Math.max(0, Math.min(100, baseScore + trendBonus));
  }

  /**
   * Calculate domain trend
   */
  private calculateDomainTrend(metrics: DomainMetric[]): 'improving' | 'declining' | 'stable' {
    if (metrics.length === 0) return 'stable';

    const improvingCount = metrics.filter(m => m.trend === 'improving').length;
    const decliningCount = metrics.filter(m => m.trend === 'declining').length;

    if (improvingCount > decliningCount + 2) return 'improving';
    if (decliningCount > improvingCount + 2) return 'declining';
    return 'stable';
  }

  /**
   * Calculate life balance score
   */
  private calculateLifeBalanceScore(domainHealth: DomainHealthSummary[]): number {
    if (domainHealth.length === 0) return 50;

    let weightedSum = 0;
    let totalWeight = 0;

    for (const dh of domainHealth) {
      const weight = this.config.domainWeights[dh.domain] || 0.1;
      weightedSum += dh.healthScore * weight;
      totalWeight += weight;
    }

    return totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 50;
  }

  /**
   * Filter recommendations based on request criteria
   */
  private filterRecommendations(
    recommendations: CrossDomainRecommendation[],
    request: RecommendationRequest
  ): CrossDomainRecommendation[] {
    let filtered = recommendations;

    // Filter by confidence
    filtered = filtered.filter(r => r.confidence >= request.minConfidence);

    // Filter by categories
    if (request.categories && request.categories.length > 0) {
      filtered = filtered.filter(r => request.categories!.includes(r.category));
    }

    // Filter by urgency
    if (request.urgencyFilter && request.urgencyFilter.length > 0) {
      filtered = filtered.filter(r => request.urgencyFilter!.includes(r.urgency));
    }

    // Filter expired
    if (!request.includeExpired) {
      const now = new Date();
      filtered = filtered.filter(r => !r.expiresAt || r.expiresAt > now);
    }

    return filtered;
  }

  /**
   * Sort recommendations based on criteria
   */
  private sortRecommendations(
    recommendations: CrossDomainRecommendation[],
    sortBy: 'priority' | 'impact' | 'confidence' | 'urgency'
  ): CrossDomainRecommendation[] {
    return [...recommendations].sort((a, b) => {
      switch (sortBy) {
        case 'priority':
          return this.priorityValue(b.priority) - this.priorityValue(a.priority);
        case 'impact':
          return b.impactScore - a.impactScore;
        case 'confidence':
          return b.confidence - a.confidence;
        case 'urgency':
          return this.urgencyValue(b.urgency) - this.urgencyValue(a.urgency);
        default:
          return 0;
      }
    });
  }

  /**
   * Get numeric priority value
   */
  private priorityValue(priority: EventPriority): number {
    switch (priority) {
      case EventPriority.CRITICAL: return 4;
      case EventPriority.HIGH: return 3;
      case EventPriority.MEDIUM: return 2;
      case EventPriority.LOW: return 1;
      default: return 0;
    }
  }

  /**
   * Get numeric urgency value
   */
  private urgencyValue(urgency: string): number {
    switch (urgency) {
      case 'immediate': return 5;
      case 'soon': return 4;
      case 'this_week': return 3;
      case 'this_month': return 2;
      case 'long_term': return 1;
      default: return 0;
    }
  }
}

/**
 * Factory function to create recommendation engine
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns RecommendationEngine instance
 */
export function createRecommendationEngine(
  config?: Partial<CrossDomainModelConfig>,
  logger?: ServiceLogger
): RecommendationEngine {
  return new RecommendationEngine(config, logger);
}
