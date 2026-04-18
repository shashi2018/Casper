/**
 * Casper Spending Pattern Analysis Model
 * 
 * Main entry point for the spending pattern analysis system.
 * Re-exports all modules for convenient imports.
 * 
 * @module @casper/ml/models/spending
 * 
 * @example
 * ```typescript
 * import { 
 *   SpendingPatternAnalysisService,
 *   SpendingModelType,
 *   TimeGranularity,
 *   createSpendingPatternAnalysisService
 * } from '@casper/ml/models/spending';
 * 
 * const service = createSpendingPatternAnalysisService();
 * 
 * const result = await service.analyzeSpending({
 *   userId: 'user-123',
 *   categoryIds: [],
 *   startDate: new Date('2024-01-01'),
 *   endDate: new Date('2024-12-31'),
 *   granularity: TimeGranularity.DAILY,
 *   analysisTypes: [
 *     SpendingModelType.TREND_ANALYSIS,
 *     SpendingModelType.ANOMALY_DETECTION,
 *     SpendingModelType.PREDICTIVE_FORECASTING,
 *     SpendingModelType.BUDGET_RECOMMENDATION,
 *     SpendingModelType.INSIGHTS_GENERATION
 *   ],
 *   includeAnomalyDetection: true,
 *   includePredictions: true,
 *   includeRecommendations: true,
 *   includeInsights: true
 * });
 * ```
 */

// Types
export {
  SpendingModelType,
  TimeGranularity,
  SeasonalPatternType,
  AnomalyDetectionMethod,
  AnomalySeverity,
  TrendDirection,
  InsightType,
  SpendingVelocity,
  TimeSeriesAnalysisResult,
  SeasonalPattern,
  TimeSeriesStatistics,
  EnhancedAnomalyResult,
  PredictiveForecastResult,
  ForecastDataPoint,
  BudgetRecommendation,
  BudgetOptimizationPlan,
  PriorityAction,
  PersonalizedInsight,
  SpendingAnalysisRequest,
  SpendingAnalysisResponse,
  SpendingModelConfig,
  DEFAULT_SPENDING_MODEL_CONFIG,
  SpendingTrainingData,
  SpendingTransaction,
  HistoricalBudget,
  CategoryMetadata,
  SpendingModelMetrics,
  // Re-exported from categorization types
  SpendingPattern,
  SpendingAnalysisSummary,
  AnomalyDetectionResult,
  TrendAnalysisResult,
  PredictiveSpendingInsight,
  TimeSeriesDataPoint,
  BudgetVarianceResult
} from './types';

// Configuration
export {
  buildSpendingModelConfig,
  validateSpendingModelConfig,
  createConservativePreset,
  createAggressivePreset,
  createBalancedPreset
} from './config';

// Time Series Analysis
export {
  TimeSeriesAnalysisService,
  createTimeSeriesAnalysisService
} from './time-series';

// Anomaly Detection
export {
  AnomalyDetectionService,
  createAnomalyDetectionService,
  AnomalyDetectionConfig
} from './anomaly-detection';

// Predictive Forecasting
export {
  PredictiveForecastingService,
  createPredictiveForecastingService,
  ForecastingConfig
} from './predictive-forecasting';

// Budget Recommendation
export {
  BudgetRecommendationService,
  createBudgetRecommendationService,
  BudgetRecommendationConfig
} from './budget-recommendation';

// Insights Generation
export {
  InsightsGenerationService,
  createInsightsGenerationService,
  InsightsConfig
} from './insights-generation';

// Main service
export {
  SpendingPatternAnalysisService,
  createSpendingPatternAnalysisService
} from './service';
