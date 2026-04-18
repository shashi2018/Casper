/**
 * Casper Spending Pattern Analysis Model - Type Definitions
 * 
 * Comprehensive TypeScript interfaces and types for the spending pattern
 * analysis system including time series analysis, anomaly detection,
 * predictive modeling, budget recommendations, and personalized insights.
 * 
 * @module @casper/ml/models/spending/types
 */

import {
  SpendingPattern,
  SpendingAnalysisSummary,
  AnomalyDetectionResult,
  TrendAnalysisResult,
  PredictiveSpendingInsight,
  TimeSeriesDataPoint,
  BudgetVarianceResult
} from '../../../financial/categorization/types';

// Re-export types from categorization module for convenient imports
export {
  SpendingPattern,
  SpendingAnalysisSummary,
  AnomalyDetectionResult,
  TrendAnalysisResult,
  PredictiveSpendingInsight,
  TimeSeriesDataPoint,
  BudgetVarianceResult
};

/**
 * Spending model types for different analysis approaches
 */
export enum SpendingModelType {
  /** Time series trend analysis */
  TREND_ANALYSIS = 'trend-analysis',
  /** Seasonal pattern detection */
  SEASONAL_DETECTION = 'seasonal-detection',
  /** Anomaly detection for transactions */
  ANOMALY_DETECTION = 'anomaly-detection',
  /** Spending velocity tracking */
  VELOCITY_TRACKING = 'velocity-tracking',
  /** Predictive forecasting */
  PREDICTIVE_FORECASTING = 'predictive-forecasting',
  /** Budget recommendation engine */
  BUDGET_RECOMMENDATION = 'budget-recommendation',
  /** Personalized insights generation */
  INSIGHTS_GENERATION = 'insights-generation'
}

/**
 * Time granularity for spending analysis
 */
export enum TimeGranularity {
  /** Hourly analysis */
  HOURLY = 'hourly',
  /** Daily analysis */
  DAILY = 'daily',
  /** Weekly analysis */
  WEEKLY = 'weekly',
  /** Monthly analysis */
  MONTHLY = 'monthly',
  /** Quarterly analysis */
  QUARTERLY = 'quarterly',
  /** Yearly analysis */
  YEARLY = 'yearly'
}

/**
 * Seasonal pattern types
 */
export enum SeasonalPatternType {
  /** Weekly seasonality (day of week patterns) */
  WEEKLY = 'weekly',
  /** Monthly seasonality (day of month patterns) */
  MONTHLY = 'monthly',
  /** Quarterly seasonality */
  QUARTERLY = 'quarterly',
  /** Yearly seasonality */
  YEARLY = 'yearly',
  /** Holiday-related patterns */
  HOLIDAY = 'holiday',
  /** Custom recurring patterns */
  CUSTOM = 'custom'
}

/**
 * Anomaly detection method types
 */
export enum AnomalyDetectionMethod {
  /** Statistical z-score method */
  Z_SCORE = 'z-score',
  /** Interquartile range method */
  IQR = 'iqr',
  /** Moving average deviation */
  MOVING_AVERAGE = 'moving-average',
  /** Isolation forest */
  ISOLATION_FOREST = 'isolation-forest',
  /** Local outlier factor */
  LOCAL_OUTLIER_FACTOR = 'local-outlier-factor',
  /** Threshold-based detection */
  THRESHOLD = 'threshold',
  /** Percentile-based detection */
  PERCENTILE = 'percentile'
}

/**
 * Anomaly severity levels
 */
export enum AnomalySeverity {
  /** Low severity - minor deviation */
  LOW = 'low',
  /** Medium severity - notable deviation */
  MEDIUM = 'medium',
  /** High severity - significant deviation */
  HIGH = 'high',
  /** Critical severity - extreme deviation requiring immediate attention */
  CRITICAL = 'critical'
}

/**
 * Trend direction with more granular options
 */
export enum TrendDirection {
  /** Strongly increasing */
  STRONGLY_INCREASING = 'strongly_increasing',
  /** Increasing */
  INCREASING = 'increasing',
  /** Slightly increasing */
  SLIGHTLY_INCREASING = 'slightly_increasing',
  /** Stable */
  STABLE = 'stable',
  /** Slightly decreasing */
  SLIGHTLY_DECREASING = 'slightly_decreasing',
  /** Decreasing */
  DECREASING = 'decreasing',
  /** Strongly decreasing */
  STRONGLY_DECREASING = 'strongly_decreasing',
  /** Volatile with no clear direction */
  VOLATILE = 'volatile'
}

/**
 * Spending velocity metrics
 */
export interface SpendingVelocity {
  /** Category ID */
  categoryId: string;
  /** Current velocity (amount per time unit) */
  currentVelocity: number;
  /** Previous velocity for comparison */
  previousVelocity: number;
  /** Velocity change percentage */
  velocityChangePercent: number;
  /** Time unit for velocity calculation */
  timeUnit: TimeGranularity;
  /** Acceleration (change in velocity) */
  acceleration: number;
  /** Calculated at timestamp */
  calculatedAt: Date;
}

/**
 * Time series analysis result
 */
export interface TimeSeriesAnalysisResult {
  /** Category ID */
  categoryId: string;
  /** Category name */
  categoryName: string;
  /** Time series data points */
  dataPoints: TimeSeriesDataPoint[];
  /** Trend analysis result */
  trend: TrendAnalysisResult;
  /** Detected seasonal patterns */
  seasonalPatterns: SeasonalPattern[];
  /** Spending velocity metrics */
  velocity: SpendingVelocity;
  /** Statistical summary */
  statistics: TimeSeriesStatistics;
  /** Analysis period */
  period: {
    start: Date;
    end: Date;
  };
  /** Analysis timestamp */
  analyzedAt: Date;
}

/**
 * Seasonal pattern detection result
 */
export interface SeasonalPattern {
  /** Pattern type */
  type: SeasonalPatternType;
  /** Pattern strength (0-1) */
  strength: number;
  /** Pattern period (e.g., 7 for weekly, 30 for monthly) */
  period: number;
  /** Pattern amplitude */
  amplitude: number;
  /** Pattern phase offset */
  phase: number;
  /** Confidence in pattern detection */
  confidence: number;
  /** Pattern description */
  description: string;
  /** Historical pattern data */
  patternData: number[];
}

/**
 * Time series statistical summary
 */
export interface TimeSeriesStatistics {
  /** Mean value */
  mean: number;
  /** Median value */
  median: number;
  /** Standard deviation */
  stdDev: number;
  /** Variance */
  variance: number;
  /** Minimum value */
  min: number;
  /** Maximum value */
  max: number;
  /** Range */
  range: number;
  /** Coefficient of variation */
  coefficientOfVariation: number;
  /** Skewness */
  skewness: number;
  /** Kurtosis */
  kurtosis: number;
  /** Percentiles */
  percentiles: {
    p25: number;
    p50: number;
    p75: number;
    p90: number;
    p95: number;
    p99: number;
  };
  /** Total count of data points */
  count: number;
  /** Sum of all values */
  sum: number;
}

/**
 * Enhanced anomaly detection result with context
 */
export interface EnhancedAnomalyResult extends AnomalyDetectionResult {
  /** Anomaly severity level */
  severity: AnomalySeverity;
  /** Detection method used */
  method: AnomalyDetectionMethod;
  /** Statistical context */
  statisticalContext: {
    /** Z-score of the anomaly */
    zScore: number;
    /** Expected range lower bound */
    expectedLower: number;
    /** Expected range upper bound */
    expectedUpper: number;
    /** Historical mean */
    historicalMean: number;
    /** Historical standard deviation */
    historicalStdDev: number;
  };
  /** Transaction context */
  transactionContext?: {
    /** Merchant name */
    merchantName?: string;
    /** Transaction category */
    category?: string;
    /** Day of week */
    dayOfWeek?: number;
    /** Hour of day */
    hourOfDay?: number;
    /** Days since last transaction in category */
    daysSinceLastTransaction?: number;
  };
  /** Recommended action */
  recommendedAction?: string;
  /** Whether anomaly has been reviewed */
  reviewed: boolean;
  /** Review notes */
  reviewNotes?: string;
  /** Reviewed at timestamp */
  reviewedAt?: Date;
}

/**
 * Predictive forecast result
 */
export interface PredictiveForecastResult {
  /** Category ID */
  categoryId: string;
  /** Category name */
  categoryName: string;
  /** Forecast type */
  forecastType: 'short_term' | 'medium_term' | 'long_term';
  /** Forecast horizon in days */
  horizonDays: number;
  /** Forecasted data points */
  forecastedPoints: ForecastDataPoint[];
  /** Confidence intervals */
  confidenceIntervals: {
    level: number;
    lower: number[];
    upper: number[];
  }[];
  /** Prediction model used */
  modelUsed: string;
  /** Model accuracy metrics */
  modelMetrics: {
    mae: number;
    rmse: number;
    mape: number;
    rSquared: number;
  };
  /** Forecast summary */
  summary: {
    /** Total predicted spending */
    totalPredictedSpending: number;
    /** Average daily/weekly/monthly spending */
    averageSpending: number;
    /** Peak spending period */
    peakPeriod: Date;
    /** Lowest spending period */
    lowPeriod: Date;
    /** Spending trend direction */
    trendDirection: TrendDirection;
  };
  /** Generated at timestamp */
  generatedAt: Date;
}

/**
 * Forecast data point
 */
export interface ForecastDataPoint {
  /** Timestamp */
  timestamp: Date;
  /** Predicted value */
  predictedValue: number;
  /** Lower bound of confidence interval */
  lowerBound?: number;
  /** Upper bound of confidence interval */
  upperBound?: number;
  /** Confidence level */
  confidenceLevel?: number;
  /** Seasonal component */
  seasonalComponent?: number;
  /** Trend component */
  trendComponent?: number;
  /** Residual component */
  residualComponent?: number;
}

/**
 * Budget recommendation
 */
export interface BudgetRecommendation {
  /** Recommendation ID */
  id: string;
  /** Category ID */
  categoryId: string;
  /** Category name */
  categoryName: string;
  /** Recommended budget amount */
  recommendedAmount: number;
  /** Current budget amount (if exists) */
  currentAmount?: number;
  /** Recommended change */
  recommendedChange: {
    /** Change type */
    type: 'increase' | 'decrease' | 'maintain';
    /** Change amount */
    amount: number;
    /** Change percentage */
    percentage: number;
  };
  /** Confidence in recommendation */
  confidence: number;
  /** Basis for recommendation */
  basis: string[];
  /** Risk assessment */
  riskAssessment: {
    /** Risk level */
    level: 'low' | 'medium' | 'high';
    /** Risk factors */
    factors: string[];
    /** Mitigation suggestions */
    mitigations: string[];
  };
  /** Time period for recommendation */
  period: {
    start: Date;
    end: Date;
  };
  /** Generated at timestamp */
  generatedAt: Date;
}

/**
 * Budget optimization plan
 */
export interface BudgetOptimizationPlan {
  /** User ID */
  userId: string;
  /** Plan ID */
  planId: string;
  /** Total current budget */
  totalCurrentBudget: number;
  /** Total recommended budget */
  totalRecommendedBudget: number;
  /** Overall change */
  overallChange: {
    amount: number;
    percentage: number;
  };
  /** Category recommendations */
  categoryRecommendations: BudgetRecommendation[];
  /** Potential savings */
  potentialSavings: {
    /** Monthly savings */
    monthlySavings: number;
    /** Annual savings */
    annualSavings: number;
    /** Savings categories */
    savingsCategories: string[];
  };
  /** Priority actions */
  priorityActions: PriorityAction[];
  /** Generated at timestamp */
  generatedAt: Date;
}

/**
 * Priority action for budget optimization
 */
export interface PriorityAction {
  /** Action ID */
  id: string;
  /** Action type */
  type: 'reduce_spending' | 'reallocate_budget' | 'set_alert' | 'review_pattern';
  /** Priority score (1-10) */
  priority: number;
  /** Category ID */
  categoryId: string;
  /** Category name */
  categoryName: string;
  /** Action description */
  description: string;
  /** Expected impact */
  expectedImpact: {
    /** Financial impact amount */
    amount: number;
    /** Impact timeframe */
    timeframe: string;
  };
  /** Suggested implementation */
  implementation: string;
}

/**
 * Personalized insight
 */
export interface PersonalizedInsight {
  /** Insight ID */
  id: string;
  /** Insight type */
  type: InsightType;
  /** Insight title */
  title: string;
  /** Insight description */
  description: string;
  /** Detailed explanation */
  details: string;
  /** Supporting data */
  supportingData: Record<string, unknown>;
  /** Actionable recommendations */
  recommendations: string[];
  /** Relevance score (0-1) */
  relevanceScore: number;
  /** Priority level */
  priority: 'low' | 'medium' | 'high' | 'urgent';
  /** Category IDs related to insight */
  categoryIds: string[];
  /** Time period the insight covers */
  period?: {
    start: Date;
    end: Date;
  };
  /** Whether insight has been viewed */
  viewed: boolean;
  /** Whether insight has been acted upon */
  actedUpon: boolean;
  /** Generated at timestamp */
  generatedAt: Date;
}

/**
 * Insight types for personalized insights
 */
export enum InsightType {
  /** Spending trend insight */
  SPENDING_TREND = 'spending_trend',
  /** Anomaly insight */
  ANOMALY = 'anomaly',
  /** Budget variance insight */
  BUDGET_VARIANCE = 'budget_variance',
  /** Savings opportunity insight */
  SAVINGS_OPPORTUNITY = 'savings_opportunity',
  /** Recurring expense insight */
  RECURRING_EXPENSE = 'recurring_expense',
  /** Seasonal pattern insight */
  SEASONAL_PATTERN = 'seasonal_pattern',
  /** Spending velocity insight */
  SPENDING_VELOCITY = 'spending_velocity',
  /** Category comparison insight */
  CATEGORY_COMPARISON = 'category_comparison',
  /** Goal progress insight */
  GOAL_PROGRESS = 'goal_progress',
  /** Behavioral pattern insight */
  BEHAVIORAL_PATTERN = 'behavioral_pattern',
  /** Predictive insight */
  PREDICTIVE = 'predictive',
  /** Milestone achievement */
  MILESTONE = 'milestone'
}

/**
 * Spending pattern analysis request
 */
export interface SpendingAnalysisRequest {
  /** User ID */
  userId: string;
  /** Category IDs to analyze (empty for all) */
  categoryIds?: string[];
  /** Analysis period start date */
  startDate: Date;
  /** Analysis period end date */
  endDate: Date;
  /** Time granularity for analysis */
  granularity: TimeGranularity;
  /** Analysis types to perform */
  analysisTypes: SpendingModelType[];
  /** Include anomaly detection */
  includeAnomalyDetection: boolean;
  /** Include predictions */
  includePredictions: boolean;
  /** Include recommendations */
  includeRecommendations: boolean;
  /** Include insights */
  includeInsights: boolean;
  /** Anomaly detection sensitivity (0-1) */
  anomalySensitivity?: number;
  /** Prediction horizon in days */
  predictionHorizonDays?: number;
  /** Confidence level for predictions */
  predictionConfidenceLevel?: number;
}

/**
 * Spending pattern analysis response
 */
export interface SpendingAnalysisResponse {
  /** User ID */
  userId: string;
  /** Analysis summary */
  summary: SpendingAnalysisSummary;
  /** Time series analysis results */
  timeSeriesResults: TimeSeriesAnalysisResult[];
  /** Anomaly detection results */
  anomalyResults: EnhancedAnomalyResult[];
  /** Predictive forecast results */
  forecastResults: PredictiveForecastResult[];
  /** Budget recommendations */
  budgetRecommendations: BudgetRecommendation[];
  /** Budget optimization plan */
  optimizationPlan?: BudgetOptimizationPlan;
  /** Personalized insights */
  insights: PersonalizedInsight[];
  /** Analysis metadata */
  metadata: {
    /** Analysis duration in milliseconds */
    analysisDurationMs: number;
    /** Data points analyzed */
    dataPointsAnalyzed: number;
    /** Models used */
    modelsUsed: string[];
    /** Analysis timestamp */
    analyzedAt: Date;
  };
}

/**
 * Spending model configuration
 */
export interface SpendingModelConfig {
  /** Time series analysis configuration */
  timeSeries: {
    /** Enable time series analysis */
    enabled: boolean;
    /** Default time granularity */
    defaultGranularity: TimeGranularity;
    /** Minimum data points required */
    minDataPoints: number;
    /** Trend detection sensitivity */
    trendSensitivity: number;
    /** Seasonal detection methods */
    seasonalDetectionMethods: SeasonalPatternType[];
  };
  /** Anomaly detection configuration */
  anomalyDetection: {
    /** Enable anomaly detection */
    enabled: boolean;
    /** Detection methods to use */
    methods: AnomalyDetectionMethod[];
    /** Sensitivity threshold (0-1) */
    sensitivity: number;
    /** Z-score threshold */
    zScoreThreshold: number;
    /** IQR multiplier */
    iqrMultiplier: number;
    /** Minimum transactions for detection */
    minTransactions: number;
    /** Severity thresholds */
    severityThresholds: {
      low: number;
      medium: number;
      high: number;
      critical: number;
    };
  };
  /** Predictive modeling configuration */
  predictiveModeling: {
    /** Enable predictive modeling */
    enabled: boolean;
    /** Default prediction horizon in days */
    defaultHorizonDays: number;
    /** Confidence levels for intervals */
    confidenceLevels: number[];
    /** Model type for forecasting */
    modelType: 'exponential_smoothing' | 'arima' | 'prophet' | 'linear_regression';
    /** Minimum historical data required (days) */
    minHistoricalDataDays: number;
    /** Seasonal periods to consider */
    seasonalPeriods: number[];
  };
  /** Budget recommendation configuration */
  budgetRecommendation: {
    /** Enable budget recommendations */
    enabled: boolean;
    /** Risk tolerance level */
    riskTolerance: 'conservative' | 'moderate' | 'aggressive';
    /** Minimum confidence for recommendations */
    minConfidence: number;
    /** Consider seasonal patterns */
    considerSeasonality: boolean;
    /** Buffer percentage for unexpected expenses */
    bufferPercentage: number;
  };
  /** Insights generation configuration */
  insightsGeneration: {
    /** Enable insights generation */
    enabled: boolean;
    /** Maximum insights to generate */
    maxInsights: number;
    /** Minimum relevance score */
    minRelevanceScore: number;
    /** Insight types to generate */
    insightTypes: InsightType[];
    /** Personalization factors */
    personalizationFactors: {
      /** Consider spending history */
      considerSpendingHistory: boolean;
      /** Consider financial goals */
      considerFinancialGoals: boolean;
      /** Consider risk profile */
      considerRiskProfile: boolean;
    };
  };
}

/**
 * Default spending model configuration
 */
export const DEFAULT_SPENDING_MODEL_CONFIG: SpendingModelConfig = {
  timeSeries: {
    enabled: true,
    defaultGranularity: TimeGranularity.DAILY,
    minDataPoints: 30,
    trendSensitivity: 0.7,
    seasonalDetectionMethods: [
      SeasonalPatternType.WEEKLY,
      SeasonalPatternType.MONTHLY,
      SeasonalPatternType.YEARLY
    ]
  },
  anomalyDetection: {
    enabled: true,
    methods: [
      AnomalyDetectionMethod.Z_SCORE,
      AnomalyDetectionMethod.IQR,
      AnomalyDetectionMethod.MOVING_AVERAGE
    ],
    sensitivity: 0.8,
    zScoreThreshold: 2.5,
    iqrMultiplier: 1.5,
    minTransactions: 10,
    severityThresholds: {
      low: 0.3,
      medium: 0.5,
      high: 0.7,
      critical: 0.9
    }
  },
  predictiveModeling: {
    enabled: true,
    defaultHorizonDays: 30,
    confidenceLevels: [0.8, 0.9, 0.95],
    modelType: 'exponential_smoothing',
    minHistoricalDataDays: 90,
    seasonalPeriods: [7, 30, 365]
  },
  budgetRecommendation: {
    enabled: true,
    riskTolerance: 'moderate',
    minConfidence: 0.7,
    considerSeasonality: true,
    bufferPercentage: 10
  },
  insightsGeneration: {
    enabled: true,
    maxInsights: 10,
    minRelevanceScore: 0.6,
    insightTypes: [
      InsightType.SPENDING_TREND,
      InsightType.ANOMALY,
      InsightType.SAVINGS_OPPORTUNITY,
      InsightType.RECURRING_EXPENSE,
      InsightType.SEASONAL_PATTERN,
      InsightType.PREDICTIVE
    ],
    personalizationFactors: {
      considerSpendingHistory: true,
      considerFinancialGoals: true,
      considerRiskProfile: true
    }
  }
};

/**
 * Spending model training data
 */
export interface SpendingTrainingData {
  /** User ID */
  userId: string;
  /** Historical transactions */
  transactions: SpendingTransaction[];
  /** Historical budgets (if available) */
  budgets?: HistoricalBudget[];
  /** Category metadata */
  categoryMetadata: Record<string, CategoryMetadata>;
  /** Data period */
  period: {
    start: Date;
    end: Date;
  };
}

/**
 * Spending transaction data
 */
export interface SpendingTransaction {
  /** Transaction ID */
  id: string;
  /** User ID */
  userId: string;
  /** Category ID */
  categoryId: string;
  /** Transaction amount (positive for expenses) */
  amount: number;
  /** Transaction date */
  date: Date;
  /** Merchant name */
  merchantName?: string;
  /** Description */
  description?: string;
  /** Transaction type */
  type: 'purchase' | 'refund' | 'transfer' | 'fee';
  /** Payment method */
  paymentMethod?: string;
  /** Location data */
  location?: {
    city?: string;
    state?: string;
    country?: string;
  };
  /** Metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Historical budget data
 */
export interface HistoricalBudget {
  /** Budget ID */
  id: string;
  /** Category ID */
  categoryId: string;
  /** Budget amount */
  amount: number;
  /** Budget period start */
  periodStart: Date;
  /** Budget period end */
  periodEnd: Date;
  /** Actual spending */
  actualSpending: number;
  /** Created at timestamp */
  createdAt: Date;
}

/**
 * Category metadata for analysis
 */
export interface CategoryMetadata {
  /** Category ID */
  id: string;
  /** Category name */
  name: string;
  /** Parent category ID */
  parentId?: string;
  /** Category type */
  type: 'essential' | 'discretionary' | 'savings' | 'debt' | 'investment';
  /** Typical frequency */
  typicalFrequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'irregular';
  /** Is recurring expense */
  isRecurring: boolean;
  /** Priority level */
  priority: 'high' | 'medium' | 'low';
}

/**
 * Model performance metrics
 */
export interface SpendingModelMetrics {
  /** Model type */
  modelType: SpendingModelType;
  /** Model version */
  version: string;
  /** Accuracy metrics */
  accuracy: {
    /** Mean absolute error */
    mae: number;
    /** Root mean squared error */
    rmse: number;
    /** Mean absolute percentage error */
    mape: number;
    /** R-squared value */
    rSquared: number;
  };
  /** Anomaly detection metrics */
  anomalyMetrics?: {
    /** Precision */
    precision: number;
    /** Recall */
    recall: number;
    /** F1 score */
    f1Score: number;
    /** False positive rate */
    falsePositiveRate: number;
  };
  /** Training data size */
  trainingDataSize: number;
  /** Training duration in seconds */
  trainingDurationSeconds: number;
  /** Last trained at */
  lastTrainedAt: Date;
  /** Model status */
  status: 'training' | 'ready' | 'degraded' | 'retraining';
}
