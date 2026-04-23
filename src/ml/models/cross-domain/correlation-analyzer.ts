/**
 * Casper Cross-Domain Recommendation Engine - Correlation Analyzer
 * 
 * Analyzes cross-domain correlations to identify relationships between
 * health, financial, travel, and news metrics.
 * 
 * @module @casper/ml/models/cross-domain/correlation-analyzer
 */

import {
  CrossDomainCorrelation,
  CorrelationFactor,
  CrossDomainModelConfig,
  DEFAULT_CROSS_DOMAIN_CONFIG
} from './types';

import { DataDomain, UnifiedDataPoint } from '../../../pipeline/types';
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
 * Statistical correlation result
 */
interface StatisticalCorrelation {
  coefficient: number;
  pValue: number;
  sampleSize: number;
}

/**
 * Cross-Domain Correlation Analyzer
 * 
 * Detects and analyzes correlations between different life domains
 * to identify meaningful patterns and relationships.
 */
export class CorrelationAnalyzer {
  private readonly config: CrossDomainModelConfig;
  private readonly logger: ServiceLogger;
  private readonly correlations: Map<string, CrossDomainCorrelation> = new Map();

  /**
   * Create a new correlation analyzer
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
   * Analyze data points for cross-domain correlations
   * 
   * @param userId - User identifier
   * @param dataPoints - Unified data points to analyze
   * @returns Detected correlations
   */
  analyze(userId: string, dataPoints: UnifiedDataPoint[]): CrossDomainCorrelation[] {
    if (!this.config.correlationAnalyzer.enabled) {
      this.logger.debug('Correlation analysis is disabled');
      return [];
    }

    this.logger.info('Analyzing cross-domain correlations', {
      userId,
      dataPointCount: dataPoints.length
    });

    const detectedCorrelations: CrossDomainCorrelation[] = [];

    // Group data by domain
    const dataByDomain = this.groupByDomain(dataPoints);

    // Analyze each configured domain pair
    for (const pair of this.config.correlationAnalyzer.domainPairs) {
      const domainAData = dataByDomain.get(pair.domainA) || [];
      const domainBData = dataByDomain.get(pair.domainB) || [];

      if (domainAData.length === 0 || domainBData.length === 0) continue;

      // Extract numeric fields from each domain
      const fieldsA = this.extractNumericFields(domainAData);
      const fieldsB = this.extractNumericFields(domainBData);

      // Calculate correlations between field pairs
      for (const [fieldA, valuesA] of Object.entries(fieldsA)) {
        for (const [fieldB, valuesB] of Object.entries(fieldsB)) {
          const correlation = this.calculateCorrelation(
            userId,
            pair.domainA,
            pair.domainB,
            fieldA,
            fieldB,
            valuesA,
            valuesB,
            dataPoints
          );

          if (correlation && this.isSignificant(correlation)) {
            detectedCorrelations.push(correlation);
            this.correlations.set(correlation.id, correlation);
          }
        }
      }
    }

    this.logger.info('Correlation analysis completed', {
      userId,
      correlationCount: detectedCorrelations.length
    });

    return detectedCorrelations;
  }

  /**
   * Get stored correlations for a user
   * 
   * @param userId - User identifier
   * @returns Array of correlations
   */
  getCorrelations(userId: string): CrossDomainCorrelation[] {
    return Array.from(this.correlations.values());
  }

  /**
   * Clear stored correlations
   */
  clearCorrelations(): void {
    this.correlations.clear();
  }

  /**
   * Group data points by domain
   */
  private groupByDomain(dataPoints: UnifiedDataPoint[]): Map<DataDomain, UnifiedDataPoint[]> {
    const grouped = new Map<DataDomain, UnifiedDataPoint[]>();

    for (const point of dataPoints) {
      const existing = grouped.get(point.domain) || [];
      existing.push(point);
      grouped.set(point.domain, existing);
    }

    return grouped;
  }

  /**
   * Extract numeric fields from data points
   */
  private extractNumericFields(dataPoints: UnifiedDataPoint[]): Record<string, number[]> {
    const fields: Record<string, number[]> = {};

    for (const point of dataPoints) {
      const data = point.data as Record<string, unknown>;
      for (const [key, value] of Object.entries(data)) {
        if (typeof value === 'number' && !isNaN(value)) {
          if (!fields[key]) {
            fields[key] = [];
          }
          fields[key].push(value);
        }
      }
    }

    return fields;
  }

  /**
   * Calculate correlation between two field value arrays
   */
  private calculateCorrelation(
    userId: string,
    domainA: DataDomain,
    domainB: DataDomain,
    fieldA: string,
    fieldB: string,
    valuesA: number[],
    valuesB: number[],
    allDataPoints: UnifiedDataPoint[]
  ): CrossDomainCorrelation | null {
    // Ensure arrays are same length
    const minLength = Math.min(valuesA.length, valuesB.length);
    if (minLength < this.config.correlationAnalyzer.minSampleSize) {
      return null;
    }

    const trimmedA = valuesA.slice(0, minLength);
    const trimmedB = valuesB.slice(0, minLength);

    // Calculate Pearson correlation
    const statCorr = this.pearsonCorrelation(trimmedA, trimmedB);

    if (Math.abs(statCorr.coefficient) < this.config.correlationAnalyzer.minCoefficient) {
      return null;
    }

    // Create factors
    const factors: CorrelationFactor[] = [
      {
        name: `${domainA}.${fieldA}`,
        domain: domainA,
        field: fieldA,
        weight: 0.5,
        currentValue: trimmedA[trimmedA.length - 1],
        description: `${fieldA} from ${domainA} domain`
      },
      {
        name: `${domainB}.${fieldB}`,
        domain: domainB,
        field: fieldB,
        weight: 0.5,
        currentValue: trimmedB[trimmedB.length - 1],
        description: `${fieldB} from ${domainB} domain`
      }
    ];

    const now = new Date();
    const timeWindowMs = this.config.correlationAnalyzer.timeWindowMs;

    return {
      id: `corr-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId,
      domains: [domainA, domainB],
      coefficient: statCorr.coefficient,
      strength: this.classifyStrength(Math.abs(statCorr.coefficient)),
      type: statCorr.coefficient > 0 ? 'positive' : 'negative',
      factors,
      pValue: statCorr.pValue,
      sampleSize: statCorr.sampleSize,
      timeWindow: {
        start: new Date(now.getTime() - timeWindowMs),
        end: now
      },
      confidence: this.calculateConfidence(statCorr),
      detectedAt: now
    };
  }

  /**
   * Calculate Pearson correlation coefficient
   */
  private pearsonCorrelation(x: number[], y: number[]): StatisticalCorrelation {
    const n = x.length;
    if (n < 2) {
      return { coefficient: 0, pValue: 1, sampleSize: n };
    }

    const meanX = x.reduce((a, b) => a + b, 0) / n;
    const meanY = y.reduce((a, b) => a + b, 0) / n;

    let covariance = 0;
    let stdX = 0;
    let stdY = 0;

    for (let i = 0; i < n; i++) {
      const diffX = x[i] - meanX;
      const diffY = y[i] - meanY;
      covariance += diffX * diffY;
      stdX += diffX * diffX;
      stdY += diffY * diffY;
    }

    stdX = Math.sqrt(stdX);
    stdY = Math.sqrt(stdY);

    const denominator = stdX * stdY;
    const coefficient = denominator === 0 ? 0 : covariance / denominator;

    // Approximate p-value
    const tStat = coefficient * Math.sqrt((n - 2) / (1 - coefficient * coefficient + 0.0001));
    const pValue = this.approximatePValue(Math.abs(tStat), n - 2);

    return {
      coefficient: Math.max(-1, Math.min(1, coefficient)),
      pValue,
      sampleSize: n
    };
  }

  /**
   * Approximate p-value from t-statistic
   */
  private approximatePValue(tStat: number, df: number): number {
    if (df <= 0) return 1;
    const z = tStat / Math.sqrt(df);
    return 2 * (1 - this.normalCDF(Math.abs(z)));
  }

  /**
   * Standard normal CDF approximation
   */
  private normalCDF(x: number): number {
    const a1 = 0.254829592;
    const a2 = -0.284496736;
    const a3 = 1.421413741;
    const a4 = -1.453152027;
    const a5 = 1.061405429;
    const p = 0.3275911;

    const sign = x < 0 ? -1 : 1;
    x = Math.abs(x) / Math.sqrt(2);

    const t = 1.0 / (1.0 + p * x);
    const y = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);

    return 0.5 * (1.0 + sign * y);
  }

  /**
   * Classify correlation strength
   */
  private classifyStrength(coefficient: number): 'very_strong' | 'strong' | 'moderate' | 'weak' | 'very_weak' {
    if (coefficient >= 0.8) return 'very_strong';
    if (coefficient >= 0.6) return 'strong';
    if (coefficient >= 0.4) return 'moderate';
    if (coefficient >= 0.2) return 'weak';
    return 'very_weak';
  }

  /**
   * Calculate confidence in correlation
   */
  private calculateConfidence(statCorr: StatisticalCorrelation): number {
    let confidence = Math.abs(statCorr.coefficient);

    // Adjust for sample size
    const sampleBonus = Math.min(0.2, statCorr.sampleSize / 100);
    confidence += sampleBonus;

    // Adjust for significance
    if (statCorr.pValue < 0.01) {
      confidence += 0.1;
    } else if (statCorr.pValue < 0.05) {
      confidence += 0.05;
    }

    return Math.min(1, confidence);
  }

  /**
   * Check if correlation is statistically significant
   */
  private isSignificant(correlation: CrossDomainCorrelation): boolean {
    return (
      Math.abs(correlation.coefficient) >= this.config.correlationAnalyzer.minCoefficient &&
      correlation.sampleSize >= this.config.correlationAnalyzer.minSampleSize &&
      correlation.confidence >= 0.5
    );
  }
}

/**
 * Factory function to create correlation analyzer
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns CorrelationAnalyzer instance
 */
export function createCorrelationAnalyzer(
  config?: Partial<CrossDomainModelConfig>,
  logger?: ServiceLogger
): CorrelationAnalyzer {
  return new CorrelationAnalyzer(config, logger);
}
