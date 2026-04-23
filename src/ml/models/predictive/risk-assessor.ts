/**
 * Casper Predictive Analytics Engine - Risk Assessor
 * 
 * Assesses risks across life domains, calculates composite risk scores,
 * and provides mitigation recommendations.
 * 
 * @module @casper/ml/models/predictive/risk-assessor
 */

import {
  RiskAssessmentResult,
  RiskLevel,
  RiskCategory,
  RiskFactor,
  RiskMitigation,
  HistoricalRiskScore,
  PredictiveModelConfig,
  DEFAULT_PREDICTIVE_CONFIG,
  HistoricalDataPoint
} from './types';

import { DataDomain } from '../../../pipeline/types';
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
 * Risk Assessor
 * 
 * Evaluates risks across domains and provides actionable mitigation strategies.
 */
export class RiskAssessor {
  private readonly config: PredictiveModelConfig;
  private readonly logger: ServiceLogger;
  private readonly assessments: Map<string, RiskAssessmentResult> = new Map();

  /**
   * Create a new risk assessor
   * 
   * @param config - Model configuration
   * @param logger - Optional logger
   */
  constructor(
    config?: Partial<PredictiveModelConfig>,
    logger?: ServiceLogger
  ) {
    this.config = { ...DEFAULT_PREDICTIVE_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Assess risk for a user
   * 
   * @param userId - User identifier
   * @param category - Risk category
   * @param historicalData - Historical data points
   * @returns Risk assessment result
   */
  assessRisk(
    userId: string,
    category: RiskCategory,
    historicalData: HistoricalDataPoint[]
  ): RiskAssessmentResult {
    this.logger.info('Assessing risk', { userId, category });

    // Identify risk factors
    const riskFactors = this.identifyRiskFactors(userId, category, historicalData);

    // Calculate risk score
    const riskScore = this.calculateRiskScore(riskFactors);

    // Determine risk level
    const riskLevel = this.classifyRiskLevel(riskScore);

    // Calculate trend
    const riskTrend = this.calculateRiskTrend(riskFactors);

    // Generate mitigations
    const mitigations = this.generateMitigations(riskFactors, riskScore);

    // Calculate adverse event probability
    const adverseEventProbability = this.calculateAdverseEventProbability(riskScore);

    // Generate historical scores
    const historicalScores = this.generateHistoricalScores(riskScore);

    const now = new Date();
    const result: RiskAssessmentResult = {
      id: `risk-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId,
      category,
      riskLevel,
      riskScore,
      riskTrend,
      riskFactors,
      mitigations,
      historicalScores,
      adverseEventProbability,
      assessedAt: now,
      validUntil: new Date(now.getTime() + 24 * 60 * 60 * 1000)
    };

    this.assessments.set(result.id, result);
    return result;
  }

  /**
   * Get stored assessments
   * 
   * @param userId - User identifier
   * @returns Array of assessments
   */
  getAssessments(userId: string): RiskAssessmentResult[] {
    return Array.from(this.assessments.values()).filter(a => a.userId === userId);
  }

  /**
   * Identify risk factors from data
   */
  private identifyRiskFactors(
    userId: string,
    category: RiskCategory,
    historicalData: HistoricalDataPoint[]
  ): RiskFactor[] {
    const factors: RiskFactor[] = [];

    // Group data by domain
    const dataByDomain = new Map<DataDomain, HistoricalDataPoint[]>();
    for (const d of historicalData) {
      const existing = dataByDomain.get(d.domain) || [];
      existing.push(d);
      dataByDomain.set(d.domain, existing);
    }

    // Analyze each domain
    for (const [domain, data] of dataByDomain) {
      const values = data.map(d => d.value);
      if (values.length === 0) continue;

      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const latest = values[values.length - 1];
      const trend = values.length >= 2
        ? (latest - values[values.length - 2]) / (values[values.length - 2] || 1)
        : 0;

      // Determine if this is a risk factor
      const isRisk = this.isRiskFactor(domain, latest, mean, trend);

      if (isRisk) {
        factors.push({
          name: `${domain}_metric`,
          domain,
          currentValue: latest,
          normalRange: { min: mean * 0.8, max: mean * 1.2 },
          riskContribution: Math.abs(trend) * 10,
          trend: trend > 0.1 ? 'worsening' : trend < -0.1 ? 'improving' : 'stable',
          description: `${domain} metric showing ${trend > 0 ? 'increasing' : 'decreasing'} pattern`
        });
      }
    }

    return factors.slice(0, 20);
  }

  /**
   * Check if a metric represents a risk
   */
  private isRiskFactor(domain: DataDomain, value: number, mean: number, trend: number): boolean {
    const deviation = Math.abs(value - mean) / (mean || 1);
    return deviation > 0.2 || Math.abs(trend) > 0.1;
  }

  /**
   * Calculate composite risk score
   */
  private calculateRiskScore(riskFactors: RiskFactor[]): number {
    if (riskFactors.length === 0) return 10;

    let weightedSum = 0;
    let totalWeight = 0;

    for (const factor of riskFactors) {
      const weight = factor.riskContribution;
      weightedSum += weight * 10;
      totalWeight += weight;
    }

    const baseScore = totalWeight > 0 ? weightedSum / totalWeight : 10;

    // Add factor count penalty
    const countPenalty = Math.min(30, riskFactors.length * 5);

    return Math.min(100, Math.max(0, baseScore + countPenalty));
  }

  /**
   * Classify risk level
   */
  private classifyRiskLevel(score: number): RiskLevel {
    const thresholds = this.config.riskAssessment.riskThresholds;
    if (score < thresholds.minimal) return RiskLevel.MINIMAL;
    if (score < thresholds.low) return RiskLevel.LOW;
    if (score < thresholds.moderate) return RiskLevel.MODERATE;
    if (score < thresholds.high) return RiskLevel.HIGH;
    return RiskLevel.CRITICAL;
  }

  /**
   * Calculate risk trend
   */
  private calculateRiskTrend(riskFactors: RiskFactor[]): 'improving' | 'stable' | 'worsening' {
    const worseningCount = riskFactors.filter(f => f.trend === 'worsening').length;
    const improvingCount = riskFactors.filter(f => f.trend === 'improving').length;

    if (worseningCount > improvingCount + 2) return 'worsening';
    if (improvingCount > worseningCount + 2) return 'improving';
    return 'stable';
  }

  /**
   * Generate mitigation recommendations
   */
  private generateMitigations(riskFactors: RiskFactor[], riskScore: number): RiskMitigation[] {
    const mitigations: RiskMitigation[] = [];

    for (const factor of riskFactors.slice(0, 5)) {
      if (factor.trend === 'worsening') {
        mitigations.push({
          id: `mit-${factor.name}`,
          title: `Address ${factor.domain} risk`,
          description: factor.description,
          expectedRiskReduction: Math.round(factor.riskContribution * 5),
          effortLevel: factor.riskContribution > 0.5 ? 'high' : 'medium',
          timeframe: '2-4 weeks',
          actionSteps: [
            `Monitor ${factor.domain} metrics daily`,
            `Identify root causes of ${factor.domain} changes`,
            `Implement corrective measures`
          ],
          priority: riskScore > 70 ? 'urgent' : riskScore > 50 ? 'high' : 'medium'
        });
      }
    }

    return mitigations;
  }

  /**
   * Calculate adverse event probability
   */
  private calculateAdverseEventProbability(riskScore: number): number {
    // Sigmoid-like function mapping risk score to probability
    return 1 / (1 + Math.exp(-(riskScore - 50) / 15));
  }

  /**
   * Generate historical risk scores
   */
  private generateHistoricalScores(currentScore: number): HistoricalRiskScore[] {
    const scores: HistoricalRiskScore[] = [];
    const now = new Date();

    for (let i = 7; i >= 0; i--) {
      const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      // Simulate historical variation
      const variation = (Math.random() - 0.5) * 20;
      const score = Math.max(0, Math.min(100, currentScore + variation));

      scores.push({
        timestamp: date,
        score: Math.round(score),
        level: this.classifyRiskLevel(score)
      });
    }

    return scores;
  }
}

/**
 * Factory function to create risk assessor
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns RiskAssessor instance
 */
export function createRiskAssessor(
  config?: Partial<PredictiveModelConfig>,
  logger?: ServiceLogger
): RiskAssessor {
  return new RiskAssessor(config, logger);
}
