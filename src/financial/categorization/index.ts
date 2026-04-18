/**
 * Casper Transaction Categorization Engine
 * 
 * Intelligent transaction categorization system with:
 * - Machine learning model for automatic categorization
 * - Rule-based categorization for edge cases
 * - User feedback integration for model improvement
 * - Category management system with full CRUD
 * - Spending pattern analysis algorithms
 * 
 * @module @casper/financial/categorization
 */

// Types
export type {
  TransactionCategory,
  CategoryHierarchy,
  FeatureVector,
  CategoryWeights,
  MLCategorizationModel,
  MLCategorizationResult,
  CategorizationRule,
  RuleCondition,
  RuleEngineResult,
  CategorizationResult,
  CategorizationFeedback,
  FeedbackStatistics,
  SpendingPattern,
  SpendingAnalysisSummary,
  AnomalyDetectionResult,
  BudgetVarianceResult,
  TimeSeriesDataPoint,
  TrendAnalysisResult,
  PredictiveSpendingInsight,
  CategorizationRequest,
  CategoryMergeRequest,
  CategorySplitRequest,
  ModelTrainingConfig,
  CategorizationEngineConfig
} from './types';

// Re-export enums as values (not just types)
export { DefaultCategoryTemplate, ConfidenceLevel, CategoryOperation } from './types';

export { DEFAULT_CATEGORIZATION_ENGINE_CONFIG } from './config';

// Configuration
export {
  DEFAULT_PERSONAL_FINANCE_CATEGORIES,
  DEFAULT_CATEGORIZATION_RULES,
  getDefaultCategories,
  getDefaultRules,
  getDefaultEngineConfig,
  buildCategoryMap,
  buildRuleQueue
} from './config';

// Models
export {
  MLCategorizer,
  createMLCategorizer
} from './models/ml-categorizer';

export {
  RuleEngine,
  createRuleEngine
} from './models/rule-engine';

export {
  ConfidenceScorer,
  createConfidenceScorer,
  ConfidenceScorerConfig,
  DEFAULT_CONFIDENCE_SCORER_CONFIG
} from './models/confidence-scorer';

// Services
export {
  CategorizationService,
  createCategorizationService,
  CategorizationStats
} from './services/categorization-service';

export {
  CategoryManager,
  createCategoryManager,
  CategoryAuditLogEntry
} from './services/category-manager';

export {
  FeedbackCollector,
  createFeedbackCollector,
  FeedbackStorage
} from './services/feedback-collector';

export {
  PatternAnalyzer,
  createPatternAnalyzer,
  PatternAnalyzerConfig,
  DEFAULT_PATTERN_ANALYZER_CONFIG,
  CategoryBudget
} from './services/pattern-analyzer';

// Algorithms
export {
  analyzeSpendingPatterns,
  SpendingPatternOptions,
  DEFAULT_SPENDING_PATTERN_OPTIONS
} from './algorithms/spending-patterns';

export {
  analyzeTrends,
  TrendAnalysisOptions,
  DEFAULT_TREND_ANALYSIS_OPTIONS,
  calculateMovingAverage,
  calculateEMA
} from './algorithms/trend-analysis';

export {
  detectAnomalies,
  detectPatternBreaks,
  AnomalyDetectionOptions,
  DEFAULT_ANOMALY_DETECTION_OPTIONS
} from './algorithms/anomaly-detection';

// Utilities
export {
  normalizeText,
  cleanTransactionDescription,
  tokenize,
  extractNgrams,
  extractFeatures,
  buildVocabulary,
  calculateTermFrequency,
  calculateIDF,
  calculateTFIDF,
  extractMerchantName,
  matchesAnyPattern,
  calculateTextSimilarity,
  getWordFrequency
} from './utils/text-processor';

export {
  extractTransactionFeatures,
  flattenFeatureVector,
  getFeatureDimension,
  buildFeatureMatrix,
  normalizeFeatures,
  calculateFeatureStats,
  FeatureExtractorConfig,
  DEFAULT_FEATURE_EXTRACTOR_CONFIG
} from './utils/feature-extractor';

export {
  ValidationError,
  ValidationResult,
  validateCategory,
  validateRule,
  validateRuleCondition,
  validateCategorizationRequest,
  validateFeedback,
  validateCategoryMergeRequest,
  validateCategorySplitRequest,
  validateTrainingConfig,
  validateMLModel,
  validateCategoryHierarchy,
  throwIfInvalid
} from './utils/validation';

// Import for createCategorizationEngine
import { createCategorizationService } from './services/categorization-service';
import { createCategoryManager } from './services/category-manager';
import { createFeedbackCollector } from './services/feedback-collector';
import { createPatternAnalyzer } from './services/pattern-analyzer';
import type { CategorizationEngineConfig } from './types';

/**
 * Create a complete categorization engine
 *
 * @param config - Engine configuration
 * @returns Object containing all categorization services
 */
export function createCategorizationEngine(
  config?: CategorizationEngineConfig
) {
  const categorizationService = createCategorizationService(config);
  const categoryManager = createCategoryManager();
  const feedbackCollector = createFeedbackCollector({
    mlCategorizer: categorizationService.getMLCategorizer(),
    autoRetrainEnabled: config?.ml.autoRetrainOnFeedback,
    minFeedbackForRetrain: config?.ml.minFeedbackForRetrain
  });
  const patternAnalyzer = createPatternAnalyzer(config?.patterns ? {
    minDataPoints: config.patterns.minDataPoints,
    anomalySensitivity: config.patterns.anomalySensitivity,
    trendWindowDays: config.patterns.trendWindowDays,
    predictionHorizonDays: config.patterns.predictionHorizonDays,
    budgetThresholds: config.patterns.budgetThresholds
  } : undefined);

  return {
    categorization: categorizationService,
    categories: categoryManager,
    feedback: feedbackCollector,
    patterns: patternAnalyzer,
    ml: categorizationService.getMLCategorizer(),
    rules: categorizationService.getRuleEngine(),
    confidence: categorizationService.getConfidenceScorer()
  };
}

export default createCategorizationEngine;
