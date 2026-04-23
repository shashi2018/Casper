/**
 * Casper Cross-Domain Recommendation Engine - Service Layer
 * 
 * Unified service that orchestrates correlation analysis, insight generation,
 * and recommendation creation for holistic cross-domain intelligence.
 * 
 * @module @casper/ml/models/cross-domain/service
 */

import {
  CrossDomainRecommendation,
  HolisticInsight,
  CrossDomainCorrelation,
  RecommendationRequest,
  RecommendationResponse,
  DomainHealthSummary,
  CrossDomainAnalysis,
  CrossDomainModelConfig,
  DEFAULT_CROSS_DOMAIN_CONFIG
} from './types';

import {
  buildCrossDomainModelConfig,
  validateCrossDomainModelConfig
} from './config';

import { DataDomain, UnifiedDataPoint } from '../../../pipeline/types';

import { RecommendationEngine, createRecommendationEngine } from './recommendation-engine';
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
 * Cross-Domain Recommendation Service
 * 
 * Main service that orchestrates all cross-domain recommendation components
 * for holistic life intelligence.
 */
export class CrossDomainService {
  private readonly config: CrossDomainModelConfig;
  private readonly logger: ServiceLogger;
  private readonly recommendationEngine: RecommendationEngine;
  private readonly correlationAnalyzer: CorrelationAnalyzer;
  private readonly insightGenerator: InsightGenerator;

  /**
   * Create a new cross-domain service
   * 
   * @param config - Optional configuration
   * @param logger - Optional logger
   */
  constructor(
    config?: Partial<CrossDomainModelConfig>,
    logger?: ServiceLogger
  ) {
    this.config = buildCrossDomainModelConfig(config);
    this.logger = logger || defaultLogger;

    // Validate configuration
    const errors = validateCrossDomainModelConfig(this.config);
    if (errors.length > 0) {
      this.logger.warn('Configuration validation warnings', { errors });
    }

    // Initialize components
    this.recommendationEngine = createRecommendationEngine(this.config, this.logger);
    this.correlationAnalyzer = this.recommendationEngine.getCorrelationAnalyzer();
    this.insightGenerator = this.recommendationEngine.getInsightGenerator();
  }

  /**
   * Get holistic recommendations for a user
   * 
   * @param userId - User identifier
   * @param dataPoints - User's unified data points
   * @param domains - Domains to analyze (defaults to all)
   * @param maxRecommendations - Maximum recommendations to return
   * @returns Recommendation response
   */
  getRecommendations(
    userId: string,
    dataPoints: UnifiedDataPoint[],
    domains: DataDomain[] = [
      DataDomain.HEALTH,
      DataDomain.FINANCIAL,
      DataDomain.TRAVEL,
      DataDomain.NEWS
    ],
    maxRecommendations: number = 10
  ): RecommendationResponse {
    this.logger.info('Getting cross-domain recommendations', {
      userId,
      domainCount: domains.length
    });

    const request: RecommendationRequest = {
      userId,
      domains,
      maxRecommendations,
      minConfidence: this.config.insightGeneration.minConfidence,
      includeExpired: false,
      sortBy: 'priority'
    };

    return this.recommendationEngine.generateRecommendations(request, dataPoints);
  }

  /**
   * Perform full cross-domain analysis
   * 
   * @param userId - User identifier
   * @param dataPoints - User's unified data points
   * @param domains - Domains to analyze
   * @returns Cross-domain analysis result
   */
  analyzeCrossDomain(
    userId: string,
    dataPoints: UnifiedDataPoint[],
    domains: DataDomain[] = [
      DataDomain.HEALTH,
      DataDomain.FINANCIAL,
      DataDomain.TRAVEL,
      DataDomain.NEWS
    ]
  ): CrossDomainAnalysis {
    this.logger.info('Performing cross-domain analysis', {
      userId,
      dataPointCount: dataPoints.length
    });

    // Analyze correlations
    const correlations = this.correlationAnalyzer.analyze(userId, dataPoints);

    // Generate insights
    const insights = this.insightGenerator.generateInsights(userId, correlations, dataPoints);

    // Generate recommendations for each insight
    for (const insight of insights) {
      insight.recommendations = this.insightGenerator.generateRecommendations(insight);
    }

    // Generate domain health summaries
    const domainHealth = this.generateDomainHealthSummaries(userId, dataPoints, domains);

    // Calculate life balance score
    const lifeBalanceScore = this.calculateLifeBalanceScore(domainHealth);

    // Generate key findings
    const keyFindings = this.generateKeyFindings(correlations, insights);

    const now = new Date();
    const timeWindowMs = this.config.correlationAnalyzer.timeWindowMs;

    return {
      id: `analysis-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId,
      period: {
        start: new Date(now.getTime() - timeWindowMs),
        end: now
      },
      correlations,
      insights,
      domainHealth,
      lifeBalanceScore,
      keyFindings,
      analyzedAt: now
    };
  }

  /**
   * Get domain health summaries
   * 
   * @param userId - User identifier
   * @param dataPoints - User's unified data points
   * @param domains - Domains to summarize
   * @returns Domain health summaries
   */
  getDomainHealth(
    userId: string,
    dataPoints: UnifiedDataPoint[],
    domains: DataDomain[]
  ): DomainHealthSummary[] {
    const request: RecommendationRequest = {
      userId,
      domains,
      maxRecommendations: 0,
      minConfidence: 0,
      includeExpired: false,
      sortBy: 'priority'
    };

    const response = this.recommendationEngine.generateRecommendations(request, dataPoints);
    return response.domainHealth;
  }

  /**
   * Get stored correlations
   * 
   * @param userId - User identifier
   * @returns Array of correlations
   */
  getCorrelations(userId: string): CrossDomainCorrelation[] {
    return this.correlationAnalyzer.getCorrelations(userId);
  }

  /**
   * Get stored insights
   * 
   * @param userId - User identifier
   * @returns Array of insights
   */
  getInsights(userId: string): HolisticInsight[] {
    return this.insightGenerator.getInsights(userId);
  }

  /**
   * Get stored recommendations
   * 
   * @param userId - User identifier
   * @returns Array of recommendations
   */
  getStoredRecommendations(userId: string): CrossDomainRecommendation[] {
    return this.recommendationEngine.getRecommendations(userId);
  }

  /**
   * Clear all stored data
   */
  clearAllData(): void {
    this.correlationAnalyzer.clearCorrelations();
    this.insightGenerator.clearInsights();
    this.logger.info('All cross-domain data cleared');
  }

  /**
   * Generate domain health summaries
   */
  private generateDomainHealthSummaries(
    userId: string,
    dataPoints: UnifiedDataPoint[],
    domains: DataDomain[]
  ): DomainHealthSummary[] {
    const request: RecommendationRequest = {
      userId,
      domains,
      maxRecommendations: 0,
      minConfidence: 0,
      includeExpired: false,
      sortBy: 'priority'
    };

    const response = this.recommendationEngine.generateRecommendations(request, dataPoints);
    return response.domainHealth;
  }

  /**
   * Calculate life balance score
   */
  private calculateLifeBalanceScore(domainHealth: DomainHealthSummary[]): number {
    if (domainHealth.length === 0) return 50;

    const weights = this.config.domainWeights;
    let weightedSum = 0;
    let totalWeight = 0;

    for (const dh of domainHealth) {
      const weight = weights[dh.domain] || 0.1;
      weightedSum += dh.healthScore * weight;
      totalWeight += weight;
    }

    return totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 50;
  }

  /**
   * Generate key findings from analysis
   */
  private generateKeyFindings(
    correlations: CrossDomainCorrelation[],
    insights: HolisticInsight[]
  ): string[] {
    const findings: string[] = [];

    // Add findings from strong correlations
    const strongCorrelations = correlations.filter(c =>
      c.strength === 'strong' || c.strength === 'very_strong'
    );

    for (const corr of strongCorrelations.slice(0, 3)) {
      const domains = corr.domains.join(' and ');
      findings.push(
        `Strong ${corr.type} correlation (${corr.coefficient.toFixed(2)}) detected between ${domains}`
      );
    }

    // Add findings from insights
    for (const insight of insights.slice(0, 2)) {
      findings.push(insight.title);
    }

    return findings;
  }
}

/**
 * Factory function to create CrossDomainService
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns CrossDomainService instance
 */
export function createCrossDomainService(
  config?: Partial<CrossDomainModelConfig>,
  logger?: ServiceLogger
): CrossDomainService {
  return new CrossDomainService(config, logger);
}
