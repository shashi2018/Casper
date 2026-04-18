/**
 * Casper Cross-Domain Recommendation Engine - Type Definitions
 * 
 * Comprehensive TypeScript interfaces for the cross-domain recommendation system
 * that analyzes correlations across health, financial, travel, and news domains
 * to generate holistic life recommendations.
 * 
 * @module @casper/ml/models/cross-domain/types
 */

import { DataDomain, InsightCategory, EventPriority } from '../../../pipeline/types';

/**
 * Recommendation model types
 */
export enum RecommendationModelType {
  /** Cross-domain correlation-based */
  CORRELATION_BASED = 'correlation_based',
  /** Collaborative filtering */
  COLLABORATIVE_FILTERING = 'collaborative_filtering',
  /** Content-based filtering */
  CONTENT_BASED = 'content_based',
  /** Hybrid approach */
  HYBRID = 'hybrid',
  /** Rule-based */
  RULE_BASED = 'rule_based'
}

/**
 * Recommendation action types
 */
export enum RecommendationActionType {
  /** Start a new activity */
  START = 'start',
  /** Stop an activity */
  STOP = 'stop',
  /** Modify an activity */
  MODIFY = 'modify',
  /** Schedule an activity */
  SCHEDULE = 'schedule',
  /** Investigate further */
  INVESTIGATE = 'investigate',
  /** Maintain current behavior */
  MAINTAIN = 'maintain'
}

/**
 * Recommendation urgency levels
 */
export enum RecommendationUrgency {
  /** Immediate action required */
  IMMEDIATE = 'immediate',
  /** Soon (within 24 hours) */
  SOON = 'soon',
  /** This week */
  THIS_WEEK = 'this_week',
  /** This month */
  THIS_MONTH = 'this_month',
  /** Long-term */
  LONG_TERM = 'long_term'
}

/**
 * Recommendation impact levels
 */
export enum RecommendationImpact {
  /** Life-changing impact */
  TRANSFORMATIVE = 'transformative',
  /** Significant impact */
  SIGNIFICANT = 'significant',
  /** Moderate impact */
  MODERATE = 'moderate',
  /** Minor impact */
  MINOR = 'minor',
  /** Negligible impact */
  NEGLIGIBLE = 'negligible'
}

/**
 * Cross-domain correlation insight
 */
export interface CrossDomainCorrelation {
  /** Unique correlation ID */
  id: string;
  /** User ID */
  userId: string;
  /** Correlated domains */
  domains: DataDomain[];
  /** Correlation coefficient (-1 to 1) */
  coefficient: number;
  /** Correlation strength */
  strength: 'very_strong' | 'strong' | 'moderate' | 'weak' | 'very_weak';
  /** Correlation type */
  type: 'positive' | 'negative' | 'non_linear' | 'temporal';
  /** Contributing factors */
  factors: CorrelationFactor[];
  /** Statistical significance (p-value) */
  pValue?: number;
  /** Sample size */
  sampleSize: number;
  /** Time window of analysis */
  timeWindow: {
    start: Date;
    end: Date;
  };
  /** Confidence in correlation (0-1) */
  confidence: number;
  /** Detected at */
  detectedAt: Date;
}

/**
 * Factor contributing to a correlation
 */
export interface CorrelationFactor {
  /** Factor name */
  name: string;
  /** Factor domain */
  domain: DataDomain;
  /** Field/metric name */
  field: string;
  /** Weight/importance (0-1) */
  weight: number;
  /** Current value */
  currentValue?: number;
  /** Description */
  description: string;
}

/**
 * Cross-domain recommendation
 */
export interface CrossDomainRecommendation {
  /** Unique recommendation ID */
  id: string;
  /** User ID */
  userId: string;
  /** Recommendation title */
  title: string;
  /** Detailed description */
  description: string;
  /** Action type */
  actionType: RecommendationActionType;
  /** Recommendation category */
  category: InsightCategory;
  /** Related domains */
  domains: DataDomain[];
  /** Related correlations */
  correlationIds: string[];
  /** Priority level */
  priority: EventPriority;
  /** Urgency level */
  urgency: RecommendationUrgency;
  /** Expected impact level */
  impact: RecommendationImpact;
  /** Expected impact score (0-100) */
  impactScore: number;
  /** Required effort level */
  effortLevel: 'minimal' | 'low' | 'medium' | 'high' | 'very_high';
  /** Timeframe to see results */
  timeframe: string;
  /** Specific action steps */
  actionSteps: ActionStep[];
  /** Supporting evidence */
  evidence: EvidenceItem[];
  /** Potential risks */
  risks: RiskItem[];
  /** Related recommendations */
  relatedRecommendationIds?: string[];
  /** Expiration date */
  expiresAt?: Date;
  /** Model that generated this */
  modelType: RecommendationModelType;
  /** Model version */
  modelVersion: string;
  /** Confidence score (0-1) */
  confidence: number;
  /** Generated at */
  createdAt: Date;
  /** Metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Action step for a recommendation
 */
export interface ActionStep {
  /** Step number */
  stepNumber: number;
  /** Step description */
  description: string;
  /** Estimated time (minutes) */
  estimatedMinutes?: number;
  /** Domain this step relates to */
  domain?: DataDomain;
  /** Is optional */
  isOptional: boolean;
}

/**
 * Evidence supporting a recommendation
 */
export interface EvidenceItem {
  /** Evidence type */
  type: 'data_correlation' | 'historical_pattern' | 'similar_users' | 'expert_rule' | 'statistical_analysis';
  /** Description */
  description: string;
  /** Strength (0-1) */
  strength: number;
  /** Related data points */
  dataPointIds?: string[];
}

/**
 * Risk associated with a recommendation
 */
export interface RiskItem {
  /** Risk description */
  description: string;
  /** Risk severity */
  severity: 'low' | 'medium' | 'high' | 'critical';
  /** Probability (0-1) */
  probability: number;
  /** Mitigation suggestion */
  mitigation?: string;
}

/**
 * Holistic insight generated from cross-domain analysis
 */
export interface HolisticInsight {
  /** Unique insight ID */
  id: string;
  /** User ID */
  userId: string;
  /** Insight title */
  title: string;
  /** Insight narrative */
  narrative: string;
  /** Related domains */
  domains: DataDomain[];
  /** Insight category */
  category: InsightCategory;
  /** Priority */
  priority: EventPriority;
  /** Confidence (0-1) */
  confidence: number;
  /** Supporting correlations */
  correlations: CrossDomainCorrelation[];
  /** Generated recommendations */
  recommendations: CrossDomainRecommendation[];
  /** Key metrics that changed */
  keyMetrics: MetricChange[];
  /** Generated at */
  createdAt: Date;
  /** Expires at */
  expiresAt?: Date;
}

/**
 * Metric change that contributed to an insight
 */
export interface MetricChange {
  /** Metric name */
  name: string;
  /** Domain */
  domain: DataDomain;
  /** Previous value */
  previousValue: number;
  /** Current value */
  currentValue: number;
  /** Change percentage */
  changePercent: number;
  /** Trend direction */
  trend: 'improving' | 'declining' | 'stable' | 'volatile';
  /** Significance */
  significance: 'high' | 'medium' | 'low';
}

/**
 * Domain health summary
 */
export interface DomainHealthSummary {
  /** Domain */
  domain: DataDomain;
  /** Overall health score (0-100) */
  healthScore: number;
  /** Trend */
  trend: 'improving' | 'declining' | 'stable';
  /** Key metrics */
  keyMetrics: DomainMetric[];
  /** Alerts */
  alerts: DomainAlert[];
  /** Last updated */
  updatedAt: Date;
}

/**
 * Domain-specific metric
 */
export interface DomainMetric {
  /** Metric name */
  name: string;
  /** Current value */
  value: number;
  /** Unit */
  unit?: string;
  /** Target value */
  target?: number;
  /** Normal range */
  normalRange?: { min: number; max: number };
  /** Trend */
  trend: 'improving' | 'declining' | 'stable';
}

/**
 * Domain alert
 */
export interface DomainAlert {
  /** Alert type */
  type: 'warning' | 'info' | 'critical';
  /** Message */
  message: string;
  /** Metric that triggered alert */
  metricName?: string;
  /** Triggered at */
  triggeredAt: Date;
}

/**
 * Cross-domain analysis result
 */
export interface CrossDomainAnalysis {
  /** Analysis ID */
  id: string;
  /** User ID */
  userId: string;
  /** Analysis period */
  period: {
    start: Date;
    end: Date;
  };
  /** Detected correlations */
  correlations: CrossDomainCorrelation[];
  /** Generated insights */
  insights: HolisticInsight[];
  /** Domain health summaries */
  domainHealth: DomainHealthSummary[];
  /** Overall life balance score (0-100) */
  lifeBalanceScore: number;
  /** Key findings */
  keyFindings: string[];
  /** Analysis timestamp */
  analyzedAt: Date;
}

/**
 * Recommendation request
 */
export interface RecommendationRequest {
  /** User ID */
  userId: string;
  /** Domains to analyze */
  domains: DataDomain[];
  /** Maximum recommendations to return */
  maxRecommendations: number;
  /** Minimum confidence threshold */
  minConfidence: number;
  /** Include expired recommendations */
  includeExpired: boolean;
  /** Filter by categories */
  categories?: InsightCategory[];
  /** Filter by urgency */
  urgencyFilter?: RecommendationUrgency[];
  /** Sort order */
  sortBy: 'priority' | 'impact' | 'confidence' | 'urgency';
}

/**
 * Recommendation response
 */
export interface RecommendationResponse {
  /** User ID */
  userId: string;
  /** Generated recommendations */
  recommendations: CrossDomainRecommendation[];
  /** Supporting insights */
  insights: HolisticInsight[];
  /** Domain health summaries */
  domainHealth: DomainHealthSummary[];
  /** Overall life balance score */
  lifeBalanceScore: number;
  /** Generated at */
  generatedAt: Date;
  /** Model version */
  modelVersion: string;
}

/**
 * Cross-domain model configuration
 */
export interface CrossDomainModelConfig {
  /** Correlation analyzer configuration */
  correlationAnalyzer: {
    /** Enable correlation analysis */
    enabled: boolean;
    /** Minimum correlation coefficient */
    minCoefficient: number;
    /** Minimum sample size */
    minSampleSize: number;
    /** Time window for analysis (ms) */
    timeWindowMs: number;
    /** Domain pairs to analyze */
    domainPairs: Array<{ domainA: DataDomain; domainB: DataDomain }>;
  };
  /** Insight generation configuration */
  insightGeneration: {
    /** Enable insight generation */
    enabled: boolean;
    /** Minimum confidence for insights */
    minConfidence: number;
    /** Maximum insights per analysis */
    maxInsights: number;
    /** Insight expiration (ms) */
    insightExpirationMs: number;
  };
  /** Recommendation engine configuration */
  recommendationEngine: {
    /** Enable recommendation generation */
    enabled: boolean;
    /** Default model type */
    defaultModelType: RecommendationModelType;
    /** Maximum recommendations per insight */
    maxRecommendationsPerInsight: number;
    /** Minimum impact score */
    minImpactScore: number;
    /** Enable collaborative filtering */
    enableCollaborativeFiltering: boolean;
  };
  /** Domain weights for life balance */
  domainWeights: Record<DataDomain, number>;
}

/**
 * Default cross-domain model configuration
 */
export const DEFAULT_CROSS_DOMAIN_CONFIG: CrossDomainModelConfig = {
  correlationAnalyzer: {
    enabled: true,
    minCoefficient: 0.3,
    minSampleSize: 10,
    timeWindowMs: 30 * 24 * 60 * 60 * 1000, // 30 days
    domainPairs: [
      { domainA: DataDomain.HEALTH, domainB: DataDomain.FINANCIAL },
      { domainA: DataDomain.HEALTH, domainB: DataDomain.TRAVEL },
      { domainA: DataDomain.HEALTH, domainB: DataDomain.NEWS },
      { domainA: DataDomain.FINANCIAL, domainB: DataDomain.TRAVEL },
      { domainA: DataDomain.FINANCIAL, domainB: DataDomain.NEWS },
      { domainA: DataDomain.TRAVEL, domainB: DataDomain.NEWS }
    ]
  },
  insightGeneration: {
    enabled: true,
    minConfidence: 0.6,
    maxInsights: 10,
    insightExpirationMs: 7 * 24 * 60 * 60 * 1000 // 7 days
  },
  recommendationEngine: {
    enabled: true,
    defaultModelType: RecommendationModelType.HYBRID,
    maxRecommendationsPerInsight: 3,
    minImpactScore: 30,
    enableCollaborativeFiltering: true
  },
  domainWeights: {
    [DataDomain.HEALTH]: 0.30,
    [DataDomain.FINANCIAL]: 0.25,
    [DataDomain.TRAVEL]: 0.15,
    [DataDomain.NEWS]: 0.10,
    [DataDomain.CALENDAR]: 0.10,
    [DataDomain.USER_PROFILE]: 0.05,
    [DataDomain.SYSTEM]: 0.05
  }
};
