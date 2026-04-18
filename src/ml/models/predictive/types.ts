/**
 * Casper Predictive Analytics Engine - Type Definitions
 * 
 * Comprehensive TypeScript interfaces for the predictive analytics system
 * that forecasts life outcomes, analyzes trends, and assesses risks
 * across health, financial, travel, and news domains.
 * 
 * @module @casper/ml/models/predictive/types
 */

import { DataDomain } from '../../../pipeline/types';

/**
 * Prediction model types
 */
export enum PredictionModelType {
  /** Linear regression */
  LINEAR_REGRESSION = 'linear_regression',
  /** Time series (ARIMA) */
  TIME_SERIES_ARIMA = 'time_series_arima',
  /** Exponential smoothing */
  EXPONENTIAL_SMOOTHING = 'exponential_smoothing',
  /** Monte Carlo simulation */
  MONTE_CARLO = 'monte_carlo',
  /** Neural network */
  NEURAL_NETWORK = 'neural_network',
  /** Ensemble model */
  ENSEMBLE = 'ensemble'
}

/**
 * Prediction horizon types
 */
export enum PredictionHorizon {
  /** Short-term (1-7 days) */
  SHORT_TERM = 'short_term',
  /** Medium-term (1-4 weeks) */
  MEDIUM_TERM = 'medium_term',
  /** Long-term (1-6 months) */
  LONG_TERM = 'long_term',
  /** Extended (6+ months) */
  EXTENDED = 'extended'
}

/**
 * Trend direction classification
 */
export enum TrendDirection {
  /** Strong upward trend */
  STRONG_UP = 'strong_up',
  /** Moderate upward trend */
  UP = 'up',
  /** Slight upward trend */
  SLIGHT_UP = 'slight_up',
  /** Stable/no trend */
  STABLE = 'stable',
  /** Slight downward trend */
  SLIGHT_DOWN = 'slight_down',
  /** Moderate downward trend */
  DOWN = 'down',
  /** Strong downward trend */
  STRONG_DOWN = 'strong_down',
  /** Volatile/oscillating */
  VOLATILE = 'volatile'
}

/**
 * Risk level classification
 */
export enum RiskLevel {
  /** Minimal risk */
  MINIMAL = 'minimal',
  /** Low risk */
  LOW = 'low',
  /** Moderate risk */
  MODERATE = 'moderate',
  /** High risk */
  HIGH = 'high',
  /** Critical risk */
  CRITICAL = 'critical'
}

/**
 * Risk category
 */
export enum RiskCategory {
  /** Health-related risk */
  HEALTH = 'health',
  /** Financial risk */
  FINANCIAL = 'financial',
  /** Travel-related risk */
  TRAVEL = 'travel',
  /** Lifestyle risk */
  LIFESTYLE = 'lifestyle',
  /** Environmental risk */
  ENVIRONMENTAL = 'environmental',
  /** Composite risk */
  COMPOSITE = 'composite'
}

/**
 * Life outcome prediction
 */
export interface LifeOutcomePrediction {
  /** Unique prediction ID */
  id: string;
  /** User ID */
  userId: string;
  /** Outcome domain */
  domain: DataDomain;
  /** Outcome metric name */
  metricName: string;
  /** Prediction horizon */
  horizon: PredictionHorizon;
  /** Prediction time range */
  timeRange: {
    start: Date;
    end: Date;
  };
  /** Predicted values over time */
  predictedValues: PredictedValue[];
  /** Confidence intervals */
  confidenceIntervals: ConfidenceInterval[];
  /** Prediction confidence (0-1) */
  confidence: number;
  /** Model type used */
  modelType: PredictionModelType;
  /** Model version */
  modelVersion: string;
  /** Key factors influencing prediction */
  influencingFactors: PredictionFactor[];
  /** Generated at */
  generatedAt: Date;
  /** Valid until */
  validUntil?: Date;
}

/**
 * Predicted value at a point in time
 */
export interface PredictedValue {
  /** Timestamp */
  timestamp: Date;
  /** Predicted value */
  value: number;
  /** Lower bound (optional) */
  lowerBound?: number;
  /** Upper bound (optional) */
  upperBound?: number;
}

/**
 * Confidence interval
 */
export interface ConfidenceInterval {
  /** Timestamp */
  timestamp: Date;
  /** Confidence level (e.g., 0.95) */
  confidenceLevel: number;
  /** Lower bound */
  lowerBound: number;
  /** Upper bound */
  upperBound: number;
}

/**
 * Factor influencing a prediction
 */
export interface PredictionFactor {
  /** Factor name */
  name: string;
  /** Factor domain */
  domain: DataDomain;
  /** Influence weight (0-1) */
  weight: number;
  /** Direction of influence */
  direction: 'positive' | 'negative' | 'neutral';
  /** Description */
  description: string;
}

/**
 * Trend analysis result
 */
export interface TrendAnalysisResult {
  /** Analysis ID */
  id: string;
  /** User ID */
  userId: string;
  /** Domain */
  domain: DataDomain;
  /** Metric analyzed */
  metricName: string;
  /** Analysis period */
  period: {
    start: Date;
    end: Date;
  };
  /** Trend direction */
  direction: TrendDirection;
  /** Trend strength (0-1) */
  strength: number;
  /** Trend slope (rate of change) */
  slope: number;
  /** Current value */
  currentValue: number;
  /** Predicted value (if extrapolated) */
  predictedValue?: number;
  /** Seasonality detected */
  hasSeasonality: boolean;
  /** Seasonality period (if detected) */
  seasonalityPeriod?: number;
  /** Anomalies detected */
  anomalies: TrendAnomaly[];
  /** Change points */
  changePoints: ChangePoint[];
  /** Statistical significance */
  pValue?: number;
  /** R-squared value */
  rSquared?: number;
  /** Analysis timestamp */
  analyzedAt: Date;
}

/**
 * Trend anomaly
 */
export interface TrendAnomaly {
  /** Anomaly timestamp */
  timestamp: Date;
  /** Actual value */
  actualValue: number;
  /** Expected value */
  expectedValue: number;
  /** Deviation magnitude */
  deviation: number;
  /** Anomaly type */
  type: 'spike' | 'drop' | 'level_shift' | 'variance_change';
  /** Severity */
  severity: 'low' | 'medium' | 'high' | 'critical';
}

/**
 * Change point in trend
 */
export interface ChangePoint {
  /** Change point timestamp */
  timestamp: Date;
  /** Value before change */
  valueBefore: number;
  /** Value after change */
  valueAfter: number;
  /** Change magnitude */
  magnitude: number;
  /** Confidence in change point */
  confidence: number;
}

/**
 * Risk assessment result
 */
export interface RiskAssessmentResult {
  /** Assessment ID */
  id: string;
  /** User ID */
  userId: string;
  /** Risk category */
  category: RiskCategory;
  /** Overall risk level */
  riskLevel: RiskLevel;
  /** Risk score (0-100) */
  riskScore: number;
  /** Risk trend */
  riskTrend: 'improving' | 'stable' | 'worsening';
  /** Contributing risk factors */
  riskFactors: RiskFactor[];
  /** Mitigation recommendations */
  mitigations: RiskMitigation[];
  /** Historical risk scores */
  historicalScores: HistoricalRiskScore[];
  /** Probability of adverse event */
  adverseEventProbability: number;
  /** Time to potential event (days) */
  timeToEvent?: number;
  /** Assessment timestamp */
  assessedAt: Date;
  /** Valid until */
  validUntil?: Date;
}

/**
 * Risk factor
 */
export interface RiskFactor {
  /** Factor name */
  name: string;
  /** Factor domain */
  domain: DataDomain;
  /** Current value */
  currentValue: number;
  /** Normal range */
  normalRange?: { min: number; max: number };
  /** Risk contribution (0-1) */
  riskContribution: number;
  /** Trend */
  trend: 'improving' | 'stable' | 'worsening';
  /** Description */
  description: string;
}

/**
 * Risk mitigation recommendation
 */
export interface RiskMitigation {
  /** Mitigation ID */
  id: string;
  /** Title */
  title: string;
  /** Description */
  description: string;
  /** Expected risk reduction (0-100) */
  expectedRiskReduction: number;
  /** Effort level */
  effortLevel: 'low' | 'medium' | 'high';
  /** Timeframe to see effect */
  timeframe: string;
  /** Action steps */
  actionSteps: string[];
  /** Priority */
  priority: 'low' | 'medium' | 'high' | 'urgent';
}

/**
 * Historical risk score
 */
export interface HistoricalRiskScore {
  /** Timestamp */
  timestamp: Date;
  /** Risk score */
  score: number;
  /** Risk level */
  level: RiskLevel;
}

/**
 * Predictive analytics request
 */
export interface PredictiveAnalyticsRequest {
  /** User ID */
  userId: string;
  /** Domains to analyze */
  domains: DataDomain[];
  /** Prediction horizon */
  horizon: PredictionHorizon;
  /** Metrics to predict */
  metrics?: string[];
  /** Include confidence intervals */
  includeConfidenceIntervals: boolean;
  /** Include trend analysis */
  includeTrendAnalysis: boolean;
  /** Include risk assessment */
  includeRiskAssessment: boolean;
  /** Historical data points */
  historicalData: HistoricalDataPoint[];
}

/**
 * Historical data point
 */
export interface HistoricalDataPoint {
  /** Timestamp */
  timestamp: Date;
  /** Domain */
  domain: DataDomain;
  /** Metric name */
  metricName: string;
  /** Value */
  value: number;
  /** Metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Predictive analytics response
 */
export interface PredictiveAnalyticsResponse {
  /** User ID */
  userId: string;
  /** Life outcome predictions */
  predictions: LifeOutcomePrediction[];
  /** Trend analyses */
  trends: TrendAnalysisResult[];
  /** Risk assessments */
  risks: RiskAssessmentResult[];
  /** Overall life trajectory score (0-100) */
  lifeTrajectoryScore: number;
  /** Key insights */
  keyInsights: string[];
  /** Generated at */
  generatedAt: Date;
  /** Model version */
  modelVersion: string;
}

/**
 * Predictive model configuration
 */
export interface PredictiveModelConfig {
  /** Life outcome prediction configuration */
  lifeOutcomePrediction: {
    /** Enable predictions */
    enabled: boolean;
    /** Default model type */
    defaultModelType: PredictionModelType;
    /** Minimum data points required */
    minDataPoints: number;
    /** Maximum prediction horizon (days) */
    maxHorizonDays: number;
    /** Enable Monte Carlo simulation */
    enableMonteCarlo: boolean;
    /** Monte Carlo simulation count */
    monteCarloSimulations: number;
  };
  /** Trend analysis configuration */
  trendAnalysis: {
    /** Enable trend analysis */
    enabled: boolean;
    /** Minimum data points for trend */
    minDataPoints: number;
    /** Trend detection sensitivity */
    sensitivity: number;
    /** Enable seasonality detection */
    enableSeasonalityDetection: boolean;
    /** Enable anomaly detection */
    enableAnomalyDetection: boolean;
    /** Anomaly detection threshold */
    anomalyThreshold: number;
  };
  /** Risk assessment configuration */
  riskAssessment: {
    /** Enable risk assessment */
    enabled: boolean;
    /** Risk score calculation method */
    calculationMethod: 'weighted' | 'ml' | 'hybrid';
    /** Minimum risk factors required */
    minRiskFactors: number;
    /** Risk level thresholds */
    riskThresholds: {
      minimal: number;
      low: number;
      moderate: number;
      high: number;
    };
    /** Enable predictive risk */
    enablePredictiveRisk: boolean;
  };
  /** Model weights for life trajectory */
  domainWeights: Record<DataDomain, number>;
}

/**
 * Default predictive model configuration
 */
export const DEFAULT_PREDICTIVE_CONFIG: PredictiveModelConfig = {
  lifeOutcomePrediction: {
    enabled: true,
    defaultModelType: PredictionModelType.ENSEMBLE,
    minDataPoints: 30,
    maxHorizonDays: 180,
    enableMonteCarlo: true,
    monteCarloSimulations: 1000
  },
  trendAnalysis: {
    enabled: true,
    minDataPoints: 14,
    sensitivity: 0.7,
    enableSeasonalityDetection: true,
    enableAnomalyDetection: true,
    anomalyThreshold: 2.5
  },
  riskAssessment: {
    enabled: true,
    calculationMethod: 'hybrid',
    minRiskFactors: 3,
    riskThresholds: {
      minimal: 15,
      low: 35,
      moderate: 60,
      high: 80
    },
    enablePredictiveRisk: true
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
