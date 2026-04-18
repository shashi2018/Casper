/**
 * Casper Predictive Analytics Engine
 *
 * Main entry point for the predictive analytics system.
 * Re-exports all modules for convenient imports.
 *
 * @module @casper/ml/models/predictive
 *
 * @example
 * ```typescript
 * import {
 *   PredictiveService,
 *   createPredictiveService,
 *   PredictionHorizon,
 *   RiskLevel,
 *   TrendDirection,
 *   DataDomain
 * } from '@casper/ml/models/predictive';
 *
 * const service = createPredictiveService();
 *
 * const result = service.runPredictiveAnalytics({
 *   userId: 'user-123',
 *   domains: [DataDomain.HEALTH, DataDomain.FINANCIAL],
 *   horizon: PredictionHorizon.MEDIUM_TERM,
 *   includeConfidenceIntervals: true,
 *   includeTrendAnalysis: true,
 *   includeRiskAssessment: true,
 *   historicalData: dataPoints
 * });
 * ```
 */

// Types
export {
  PredictionModelType,
  PredictionHorizon,
  TrendDirection,
  RiskLevel,
  RiskCategory,
  LifeOutcomePrediction,
  PredictedValue,
  ConfidenceInterval,
  PredictionFactor,
  TrendAnalysisResult,
  TrendAnomaly,
  ChangePoint,
  RiskAssessmentResult,
  RiskFactor,
  RiskMitigation,
  HistoricalRiskScore,
  PredictiveAnalyticsRequest,
  HistoricalDataPoint,
  PredictiveAnalyticsResponse,
  PredictiveModelConfig,
  DEFAULT_PREDICTIVE_CONFIG
} from './types';

// Configuration
export {
  buildPredictiveModelConfig,
  validatePredictiveModelConfig,
  createShortTermPreset as createPredictiveShortTermPreset,
  createLongTermPreset as createPredictiveLongTermPreset,
  createBalancedPreset as createPredictiveBalancedPreset
} from './config';

// Life Outcome Predictor
export {
  LifeOutcomePredictor,
  createLifeOutcomePredictor
} from './life-outcome-predictor';

// Trend Analyzer
export {
  TrendAnalyzer,
  createTrendAnalyzer
} from './trend-analyzer';

// Risk Assessor
export {
  RiskAssessor,
  createRiskAssessor
} from './risk-assessor';

// Main Service
export {
  PredictiveService,
  createPredictiveService
} from './service';
