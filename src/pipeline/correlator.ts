/**
 * Casper Unified Data Pipeline - Cross-Domain Correlator
 * 
 * ML-powered correlation detection engine that identifies relationships
 * between different life domains (health, financial, travel, news).
 * 
 * @module @casper/pipeline/correlator
 */

import {
  DataDomain,
  UnifiedDataPoint,
  DomainCorrelation,
  CorrelationStrength,
  CorrelationType,
  CorrelationFactor,
  CrossDomainInsight,
  InsightCategory,
  InsightRecommendation,
  EventPriority,
  TimeWindow
} from './types';
import { getLogger } from '../bot/utils/logger';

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
 * Generate unique correlation ID
 */
function generateCorrelationId(): string {
  return `corr-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Generate unique insight ID
 */
function generateInsightId(): string {
  return `insight-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Correlation configuration for domain pairs
 */
export interface DomainPairConfig {
  /** First domain */
  domainA: DataDomain;
  /** Second domain */
  domainB: DataDomain;
  /** Enable correlation detection */
  enabled: boolean;
  /** Minimum correlation coefficient threshold */
  minCoefficient: number;
  /** Minimum sample size */
  minSampleSize: number;
  /** Time window for analysis (ms) */
  timeWindowMs: number;
  /** Fields to correlate from domain A */
  fieldsA: string[];
  /** Fields to correlate from domain B */
  fieldsB: string[];
}

/**
 * Correlator configuration
 */
export interface CorrelatorConfig {
  /** Domain pair configurations */
  domainPairs: DomainPairConfig[];
  /** Enable insight generation */
  insightGenerationEnabled: boolean;
  /** Minimum confidence for insights */
  minInsightConfidence: number;
  /** Maximum correlations to store per user */
  maxCorrelationsPerUser: number;
  /** Correlation analysis interval (ms) */
  analysisIntervalMs: number;
}

/**
 * Default correlator configuration
 */
const DEFAULT_CORRELATOR_CONFIG: CorrelatorConfig = {
  domainPairs: [
    {
      domainA: DataDomain.HEALTH,
      domainB: DataDomain.FINANCIAL,
      enabled: true,
      minCoefficient: 0.3,
      minSampleSize: 10,
      timeWindowMs: 7 * 24 * 60 * 60 * 1000, // 7 days
      fieldsA: ['stressLevel', 'sleepQuality', 'energyLevel'],
      fieldsB: ['expense', 'income', 'savingsRate']
    },
    {
      domainA: DataDomain.HEALTH,
      domainB: DataDomain.TRAVEL,
      enabled: true,
      minCoefficient: 0.3,
      minSampleSize: 5,
      timeWindowMs: 30 * 24 * 60 * 60 * 1000, // 30 days
      fieldsA: ['stressLevel', 'sleepQuality', 'jetLagSeverity'],
      fieldsB: ['travelStress', 'tripDuration', 'timeZoneChanges']
    },
    {
      domainA: DataDomain.NEWS,
      domainB: DataDomain.HEALTH,
      enabled: true,
      minCoefficient: 0.2,
      minSampleSize: 20,
      timeWindowMs: 24 * 60 * 60 * 1000, // 1 day
      fieldsA: ['sentimentScore', 'emotionalImpact'],
      fieldsB: ['stressLevel', 'moodScore']
    },
    {
      domainA: DataDomain.FINANCIAL,
      domainB: DataDomain.TRAVEL,
      enabled: true,
      minCoefficient: 0.3,
      minSampleSize: 5,
      timeWindowMs: 30 * 24 * 60 * 60 * 1000, // 30 days
      fieldsA: ['expense', 'budgetUtilization'],
      fieldsB: ['tripCost', 'travelFrequency']
    }
  ],
  insightGenerationEnabled: true,
  minInsightConfidence: 0.6,
  maxCorrelationsPerUser: 100,
  analysisIntervalMs: 15 * 60 * 1000 // 15 minutes
};

/**
 * Statistical correlation result
 */
interface StatisticalCorrelation {
  /** Pearson correlation coefficient */
  coefficient: number;
  /** P-value (significance) */
  pValue: number;
  /** Sample size */
  sampleSize: number;
}

/**
 * Cross-Domain Correlator
 * 
 * Detects correlations between different life domains and generates
 * actionable insights based on the findings.
 */
export class CrossDomainCorrelator {
  private readonly config: CorrelatorConfig;
  private readonly logger: ServiceLogger;
  private readonly correlations: Map<string, DomainCorrelation> = new Map();
  private readonly insights: Map<string, CrossDomainInsight> = new Map();
  private analysisInterval: NodeJS.Timeout | null = null;
  private isRunning: boolean = false;

  /**
   * Create a new cross-domain correlator
   * 
   * @param config - Correlator configuration (optional)
   * @param logger - Optional logger
   */
  constructor(config?: Partial<CorrelatorConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_CORRELATOR_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Initialize the correlator
   */
  async initialize(): Promise<void> {
    this.logger.info('Initializing cross-domain correlator', {
      domainPairCount: this.config.domainPairs.filter(p => p.enabled).length,
      insightGenerationEnabled: this.config.insightGenerationEnabled
    });

    this.isRunning = true;
    this.logger.info('Cross-domain correlator initialized');
  }

  /**
   * Analyze data points for cross-domain correlations
   * 
   * @param dataPoints - Unified data points to analyze
   * @param userId - User ID
   * @returns Detected correlations
   */
  async analyze(dataPoints: UnifiedDataPoint[], userId: string): Promise<DomainCorrelation[]> {
    if (!this.isRunning) {
      this.logger.warn('Correlator is not running');
      return [];
    }

    const startTime = Date.now();
    const detectedCorrelations: DomainCorrelation[] = [];

    // Group data points by domain
    const dataByDomain = this.groupByDomain(dataPoints);

    // Analyze each enabled domain pair
    for (const pairConfig of this.config.domainPairs) {
      if (!pairConfig.enabled) continue;

      const domainAData = dataByDomain.get(pairConfig.domainA) || [];
      const domainBData = dataByDomain.get(pairConfig.domainB) || [];

      if (domainAData.length === 0 || domainBData.length === 0) continue;

      // Calculate correlations for each field pair
      const fieldCorrelations = this.calculateFieldCorrelations(
        domainAData,
        domainBData,
        pairConfig
      );

      // Create correlation objects for significant findings
      for (const fieldCorr of fieldCorrelations) {
        if (Math.abs(fieldCorr.coefficient) >= pairConfig.minCoefficient &&
            fieldCorr.sampleSize >= pairConfig.minSampleSize) {
          
          const correlation = this.createCorrelation(
            pairConfig,
            fieldCorr,
            userId,
            dataPoints
          );

          detectedCorrelations.push(correlation);
          this.correlations.set(correlation.id, correlation);
        }
      }
    }

    // Generate insights if enabled
    if (this.config.insightGenerationEnabled && detectedCorrelations.length > 0) {
      const insights = await this.generateInsights(detectedCorrelations, userId, dataPoints);
      
      for (const insight of insights) {
        this.insights.set(insight.id, insight);
      }
    }

    const durationMs = Date.now() - startTime;
    this.logger.info('Correlation analysis completed', {
      userId,
      correlationCount: detectedCorrelations.length,
      durationMs
    });

    return detectedCorrelations;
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
   * Calculate correlations between fields from two domains
   */
  private calculateFieldCorrelations(
    domainAData: UnifiedDataPoint[],
    domainBData: UnifiedDataPoint[],
    pairConfig: DomainPairConfig
  ): StatisticalCorrelation[] {
    const correlations: StatisticalCorrelation[] = [];

    for (const fieldA of pairConfig.fieldsA) {
      for (const fieldB of pairConfig.fieldsB) {
        // Extract paired values
        const pairs = this.extractPairedValues(domainAData, domainBData, fieldA, fieldB);
        
        if (pairs.length >= pairConfig.minSampleSize) {
          const valuesA = pairs.map(p => p.a);
          const valuesB = pairs.map(p => p.b);
          
          const statCorr = this.pearsonCorrelation(valuesA, valuesB);
          
          correlations.push({
            ...statCorr,
            sampleSize: pairs.length
          });
        }
      }
    }

    return correlations;
  }

  /**
   * Extract paired values from two domain datasets
   */
  private extractPairedValues(
    domainAData: UnifiedDataPoint[],
    domainBData: UnifiedDataPoint[],
    fieldA: string,
    fieldB: string
  ): Array<{ a: number; b: number }> {
    const pairs: Array<{ a: number; b: number }> = [];

    // Match data points by timestamp proximity (within 1 hour)
    const timeThreshold = 60 * 60 * 1000; // 1 hour

    for (const pointA of domainAData) {
      const valueA = (pointA.data as Record<string, unknown>)[fieldA] as number;
      if (typeof valueA !== 'number') continue;

      // Find closest point in time from domain B
      let closestPointB: UnifiedDataPoint | null = null;
      let closestTimeDiff = Infinity;

      for (const pointB of domainBData) {
        const valueB = (pointB.data as Record<string, unknown>)[fieldB] as number;
        if (typeof valueB !== 'number') continue;

        const timeDiff = Math.abs(pointA.timestamp.getTime() - pointB.timestamp.getTime());
        if (timeDiff < closestTimeDiff && timeDiff < timeThreshold) {
          closestTimeDiff = timeDiff;
          closestPointB = pointB;
        }
      }

      if (closestPointB) {
        const valueB = (closestPointB.data as Record<string, unknown>)[fieldB] as number;
        pairs.push({ a: valueA, b: valueB });
      }
    }

    return pairs;
  }

  /**
   * Calculate Pearson correlation coefficient
   */
  private pearsonCorrelation(x: number[], y: number[]): StatisticalCorrelation {
    const n = x.length;
    if (n < 2) {
      return { coefficient: 0, pValue: 1, sampleSize: n };
    }

    // Calculate means
    const meanX = x.reduce((a, b) => a + b, 0) / n;
    const meanY = y.reduce((a, b) => a + b, 0) / n;

    // Calculate covariance and standard deviations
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

    // Calculate correlation coefficient
    const denominator = stdX * stdY;
    const coefficient = denominator === 0 ? 0 : covariance / denominator;

    // Approximate p-value using t-distribution (simplified)
    const tStat = coefficient * Math.sqrt((n - 2) / (1 - coefficient * coefficient + 0.0001));
    const pValue = this.approximatePValue(Math.abs(tStat), n - 2);

    return {
      coefficient: Math.max(-1, Math.min(1, coefficient)),
      pValue,
      sampleSize: n
    };
  }

  /**
   * Approximate p-value from t-statistic (simplified)
   */
  private approximatePValue(tStat: number, df: number): number {
    // Simplified approximation - in production, use proper statistical library
    if (df <= 0) return 1;
    const z = tStat / Math.sqrt(df);
    return 2 * (1 - this.normalCDF(Math.abs(z)));
  }

  /**
   * Standard normal cumulative distribution function (approximation)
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
   * Create a correlation object
   */
  private createCorrelation(
    pairConfig: DomainPairConfig,
    statCorr: StatisticalCorrelation,
    userId: string,
    dataPoints: UnifiedDataPoint[]
  ): DomainCorrelation {
    const now = new Date();
    const timeWindow: TimeWindow = {
      start: new Date(now.getTime() - pairConfig.timeWindowMs),
      end: now,
      durationMs: pairConfig.timeWindowMs
    };

    const strength = this.classifyStrength(Math.abs(statCorr.coefficient));
    const type = statCorr.coefficient > 0 ? CorrelationType.POSITIVE_LINEAR : CorrelationType.NEGATIVE_LINEAR;

    // Create factors
    const factors: CorrelationFactor[] = [
      {
        name: `${pairConfig.domainA} metrics`,
        domain: pairConfig.domainA,
        weight: 0.5,
        description: `Data from ${pairConfig.domainA} domain`
      },
      {
        name: `${pairConfig.domainB} metrics`,
        domain: pairConfig.domainB,
        weight: 0.5,
        description: `Data from ${pairConfig.domainB} domain`
      }
    ];

    // Generate description
    const description = this.generateCorrelationDescription(
      pairConfig.domainA,
      pairConfig.domainB,
      statCorr.coefficient,
      strength
    );

    // Generate insights
    const insights = this.generateCorrelationInsights(
      pairConfig.domainA,
      pairConfig.domainB,
      statCorr.coefficient,
      strength
    );

    return {
      id: generateCorrelationId(),
      domainA: pairConfig.domainA,
      domainB: pairConfig.domainB,
      coefficient: statCorr.coefficient,
      strength,
      type,
      pValue: statCorr.pValue,
      sampleSize: statCorr.sampleSize,
      timeWindow,
      factors,
      confidence: this.calculateConfidence(statCorr),
      detectedAt: new Date(),
      description,
      insights
    };
  }

  /**
   * Calculate confidence in correlation
   */
  private calculateConfidence(statCorr: StatisticalCorrelation): number {
    // Base confidence on coefficient strength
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
   * Classify correlation strength
   */
  private classifyStrength(coefficient: number): CorrelationStrength {
    if (coefficient >= 0.8) return CorrelationStrength.VERY_STRONG;
    if (coefficient >= 0.6) return CorrelationStrength.STRONG;
    if (coefficient >= 0.4) return CorrelationStrength.MODERATE;
    if (coefficient >= 0.2) return CorrelationStrength.WEAK;
    if (coefficient >= 0.1) return CorrelationStrength.VERY_WEAK;
    return CorrelationStrength.NONE;
  }

  /**
   * Generate correlation description
   */
  private generateCorrelationDescription(
    domainA: DataDomain,
    domainB: DataDomain,
    coefficient: number,
    strength: CorrelationStrength
  ): string {
    const direction = coefficient > 0 ? 'positively' : 'negatively';
    return `There is a ${strength} ${direction} correlation between ${domainA} and ${domainB} metrics (r=${coefficient.toFixed(2)})`;
  }

  /**
   * Generate correlation insights
   */
  private generateCorrelationInsights(
    domainA: DataDomain,
    domainB: DataDomain,
    coefficient: number,
    strength: CorrelationStrength
  ): string[] {
    const insights: string[] = [];

    if (domainA === DataDomain.HEALTH && domainB === DataDomain.FINANCIAL) {
      if (coefficient > 0.4) {
        insights.push('Higher stress levels may be associated with increased spending');
      } else if (coefficient < -0.4) {
        insights.push('Better sleep quality may be associated with better financial decisions');
      }
    } else if (domainA === DataDomain.HEALTH && domainB === DataDomain.TRAVEL) {
      if (coefficient > 0.4) {
        insights.push('Travel appears to impact your stress levels significantly');
      }
    } else if (domainA === DataDomain.NEWS && domainB === DataDomain.HEALTH) {
      if (coefficient > 0.3) {
        insights.push('Negative news consumption may be affecting your mood');
      }
    }

    if (insights.length === 0) {
      insights.push(`Interesting pattern detected between ${domainA} and ${domainB}`);
    }

    return insights;
  }

  /**
   * Generate insights from correlations
   */
  private async generateInsights(
    correlations: DomainCorrelation[],
    userId: string,
    dataPoints: UnifiedDataPoint[]
  ): Promise<CrossDomainInsight[]> {
    const insights: CrossDomainInsight[] = [];

    for (const correlation of correlations) {
      if (correlation.confidence < this.config.minInsightConfidence) continue;

      const category = this.determineInsightCategory(correlation.domainA, correlation.domainB);
      const priority = this.determineInsightPriority(correlation);

      const insight: CrossDomainInsight = {
        id: generateInsightId(),
        userId,
        title: `${correlation.domainA} - ${correlation.domainB} Pattern Detected`,
        description: correlation.description,
        domains: [correlation.domainA, correlation.domainB],
        correlations: [correlation.id],
        category,
        priority,
        confidence: correlation.confidence,
        recommendations: this.generateRecommendations(correlation),
        supportingData: dataPoints.slice(0, 10),
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
      };

      insights.push(insight);
    }

    return insights;
  }

  /**
   * Determine insight category
   */
  private determineInsightCategory(domainA: DataDomain, domainB: DataDomain): InsightCategory {
    const domains = [domainA, domainB].sort().join('-');
    
    if (domains.includes('financial') && domains.includes('health')) {
      return InsightCategory.HEALTH_FINANCE;
    }
    if (domains.includes('health') && domains.includes('travel')) {
      return InsightCategory.HEALTH_TRAVEL;
    }
    if (domains.includes('health') && domains.includes('news')) {
      return InsightCategory.NEWS_MOOD;
    }
    if (domains.includes('financial') && domains.includes('travel')) {
      return InsightCategory.FINANCE_TRAVEL;
    }
    
    return InsightCategory.GENERAL;
  }

  /**
   * Determine insight priority
   */
  private determineInsightPriority(correlation: DomainCorrelation): EventPriority {
    if (Math.abs(correlation.coefficient) >= 0.7) {
      return EventPriority.CRITICAL;
    }
    if (Math.abs(correlation.coefficient) >= 0.5) {
      return EventPriority.HIGH;
    }
    if (Math.abs(correlation.coefficient) >= 0.3) {
      return EventPriority.MEDIUM;
    }
    return EventPriority.LOW;
  }

  /**
   * Generate recommendations from correlation
   */
  private generateRecommendations(correlation: DomainCorrelation): InsightRecommendation[] {
    const recommendations: InsightRecommendation[] = [];

    if (correlation.domainA === DataDomain.HEALTH && correlation.domainB === DataDomain.FINANCIAL) {
      if (correlation.coefficient > 0.4) {
        recommendations.push({
          text: 'Consider tracking spending during high-stress periods to identify patterns',
          expectedImpact: 65,
          effortLevel: 'low',
          timeframe: '1-2 weeks',
          actions: ['Enable spending alerts', 'Log stress levels daily']
        });
      }
    }

    if (correlation.domainA === DataDomain.NEWS && correlation.domainB === DataDomain.HEALTH) {
      if (correlation.coefficient > 0.3) {
        recommendations.push({
          text: 'Try limiting negative news consumption to improve mood',
          expectedImpact: 70,
          effortLevel: 'low',
          timeframe: '1 week',
          actions: ['Set news time limits', 'Curate positive news sources']
        });
      }
    }

    if (recommendations.length === 0) {
      recommendations.push({
        text: `Monitor the relationship between ${correlation.domainA} and ${correlation.domainB} over time`,
        expectedImpact: 40,
        effortLevel: 'low',
        timeframe: '2-4 weeks'
      });
    }

    return recommendations;
  }

  /**
   * Get stored correlations
   */
  getCorrelations(userId?: string): DomainCorrelation[] {
    const correlations = Array.from(this.correlations.values());
    if (userId) {
      return correlations; // Filter by userId if stored
    }
    return correlations;
  }

  /**
   * Get stored insights
   */
  getInsights(userId?: string): CrossDomainInsight[] {
    const insights = Array.from(this.insights.values());
    if (userId) {
      return insights.filter(i => i.userId === userId);
    }
    return insights;
  }

  /**
   * Get correlator statistics
   */
  getStats(): Record<string, unknown> {
    return {
      isRunning: this.isRunning,
      correlationCount: this.correlations.size,
      insightCount: this.insights.size,
      enabledDomainPairs: this.config.domainPairs.filter(p => p.enabled).length
    };
  }

  /**
   * Shutdown the correlator
   */
  async shutdown(): Promise<void> {
    this.isRunning = false;
    
    if (this.analysisInterval) {
      clearInterval(this.analysisInterval);
    }

    this.logger.info('Cross-domain correlator shut down');
  }
}

/**
 * Factory function to create a cross-domain correlator
 * 
 * @param config - Correlator configuration
 * @param logger - Optional logger
 * @returns Cross-domain correlator instance
 */
export function createCrossDomainCorrelator(
  config?: Partial<CorrelatorConfig>,
  logger?: ServiceLogger
): CrossDomainCorrelator {
  return new CrossDomainCorrelator(config, logger);
}

export default CrossDomainCorrelator;
