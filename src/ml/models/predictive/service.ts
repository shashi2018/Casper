/**
 * Casper Predictive Analytics Engine - Service Layer
 * 
 * Unified service that orchestrates life outcome prediction, trend analysis,
 * and risk assessment for comprehensive predictive analytics.
 * 
 * @module @casper/ml/models/predictive/service
 */

import {
  LifeOutcomePrediction,
  TrendAnalysisResult,
  RiskAssessmentResult,
  PredictiveAnalyticsRequest,
  PredictiveAnalyticsResponse,
  PredictiveModelConfig,
  DEFAULT_PREDICTIVE_CONFIG,
  PredictionHorizon,
  RiskCategory
} from './types';

import {
  buildPredictiveModelConfig,
  validatePredictiveModelConfig
} from './config';

import { DataDomain } from '../../../pipeline/types';

import { LifeOutcomePredictor, createLifeOutcomePredictor } from './life-outcome-predictor';
import { TrendAnalyzer, createTrendAnalyzer } from './trend-analyzer';
import { RiskAssessor, createRiskAssessor } from './risk-assessor';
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
 * Predictive Analytics Service
 * 
 * Main service that orchestrates all predictive analytics components
 * for life outcome forecasting, trend analysis, and risk assessment.
 */
export class PredictiveService {
  private readonly config: PredictiveModelConfig;
  private readonly logger: ServiceLogger;
  private readonly lifeOutcomePredictor: LifeOutcomePredictor;
  private readonly trendAnalyzer: TrendAnalyzer;
  private readonly riskAssessor: RiskAssessor;

  /**
   * Create a new predictive analytics service
   * 
   * @param config - Optional configuration
   * @param logger - Optional logger
   */
  constructor(
    config?: Partial<PredictiveModelConfig>,
    logger?: ServiceLogger
  ) {
    this.config = buildPredictiveModelConfig(config);
    this.logger = logger || defaultLogger;

    // Validate configuration
    const errors = validatePredictiveModelConfig(this.config);
    if (errors.length > 0) {
      this.logger.warn('Configuration validation warnings', { errors });
    }

    // Initialize component services
    this.lifeOutcomePredictor = createLifeOutcomePredictor(this.config, this.logger);
    this.trendAnalyzer = createTrendAnalyzer(this.config, this.logger);
    this.riskAssessor = createRiskAssessor(this.config, this.logger);
  }

  /**
   * Run full predictive analytics for a user
   * 
   * @param request - Predictive analytics request
   * @returns Predictive analytics response
   */
  runPredictiveAnalytics(request: PredictiveAnalyticsRequest): PredictiveAnalyticsResponse {
    this.logger.info('Running predictive analytics', {
      userId: request.userId,
      domains: request.domains
    });

    const predictions: LifeOutcomePrediction[] = [];
    const trends: TrendAnalysisResult[] = [];
    const risks: RiskAssessmentResult[] = [];

    // Run predictions for each domain
    for (const domain of request.domains) {
      // Filter data for this domain
      const domainData = request.historicalData.filter(d => d.domain === domain);

      // Get unique metrics
      const metrics = request.metrics || [...new Set(domainData.map(d => d.metricName))];

      for (const metric of metrics) {
        // Life outcome prediction
        if (this.config.lifeOutcomePrediction.enabled) {
          const prediction = this.lifeOutcomePredictor.predictOutcome(
            request.userId,
            domain,
            metric,
            request.horizon,
            request.historicalData
          );
          predictions.push(prediction);
        }

        // Trend analysis
        if (this.config.trendAnalysis.enabled) {
          const trend = this.trendAnalyzer.analyzeTrend(
            request.userId,
            domain,
            metric,
            request.historicalData
          );
          trends.push(trend);
        }
      }

      // Risk assessment per domain
      if (this.config.riskAssessment.enabled) {
        const riskCategory = this.mapDomainToRiskCategory(domain);
        const risk = this.riskAssessor.assessRisk(
          request.userId,
          riskCategory,
          domainData
        );
        risks.push(risk);
      }
    }

    // Calculate life trajectory score
    const lifeTrajectoryScore = this.calculateLifeTrajectoryScore(predictions, trends, risks);

    // Generate key insights
    const keyInsights = this.generateKeyInsights(predictions, trends, risks);

    const response: PredictiveAnalyticsResponse = {
      userId: request.userId,
      predictions,
      trends,
      risks,
      lifeTrajectoryScore,
      keyInsights,
      generatedAt: new Date(),
      modelVersion: '1.0.0'
    };

    this.logger.info('Predictive analytics completed', {
      userId: request.userId,
      predictionCount: predictions.length,
      trendCount: trends.length,
      riskCount: risks.length
    });

    return response;
  }

  /**
   * Get life outcome predictions
   * 
   * @param userId - User identifier
   * @returns Array of predictions
   */
  getPredictions(userId: string): LifeOutcomePrediction[] {
    return this.lifeOutcomePredictor.getPredictions(userId);
  }

  /**
   * Get trend analyses
   * 
   * @param userId - User identifier
   * @returns Array of trend analyses
   */
  getTrendAnalyses(userId: string): TrendAnalysisResult[] {
    return this.trendAnalyzer.getAnalyses(userId);
  }

  /**
   * Get risk assessments
   * 
   * @param userId - User identifier
   * @returns Array of risk assessments
   */
  getRiskAssessments(userId: string): RiskAssessmentResult[] {
    return this.riskAssessor.getAssessments(userId);
  }

  /**
   * Get component services
   */
  getComponents() {
    return {
      lifeOutcomePredictor: this.lifeOutcomePredictor,
      trendAnalyzer: this.trendAnalyzer,
      riskAssessor: this.riskAssessor
    };
  }

  /**
   * Map domain to risk category
   */
  private mapDomainToRiskCategory(domain: DataDomain): RiskCategory {
    switch (domain) {
      case DataDomain.HEALTH:
        return RiskCategory.HEALTH;
      case DataDomain.FINANCIAL:
        return RiskCategory.FINANCIAL;
      case DataDomain.TRAVEL:
        return RiskCategory.TRAVEL;
      default:
        return RiskCategory.LIFESTYLE;
    }
  }

  /**
   * Calculate life trajectory score
   */
  private calculateLifeTrajectoryScore(
    predictions: LifeOutcomePrediction[],
    trends: TrendAnalysisResult[],
    risks: RiskAssessmentResult[]
  ): number {
    let score = 50; // Base score

    // Adjust based on trend directions
    const positiveTrends = trends.filter(t =>
      t.direction === 'up' || t.direction === 'strong_up'
    ).length;
    const negativeTrends = trends.filter(t =>
      t.direction === 'down' || t.direction === 'strong_down'
    ).length;

    score += (positiveTrends - negativeTrends) * 5;

    // Adjust based on risk levels
    const avgRiskScore = risks.length > 0
      ? risks.reduce((sum, r) => sum + r.riskScore, 0) / risks.length
      : 50;

    score -= (avgRiskScore - 50) * 0.3;

    return Math.max(0, Math.min(100, Math.round(score)));
  }

  /**
   * Generate key insights
   */
  private generateKeyInsights(
    predictions: LifeOutcomePrediction[],
    trends: TrendAnalysisResult[],
    risks: RiskAssessmentResult[]
  ): string[] {
    const insights: string[] = [];

    // Trend insights
    for (const trend of trends.slice(0, 3)) {
      if (trend.direction === 'strong_up' || trend.direction === 'strong_down') {
        insights.push(
          `${trend.metricName} in ${trend.domain} shows a ${trend.direction.replace('_', ' ')} trend`
        );
      }
    }

    // Risk insights
    for (const risk of risks) {
      if (risk.riskLevel === 'high' || risk.riskLevel === 'critical') {
        insights.push(
          `${risk.category} risk is ${risk.riskLevel} (score: ${risk.riskScore})`
        );
      }
    }

    // Prediction insights
    for (const pred of predictions.slice(0, 2)) {
      if (pred.predictedValues.length > 0) {
        const first = pred.predictedValues[0].value;
        const last = pred.predictedValues[pred.predictedValues.length - 1].value;
        const change = ((last - first) / first * 100).toFixed(1);
        insights.push(
          `${pred.metricName} is predicted to change by ${change}% over the next ${pred.horizon}`
        );
      }
    }

    return insights.slice(0, 10);
  }
}

/**
 * Factory function to create PredictiveService
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns PredictiveService instance
 */
export function createPredictiveService(
  config?: Partial<PredictiveModelConfig>,
  logger?: ServiceLogger
): PredictiveService {
  return new PredictiveService(config, logger);
}
