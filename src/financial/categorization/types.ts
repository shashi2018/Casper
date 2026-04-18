/**
 * Casper Transaction Categorization Engine - Type Definitions
 * 
 * Comprehensive TypeScript interfaces and types for the transaction
 * categorization system including ML models, rule engine, category
 * management, feedback collection, and spending pattern analysis.
 * 
 * @module @casper/financial/categorization/types
 */

import { PlaidTransaction } from '../../integrations/plaid/types';

/**
 * Transaction category definition
 */
export interface TransactionCategory {
  /** Unique category ID */
  id: string;
  /** Category name */
  name: string;
  /** Category description */
  description: string;
  /** Parent category ID (for hierarchical structure) */
  parentId?: string;
  /** Child category IDs */
  children?: string[];
  /** Category icon */
  icon?: string;
  /** Category color (hex) */
  color?: string;
  /** Whether this is a default category */
  isDefault: boolean;
  /** Whether category is active */
  isActive: boolean;
  /** Keywords associated with this category */
  keywords: string[];
  /** Merchant patterns for this category */
  merchantPatterns: string[];
  /** Amount range hints (optional) */
  amountRange?: {
    min?: number;
    max?: number;
    typical?: number;
  };
  /** Metadata */
  metadata?: Record<string, unknown>;
  /** Created at timestamp */
  createdAt: Date;
  /** Updated at timestamp */
  updatedAt: Date;
}

/**
 * Category hierarchy structure
 */
export interface CategoryHierarchy {
  /** Root categories */
  roots: TransactionCategory[];
  /** All categories by ID */
  byId: Map<string, TransactionCategory>;
  /** Children by parent ID */
  childrenByParent: Map<string, TransactionCategory[]>;
}

/**
 * Default category templates
 */
export enum DefaultCategoryTemplate {
  /** Basic personal finance categories */
  PERSONAL_FINANCE = 'personal_finance',
  /** Business expense categories */
  BUSINESS_EXPENSES = 'business_expenses',
  /** Investment categories */
  INVESTMENT = 'investment',
  /** Tax-related categories */
  TAX_RELATED = 'tax_related',
  /** Custom empty template */
  EMPTY = 'empty'
}

/**
 * Categorization confidence level
 */
export enum ConfidenceLevel {
  /** Very confident (0.9-1.0) */
  VERY_HIGH = 'very_high',
  /** Confident (0.7-0.9) */
  HIGH = 'high',
  /** Moderately confident (0.5-0.7) */
  MEDIUM = 'medium',
  /** Low confidence (0.3-0.5) */
  LOW = 'low',
  /** Very low confidence (0.0-0.3) */
  VERY_LOW = 'very_low'
}

/**
 * ML model feature vector
 */
export interface FeatureVector {
  /** Text features from description */
  textFeatures: number[];
  /** Amount features */
  amountFeatures: number[];
  /** Merchant features */
  merchantFeatures: number[];
  /** Temporal features */
  temporalFeatures: number[];
  /** Categorical features */
  categoricalFeatures: number[];
  /** Raw feature names */
  featureNames: string[];
}

/**
 * ML model weights for a category
 */
export interface CategoryWeights {
  /** Category ID */
  categoryId: string;
  /** Weight vector */
  weights: number[];
  /** Bias term */
  bias: number;
  /** Number of training samples */
  trainingSamples: number;
  /** Last updated timestamp */
  lastUpdated: Date;
}

/**
 * ML categorization model
 */
export interface MLCategorizationModel {
  /** Model version */
  version: string;
  /** Model type */
  modelType: 'logistic_regression' | 'naive_bayes' | 'svm' | 'neural_network';
  /** Category weights */
  categoryWeights: Map<string, CategoryWeights>;
  /** Feature vocabulary (word -> index) */
  featureVocabulary: Map<string, number>;
  /** IDF values for TF-IDF */
  idfValues: Map<string, number>;
  /** Training statistics */
  trainingStats: {
    totalSamples: number;
    samplesPerCategory: Map<string, number>;
    accuracy: number;
    lastTrainedAt: Date;
  };
  /** Model metadata */
  metadata: {
    createdAt: Date;
    updatedAt: Date;
    trainedBy: string;
    trainingDataSource: string;
  };
}

/**
 * ML categorization result
 */
export interface MLCategorizationResult {
  /** Predicted category ID */
  categoryId: string;
  /** Confidence score (0-1) */
  confidence: number;
  /** Confidence level */
  confidenceLevel: ConfidenceLevel;
  /** All category scores */
  allScores: Array<{
    categoryId: string;
    score: number;
  }>;
  /** Features that contributed most */
  topFeatures: Array<{
    feature: string;
    weight: number;
  }>;
  /** Model version used */
  modelVersion: string;
}

/**
 * Rule-based categorization rule
 */
export interface CategorizationRule {
  /** Rule ID */
  id: string;
  /** Rule name */
  name: string;
  /** Rule description */
  description: string;
  /** Rule priority (lower = higher priority) */
  priority: number;
  /** Category ID to assign */
  categoryId: string;
  /** Rule conditions */
  conditions: RuleCondition[];
  /** Whether rule is active */
  isActive: boolean;
  /** Whether rule is user-defined */
  isUserDefined: boolean;
  /** User ID who created the rule (if user-defined) */
  createdBy?: string;
  /** Number of times rule has matched */
  matchCount: number;
  /** Last matched timestamp */
  lastMatchedAt?: Date;
  /** Created at timestamp */
  createdAt: Date;
  /** Updated at timestamp */
  updatedAt: Date;
}

/**
 * Rule condition for pattern matching
 */
export interface RuleCondition {
  /** Field to match against */
  field: 'description' | 'merchant_name' | 'original_description' | 'amount' | 'category' | 'transaction_type';
  /** Match type */
  matchType: 'contains' | 'equals' | 'regex' | 'starts_with' | 'ends_with' | 'greater_than' | 'less_than' | 'between' | 'in';
  /** Pattern or value to match */
  value: string | number | Array<string | number>;
  /** Whether match is case-insensitive */
  caseInsensitive?: boolean;
  /** Negation flag */
  negate?: boolean;
}

/**
 * Rule engine result
 */
export interface RuleEngineResult {
  /** Matched rule ID */
  ruleId: string;
  /** Category ID */
  categoryId: string;
  /** Confidence (always 1.0 for rule-based) */
  confidence: number;
  /** Rule that matched */
  matchedRule: CategorizationRule;
  /** Conditions that matched */
  matchedConditions: RuleCondition[];
}

/**
 * Combined categorization result
 */
export interface CategorizationResult {
  /** Final category ID */
  categoryId: string;
  /** Category name */
  categoryName: string;
  /** Confidence score (0-1) */
  confidence: number;
  /** Confidence level */
  confidenceLevel: ConfidenceLevel;
  /** Categorization method */
  method: 'ml' | 'rule' | 'fallback' | 'user_override';
  /** ML result (if applicable) */
  mlResult?: MLCategorizationResult;
  /** Rule result (if applicable) */
  ruleResult?: RuleEngineResult;
  /** Alternative categories */
  alternatives?: Array<{
    categoryId: string;
    categoryName: string;
    confidence: number;
  }>;
  /** Timestamp */
  categorizedAt: Date;
}

/**
 * User feedback on categorization
 */
export interface CategorizationFeedback {
  /** Feedback ID */
  id: string;
  /** User ID */
  userId: string;
  /** Transaction ID */
  transactionId: string;
  /** Original category ID */
  originalCategoryId: string;
  /** Corrected category ID (if changed) */
  correctedCategoryId?: string;
  /** User confidence rating (1-5) */
  userConfidenceRating?: number;
  /** User comments */
  comments?: string;
  /** Whether feedback was used for training */
  usedForTraining: boolean;
  /** Training timestamp */
  trainedAt?: Date;
  /** Created at timestamp */
  createdAt: Date;
}

/**
 * Feedback statistics
 */
export interface FeedbackStatistics {
  /** Total feedback count */
  totalFeedback: number;
  /** Feedback by category */
  feedbackByCategory: Map<string, number>;
  /** Correction rate */
  correctionRate: number;
  /** Average user confidence */
  averageUserConfidence: number;
  /** Feedback trend (last 30 days) */
  feedbackTrend: Array<{
    date: string;
    count: number;
    corrections: number;
  }>;
}

/**
 * Spending pattern analysis result
 */
export interface SpendingPattern {
  /** Pattern ID */
  id: string;
  /** Pattern type */
  type: 'trend' | 'seasonal' | 'anomaly' | 'recurring' | 'prediction';
  /** Category ID */
  categoryId: string;
  /** Category name */
  categoryName: string;
  /** Pattern description */
  description: string;
  /** Pattern confidence (0-1) */
  confidence: number;
  /** Pattern data */
  data: Record<string, unknown>;
  /** Time period */
  period: {
    start: Date;
    end: Date;
  };
  /** Detected at timestamp */
  detectedAt: Date;
}

/**
 * Spending analysis summary
 */
export interface SpendingAnalysisSummary {
  /** User ID */
  userId: string;
  /** Analysis period */
  period: {
    start: Date;
    end: Date;
  };
  /** Total spending */
  totalSpending: number;
  /** Spending by category */
  spendingByCategory: Array<{
    categoryId: string;
    categoryName: string;
    amount: number;
    percentage: number;
    transactionCount: number;
    averageTransaction: number;
  }>;
  /** Spending trends */
  trends: Array<{
    categoryId: string;
    categoryName: string;
    trend: 'increasing' | 'decreasing' | 'stable';
    changePercent: number;
    previousAmount: number;
    currentAmount: number;
  }>;
  /** Detected patterns */
  patterns: SpendingPattern[];
  /** Anomalies detected */
  anomalies: AnomalyDetectionResult[];
  /** Budget variance (if budget exists) */
  budgetVariance?: BudgetVarianceResult;
  /** Generated at timestamp */
  generatedAt: Date;
}

/**
 * Anomaly detection result
 */
export interface AnomalyDetectionResult {
  /** Anomaly ID */
  id: string;
  /** Transaction ID */
  transactionId: string;
  /** Category ID */
  categoryId: string;
  /** Anomaly type */
  type: 'amount' | 'frequency' | 'timing' | 'merchant' | 'pattern_break';
  /** Anomaly score (0-1, higher = more anomalous) */
  score: number;
  /** Expected value */
  expectedValue: number;
  /** Actual value */
  actualValue: number;
  /** Deviation from expected */
  deviation: number;
  /** Description */
  description: string;
  /** Detected at timestamp */
  detectedAt: Date;
}

/**
 * Budget variance analysis result
 */
export interface BudgetVarianceResult {
  /** Budget ID */
  budgetId: string;
  /** Category ID */
  categoryId: string;
  /** Budgeted amount */
  budgetedAmount: number;
  /** Actual spending */
  actualSpending: number;
  /** Variance amount */
  variance: number;
  /** Variance percentage */
  variancePercent: number;
  /** Status */
  status: 'under_budget' | 'on_track' | 'over_budget' | 'critical';
  /** Days remaining in period */
  daysRemaining: number;
  /** Projected end-of-period spending */
  projectedSpending: number;
  /** Recommendations */
  recommendations: string[];
}

/**
 * Time series data point
 */
export interface TimeSeriesDataPoint {
  /** Timestamp */
  timestamp: Date;
  /** Value */
  value: number;
  /** Category ID */
  categoryId?: string;
  /** Metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Trend analysis result
 */
export interface TrendAnalysisResult {
  /** Category ID */
  categoryId: string;
  /** Category name */
  categoryName: string;
  /** Trend direction */
  direction: 'increasing' | 'decreasing' | 'stable' | 'volatile';
  /** Trend strength (0-1) */
  strength: number;
  /** Slope of trend line */
  slope: number;
  /** R-squared value */
  rSquared: number;
  /** Seasonal pattern detected */
  hasSeasonality: boolean;
  /** Seasonal period (if detected) */
  seasonalPeriod?: number;
  /** Data points analyzed */
  dataPoints: number;
  /** Time period */
  period: {
    start: Date;
    end: Date;
  };
}

/**
 * Predictive spending insight
 */
export interface PredictiveSpendingInsight {
  /** Insight ID */
  id: string;
  /** Category ID */
  categoryId: string;
  /** Category name */
  categoryName: string;
  /** Prediction type */
  type: 'next_month' | 'next_week' | 'next_year' | 'recurring';
  /** Predicted amount */
  predictedAmount: number;
  /** Confidence interval */
  confidenceInterval: {
    lower: number;
    upper: number;
    confidence: number;
  };
  /** Basis for prediction */
  basis: string;
  /** Generated at timestamp */
  generatedAt: Date;
}

/**
 * Categorization request
 */
export interface CategorizationRequest {
  /** Transaction to categorize */
  transaction: PlaidTransaction;
  /** User ID */
  userId: string;
  /** Whether to use ML model */
  useML: boolean;
  /** Whether to use rules */
  useRules: boolean;
  /** Minimum confidence threshold */
  minConfidence?: number;
  /** Include alternatives */
  includeAlternatives?: boolean;
  /** Maximum alternatives to return */
  maxAlternatives?: number;
}

/**
 * Category management operations
 */
export enum CategoryOperation {
  CREATE = 'create',
  READ = 'read',
  UPDATE = 'update',
  DELETE = 'delete',
  MERGE = 'merge',
  SPLIT = 'split',
  REORDER = 'reorder',
  IMPORT = 'import',
  EXPORT = 'export'
}

/**
 * Category merge request
 */
export interface CategoryMergeRequest {
  /** Source category IDs to merge */
  sourceCategoryIds: string[];
  /** Target category ID to merge into */
  targetCategoryId: string;
  /** New category name (optional, if creating new merged category) */
  newCategoryName?: string;
  /** User ID performing merge */
  userId: string;
  /** Whether to reassign transactions */
  reassignTransactions: boolean;
}

/**
 * Category split request
 */
export interface CategorySplitRequest {
  /** Source category ID to split */
  sourceCategoryId: string;
  /** New categories to create */
  newCategories: Array<{
    name: string;
    description: string;
    keywords: string[];
    merchantPatterns: string[];
  }>;
  /** User ID performing split */
  userId: string;
  /** Rules for splitting transactions */
  splitRules?: Array<{
    condition: RuleCondition;
    targetCategoryId: string;
  }>;
}

/**
 * Model training configuration
 */
export interface ModelTrainingConfig {
  /** Learning rate */
  learningRate: number;
  /** Number of training epochs */
  epochs: number;
  /** Batch size */
  batchSize: number;
  /** Regularization parameter */
  regularization: number;
  /** Minimum samples per category */
  minSamplesPerCategory: number;
  /** Validation split ratio */
  validationSplit: number;
  /** Early stopping patience */
  earlyStoppingPatience: number;
}

/**
 * Categorization engine configuration
 */
export interface CategorizationEngineConfig {
  /** ML model configuration */
  ml: {
    /** Enable ML categorization */
    enabled: boolean;
    /** Model type */
    modelType: 'logistic_regression' | 'naive_bayes' | 'svm';
    /** Training configuration */
    training: ModelTrainingConfig;
    /** Auto-retrain on feedback */
    autoRetrainOnFeedback: boolean;
    /** Minimum feedback count before retrain */
    minFeedbackForRetrain: number;
    /** Model version */
    modelVersion: string;
  };
  /** Rule engine configuration */
  rules: {
    /** Enable rule-based categorization */
    enabled: boolean;
    /** Default rules path */
    defaultRulesPath?: string;
    /** Allow user-defined rules */
    allowUserDefinedRules: boolean;
    /** Maximum user rules per user */
    maxUserRulesPerUser: number;
  };
  /** Confidence scorer configuration */
  confidence: {
    /** Minimum confidence threshold */
    minThreshold: number;
    /** Fallback category ID */
    fallbackCategoryId: string;
    /** Enable confidence calibration */
    enableCalibration: boolean;
  };
  /** Pattern analyzer configuration */
  patterns: {
    /** Enable pattern analysis */
    enabled: boolean;
    /** Minimum data points for analysis */
    minDataPoints: number;
    /** Anomaly detection sensitivity */
    anomalySensitivity: number;
    /** Trend analysis window (days) */
    trendWindowDays: number;
    /** Prediction horizon (days) */
    predictionHorizonDays: number;
    /** Budget variance thresholds */
    budgetThresholds: {
      /** Warning threshold percentage */
      warningPercent: number;
      /** Critical threshold percentage */
      criticalPercent: number;
    };
  };
  /** Feedback configuration */
  feedback: {
    /** Enable feedback collection */
    enabled: boolean;
    /** Store feedback history */
    storeHistory: boolean;
    /** Maximum feedback age (days) */
    maxFeedbackAgeDays: number;
  };
}

/**
 * Default categorization engine configuration
 */
export const DEFAULT_CATEGORIZATION_ENGINE_CONFIG: CategorizationEngineConfig = {
  ml: {
    enabled: true,
    modelType: 'logistic_regression',
    training: {
      learningRate: 0.01,
      epochs: 100,
      batchSize: 32,
      regularization: 0.001,
      minSamplesPerCategory: 5,
      validationSplit: 0.2,
      earlyStoppingPatience: 10
    },
    autoRetrainOnFeedback: true,
    minFeedbackForRetrain: 10,
    modelVersion: '1.0.0'
  },
  rules: {
    enabled: true,
    allowUserDefinedRules: true,
    maxUserRulesPerUser: 50
  },
  confidence: {
    minThreshold: 0.5,
    fallbackCategoryId: 'uncategorized',
    enableCalibration: true
  },
  patterns: {
    enabled: true,
    minDataPoints: 10,
    anomalySensitivity: 0.8,
    trendWindowDays: 90,
    predictionHorizonDays: 30,
    budgetThresholds: {
      warningPercent: 80,
      criticalPercent: 100
    }
  },
  feedback: {
    enabled: true,
    storeHistory: true,
    maxFeedbackAgeDays: 365
  }
};
