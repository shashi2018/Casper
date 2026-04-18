/**
 * Casper Vertex AI ML Infrastructure
 * 
 * Main entry point for the Vertex AI ML infrastructure.
 * Re-exports all modules for convenient imports.
 * 
 * @module @casper/ml
 * 
 * @example
 * ```typescript
 * import { 
 *   MLService, 
 *   ModelType, 
 *   createMLService 
 * } from '@casper/ml';
 * 
 * const mlService = createMLService({
 *   enableAutoRetraining: true,
 *   enableABTesting: true,
 *   enableMonitoring: true
 * });
 * 
 * await mlService.initialize();
 * 
 * // Train a model
 * const result = await mlService.trainModel(ModelType.TRANSACTION_CATEGORIZATION);
 * 
 * // Make predictions
 * const prediction = await mlService.predict({
 *   endpointId: 'my-endpoint',
 *   instances: [{ amount: 50, merchant_name: 'starbucks' }],
 *   requestId: 'req-123'
 * });
 * ```
 */

// Types
export * from './types';

// Configuration
export * from './config';

// Feature Store
export * from './feature-store';

// Training Pipelines
export * from './pipelines';

// Model Deployment
export * from './deployment';

// A/B Testing
export * from './ab-testing';

// Monitoring (exclude types already exported from pipelines)
export {
  ModelMonitoringService,
  AlertHandler,
  MonitoringStatus,
  ModelMonitoringStatus,
  createModelMonitoringService,
  createEmailAlertHandler,
  createPubSubAlertHandler,
  createCloudMonitoringAlertHandler,
  createCompositeAlertHandler,
  DataDriftDetectionUtils,
  PerformanceMonitoringUtils
} from './monitoring';

// Services (high-level API)
export * from './services';

// Spending Pattern Analysis Model
export * from './models/spending';

// Investment Strategy Recommendations System
export {
  InvestmentStrategyService,
  InvestmentModelType,
  InvestmentTrendDirection,
  AssetClass,
  RiskTolerance,
  InvestmentGoalType,
  TechnicalIndicatorType,
  RebalancingTriggerType,
  ESGCategory,
  PortfolioHolding,
  PortfolioSummary,
  AssetAllocation,
  SectorAllocation,
  GeographicAllocation,
  PortfolioPerformance,
  BenchmarkPerformance,
  PerformanceAttribution,
  AssetClassContribution,
  MonthlyReturn,
  RiskAssessment,
  ValueAtRisk,
  CorrelationMatrix,
  RiskDecomposition,
  MarginalRiskContribution,
  ComponentRisk,
  StressTestResult,
  MarketShock,
  MonteCarloResults,
  SimulationPercentile,
  RiskToleranceProfile,
  RiskAssessmentFactor,
  RebalancingRecommendation,
  AllocationDrift,
  RecommendedTrade,
  TaxLotInfo,
  TaxImpactAnalysis,
  HarvestingOpportunity,
  CostBenefitAnalysis,
  MarketTrendAnalysis,
  TechnicalIndicatorResult,
  SupportResistanceLevels,
  MomentumIndicator,
  VolumeAnalysis,
  MarketSentiment,
  EconomicCorrelation,
  InvestmentStrategy,
  InvestmentGoal,
  TargetAllocation,
  InvestmentRecommendation,
  ExpectedStrategyMetrics,
  ESGPreferences,
  ImplementationStep,
  InvestmentAnalysisRequest,
  InvestmentAnalysisResponse,
  InvestmentModelConfig,
  DEFAULT_INVESTMENT_MODEL_CONFIG,
  buildInvestmentModelConfig,
  validateInvestmentModelConfig,
  createInvestmentConservativePreset,
  createInvestmentModeratePreset,
  createInvestmentAggressivePreset,
  PortfolioAnalyzerService,
  createPortfolioAnalyzerService,
  PortfolioAnalyzerConfig,
  RiskAssessorService,
  createRiskAssessorService,
  RiskAssessorConfig,
  RebalancerService,
  createRebalancerService,
  RebalancerConfig,
  RebalancerTargetAllocation,
  MarketAnalyzerService,
  createMarketAnalyzerService,
  MarketAnalyzerConfig,
  PriceDataPoint,
  StrategyGeneratorService,
  createStrategyGeneratorService,
  StrategyGeneratorConfig,
  UserProfile,
  createInvestmentStrategyService
} from './models/investment';

// Health-Aware Time Management Model (Sprint 2 Phase 5)
export {
  HealthAwareTimeService,
  createHealthAwareTimeService,
  CircadianOptimizer,
  createCircadianOptimizer,
  EnergyPredictor,
  createEnergyPredictor,
  ScheduleOptimizer,
  createScheduleOptimizer,
  CircadianPhase,
  EnergyLevel,
  TaskComplexity,
  OptimizationObjective,
  Chronotype,
  TaskType,
  HealthAwareTimeSlot,
  HealthAwareTask,
  OptimizedSchedule,
  ScheduledTimeSlot,
  SlotHealthMetrics,
  UnscheduledTask,
  ScheduleRecommendation,
  HealthWarning,
  CircadianProfile,
  HourlyEnergyCurve,
  EnergyPredictionRequest,
  EnergyPredictionResult,
  HourlyEnergyPrediction,
  EnergyFactor,
  EnergyConfidenceInterval,
  ScheduleOptimizationRequest,
  FixedScheduleEvent,
  HealthMetricsInput,
  HealthAwareTimeModelConfig,
  DEFAULT_HEALTH_AWARE_TIME_CONFIG,
  buildHealthAwareTimeModelConfig,
  validateHealthAwareTimeModelConfig
} from './models/health-aware-time';

// Cross-Domain Recommendation Engine (Sprint 2 Phase 5)
export {
  CrossDomainService,
  createCrossDomainService,
  CorrelationAnalyzer,
  createCorrelationAnalyzer,
  InsightGenerator,
  createInsightGenerator,
  RecommendationEngine,
  createRecommendationEngine,
  RecommendationModelType,
  RecommendationActionType,
  RecommendationUrgency,
  RecommendationImpact,
  CrossDomainCorrelation,
  CorrelationFactor,
  CrossDomainRecommendation,
  ActionStep,
  EvidenceItem,
  RiskItem,
  HolisticInsight,
  MetricChange,
  DomainHealthSummary,
  DomainMetric,
  DomainAlert,
  CrossDomainAnalysis,
  RecommendationRequest,
  RecommendationResponse,
  CrossDomainModelConfig,
  DEFAULT_CROSS_DOMAIN_CONFIG,
  buildCrossDomainModelConfig,
  validateCrossDomainModelConfig
} from './models/cross-domain';

// Predictive Analytics Engine (Sprint 2 Phase 5)
export {
  PredictiveService,
  createPredictiveService,
  LifeOutcomePredictor,
  createLifeOutcomePredictor,
  TrendAnalyzer,
  createTrendAnalyzer,
  RiskAssessor,
  createRiskAssessor,
  PredictionModelType,
  PredictionHorizon,
  TrendDirection as PredictiveTrendDirection,
  RiskLevel,
  RiskCategory,
  LifeOutcomePrediction,
  PredictedValue,
  ConfidenceInterval as PredictiveConfidenceInterval,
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
  DEFAULT_PREDICTIVE_CONFIG,
  buildPredictiveModelConfig,
  validatePredictiveModelConfig
} from './models/predictive';

// Real-Time Intelligence System (Sprint 2 Phase 5)
export {
  RealTimeService,
  createRealTimeService,
  StreamProcessor,
  createStreamProcessor,
  AlertGenerator,
  createAlertGenerator,
  PatternDetector,
  createPatternDetector,
  StreamStatus,
  AlertType as RealTimeAlertType,
  AlertSeverity as RealTimeAlertSeverity,
  PatternType,
  RealTimeEvent,
  StreamProcessingResult,
  StreamError,
  ProactiveAlert,
  DetectedPattern,
  PatternMetric,
  StreamProcessorConfig,
  AlertGeneratorConfig,
  AlertRule,
  PatternDetectorConfig,
  RealTimeModelConfig,
  DEFAULT_REAL_TIME_CONFIG,
  DEFAULT_STREAM_CONFIG,
  DEFAULT_ALERT_CONFIG,
  DEFAULT_PATTERN_CONFIG,
  buildRealTimeModelConfig,
  validateRealTimeModelConfig
} from './models/real-time';

// ML Pipeline Integration (Sprint 2 Phase 5)
export {
  PipelineOrchestrator,
  createPipelineOrchestrator,
  InferenceEngine,
  createInferenceEngine,
  ModelRegistry,
  createModelRegistry,
  ModelStatus as PipelineModelStatus,
  MLModelType,
  InferenceRequest,
  InferenceResponse,
  InferenceError,
  ModelMetadata,
  ModelRegistryEntry,
  ModelPerformanceMetrics,
  PipelineOrchestrationRequest,
  PipelineOrchestrationResult,
  CombinedInsight,
  MLPipelineConfig,
  DEFAULT_ML_PIPELINE_CONFIG,
  buildMLPipelineConfig,
  validateMLPipelineConfig
} from './pipeline';

// Utilities
export * from './utils';
