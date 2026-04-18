/**
 * Casper Investment Strategy Recommendations System
 *
 * Main entry point for the investment strategy system.
 * Re-exports all modules for convenient imports.
 *
 * @module @casper/ml/models/investment
 *
 * @example
 * ```typescript
 * import {
 *   InvestmentStrategyService,
 *   InvestmentModelType,
 *   RiskTolerance,
 *   AssetClass,
 *   createInvestmentStrategyService
 * } from '@casper/ml/models/investment';
 *
 * const service = createInvestmentStrategyService();
 *
 * const result = await service.analyzeInvestment({
 *   userId: 'user-123',
 *   portfolioId: 'portfolio-456',
 *   analysisTypes: [
 *     InvestmentModelType.PORTFOLIO_ANALYSIS,
 *     InvestmentModelType.RISK_ASSESSMENT,
 *     InvestmentModelType.REBALANCING,
 *     InvestmentModelType.MARKET_TREND,
 *     InvestmentModelType.STRATEGY_GENERATION
 *   ],
 *   includeRiskAssessment: true,
 *   includeRebalancing: true,
 *   includeMarketTrends: true,
 *   includeStrategy: true
 * }, holdings, userProfile);
 * ```
 */

// Types
export {
  InvestmentModelType,
  AssetClass,
  RiskTolerance,
  InvestmentGoalType,
  TrendDirection as InvestmentTrendDirection,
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
  DEFAULT_INVESTMENT_MODEL_CONFIG
} from './types';

// Configuration
export {
  buildInvestmentModelConfig,
  validateInvestmentModelConfig,
  createConservativePreset as createInvestmentConservativePreset,
  createModeratePreset as createInvestmentModeratePreset,
  createAggressivePreset as createInvestmentAggressivePreset
} from './config';

// Portfolio Analyzer
export {
  PortfolioAnalyzerService,
  createPortfolioAnalyzerService,
  PortfolioAnalyzerConfig
} from './portfolio-analyzer';

// Risk Assessor
export {
  RiskAssessorService,
  createRiskAssessorService,
  RiskAssessorConfig
} from './risk-assessor';

// Rebalancer
export {
  RebalancerService,
  createRebalancerService,
  RebalancerConfig,
  TargetAllocation as RebalancerTargetAllocation
} from './rebalancer';

// Market Analyzer
export {
  MarketAnalyzerService,
  createMarketAnalyzerService,
  MarketAnalyzerConfig,
  PriceDataPoint
} from './market-analyzer';

// Strategy Generator
export {
  StrategyGeneratorService,
  createStrategyGeneratorService,
  StrategyGeneratorConfig,
  UserProfile
} from './strategy-generator';

// Main Service
export {
  InvestmentStrategyService,
  createInvestmentStrategyService
} from './service';
