/**
 * Casper Investment Strategy Recommendations System - Main Service
 * 
 * Unified service that orchestrates all investment strategy components
 * including portfolio analysis, risk assessment, rebalancing,
 * market trend analysis, and personalized strategy generation.
 * 
 * @module @casper/ml/models/investment/service
 */

import {
  InvestmentModelType,
  InvestmentAnalysisRequest,
  InvestmentAnalysisResponse,
  InvestmentModelConfig,
  PortfolioHolding,
  PortfolioSummary,
  PortfolioPerformance,
  RiskAssessment,
  RebalancingRecommendation,
  MarketTrendAnalysis,
  InvestmentStrategy,
  RiskTolerance,
  RiskToleranceProfile,
  AssetClass
} from './types';
import {
  buildInvestmentModelConfig,
  validateInvestmentModelConfig
} from './config';
import {
  PortfolioAnalyzerService,
  createPortfolioAnalyzerService
} from './portfolio-analyzer';
import {
  RiskAssessorService,
  createRiskAssessorService,
  RiskAssessorConfig
} from './risk-assessor';
import {
  RebalancerService,
  createRebalancerService,
  RebalancerConfig,
  TargetAllocation
} from './rebalancer';
import {
  MarketAnalyzerService,
  createMarketAnalyzerService,
  MarketAnalyzerConfig,
  PriceDataPoint
} from './market-analyzer';
import {
  StrategyGeneratorService,
  createStrategyGeneratorService,
  StrategyGeneratorConfig,
  UserProfile
} from './strategy-generator';
import { getLogger } from '../../../bot/utils/logger';

const _logger = getLogger();

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
}

/**
 * Default logger implementation
 */
const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); }
};

/**
 * Vertex AI Integration interface
 * This interface represents the connection to Vertex AI infrastructure
 */
interface VertexAIIntegration {
  /** Predict using Vertex AI model */
  predict(modelId: string, input: Record<string, unknown>): Promise<Record<string, unknown>>;
  /** Get model metadata */
  getModelMetadata(modelId: string): Promise<Record<string, unknown>>;
  /** Log prediction for monitoring */
  logPrediction(data: Record<string, unknown>): Promise<void>;
}

/**
 * Default Vertex AI integration (stub - would be replaced with actual implementation)
 */
const defaultVertexAIIntegration: VertexAIIntegration = {
  predict: async (modelId: string, input: Record<string, unknown>) => {
    _logger.info(`[VertexAI] Predict called with model: ${modelId}`);
    return { prediction: 'default', confidence: 0.5 };
  },
  getModelMetadata: async (modelId: string) => {
    return { modelId, version: '1.0', status: 'active' };
  },
  logPrediction: async (data: Record<string, unknown>) => {
    _logger.info('[VertexAI] Prediction logged', data);
  }
};

/**
 * Dashboard Service interface for Financial Analytics Dashboard integration
 */
interface DashboardIntegration {
  /** Get portfolio data from dashboard service */
  getPortfolioData(userId: string): Promise<{ holdings: PortfolioHolding[]; cashBalance: number }>;
  /** Get price history for assets */
  getPriceHistory(assetIds: string[], days: number): Promise<Record<string, PriceDataPoint[]>>;
  /** Update dashboard with analysis results */
  updateAnalysisResults(userId: string, results: InvestmentAnalysisResponse): Promise<void>;
}

/**
 * Investment Strategy Service
 * 
 * Main service that orchestrates all investment strategy analysis
 * components for comprehensive investment recommendations.
 */
export class InvestmentStrategyService {
  private config: InvestmentModelConfig;
  private logger: ServiceLogger;
  private vertexAI: VertexAIIntegration;
  private dashboard: DashboardIntegration;
  
  // Component services
  private portfolioAnalyzer: PortfolioAnalyzerService;
  private riskAssessor: RiskAssessorService;
  private rebalancer: RebalancerService;
  private marketAnalyzer: MarketAnalyzerService;
  private strategyGenerator: StrategyGeneratorService;

  constructor(
    config?: Partial<InvestmentModelConfig>,
    logger?: ServiceLogger,
    vertexAI?: VertexAIIntegration,
    dashboard?: DashboardIntegration
  ) {
    this.config = buildInvestmentModelConfig(config);
    this.logger = logger || defaultLogger;
    this.vertexAI = vertexAI || defaultVertexAIIntegration;
    this.dashboard = dashboard || this.createDefaultDashboardIntegration();

    // Validate configuration
    const errors = validateInvestmentModelConfig(this.config);
    if (errors.length > 0) {
      this.logger.warn('Configuration validation warnings', { errors });
    }

    // Initialize component services
    this.portfolioAnalyzer = createPortfolioAnalyzerService({
      defaultBenchmark: this.config.portfolioAnalysis.defaultBenchmark,
      riskFreeRate: this.config.portfolioAnalysis.riskFreeRate,
      minDataPoints: this.config.portfolioAnalysis.minDataPoints,
      returnMethod: this.config.portfolioAnalysis.returnMethod
    }, this.logger);

    this.riskAssessor = createRiskAssessorService({
      varConfidenceLevels: this.config.riskAssessment.varConfidenceLevels,
      varTimeHorizon: this.config.riskAssessment.varTimeHorizon,
      monteCarloSimulations: this.config.riskAssessment.monteCarloSimulations,
      monteCarloHorizon: this.config.riskAssessment.monteCarloHorizon,
      stressTestScenarios: this.config.riskAssessment.stressTestScenarios,
      riskFreeRate: this.config.portfolioAnalysis.riskFreeRate
    }, this.logger);

    this.rebalancer = createRebalancerService({
      defaultDriftThreshold: this.config.rebalancing.defaultDriftThreshold,
      minTradeSize: this.config.rebalancing.minTradeSize,
      taxAware: this.config.rebalancing.taxAware
    }, this.logger);

    this.marketAnalyzer = createMarketAnalyzerService({
      indicators: this.config.marketTrend.indicators,
      lookbackPeriod: this.config.marketTrend.lookbackPeriod,
      includeSentiment: this.config.marketTrend.includeSentiment
    }, this.logger);

    this.strategyGenerator = createStrategyGeneratorService({
      maxRecommendations: this.config.strategyGeneration.maxRecommendations,
      minConfidenceThreshold: this.config.strategyGeneration.minConfidenceThreshold,
      includeESG: this.config.strategyGeneration.includeESG,
      defaultUniverse: this.config.strategyGeneration.defaultUniverse,
      riskFreeRate: this.config.portfolioAnalysis.riskFreeRate
    }, this.logger);
  }

  /**
   * Perform comprehensive investment analysis
   * 
   * @param request - Analysis request
   * @param holdings - Portfolio holdings
   * @param userProfile - User profile for strategy generation
   * @returns Complete investment analysis response
   */
  async analyzeInvestment(
    request: InvestmentAnalysisRequest,
    holdings: PortfolioHolding[],
    userProfile?: UserProfile
  ): Promise<InvestmentAnalysisResponse> {
    this.logger.info('Starting investment analysis', {
      userId: request.userId,
      portfolioId: request.portfolioId,
      analysisTypes: request.analysisTypes
    });

    // Calculate portfolio summary
    const cashBalance = userProfile?.currentPortfolioValue 
      ? userProfile.currentPortfolioValue - holdings.reduce((sum, h) => sum + h.marketValue, 0)
      : 0;
    const portfolioSummary = this.portfolioAnalyzer.calculatePortfolioSummary(holdings, cashBalance);

    // Initialize response
    const response: InvestmentAnalysisResponse = {
      userId: request.userId,
      portfolioId: request.portfolioId,
      portfolioSummary,
      healthScore: 50, // Default, will be calculated
      keyInsights: [],
      generatedAt: new Date()
    };

    // Portfolio Performance Analysis
    if (request.analysisTypes.includes(InvestmentModelType.PORTFOLIO_ANALYSIS) && this.config.portfolioAnalysis.enabled) {
      response.portfolioPerformance = await this.analyzePortfolioPerformance(
        request.portfolioId,
        holdings,
        request.period
      );
    }

    // Risk Assessment
    if (request.includeRiskAssessment && this.config.riskAssessment.enabled) {
      response.riskAssessment = await this.assessPortfolioRisk(
        request.portfolioId,
        holdings,
        portfolioSummary.totalValue
      );
    }

    // Rebalancing Recommendations
    if (request.includeRebalancing && this.config.rebalancing.enabled && userProfile) {
      response.rebalancingRecommendations = await this.generateRebalancingRecommendations(
        request.portfolioId,
        holdings,
        userProfile
      );
    }

    // Market Trend Analysis
    if (request.includeMarketTrends && this.config.marketTrend.enabled) {
      response.marketTrends = await this.analyzeMarketTrends(holdings);
    }

    // Strategy Generation
    if (request.includeStrategy && this.config.strategyGeneration.enabled && userProfile) {
      response.strategyRecommendations = await this.generateStrategies(userProfile);
    }

    // Calculate health score and insights
    response.healthScore = this.calculateHealthScore(response);
    response.keyInsights = this.generateKeyInsights(response);

    // Log to Vertex AI for monitoring
    await this.vertexAI.logPrediction({
      userId: request.userId,
      portfolioId: request.portfolioId,
      analysisTypes: request.analysisTypes,
      healthScore: response.healthScore,
      timestamp: new Date().toISOString()
    });

    // Update dashboard if available
    try {
      await this.dashboard.updateAnalysisResults(request.userId, response);
    } catch (error) {
      this.logger.warn('Failed to update dashboard', { error });
    }

    return response;
  }

  /**
   * Analyze portfolio performance
   */
  private async analyzePortfolioPerformance(
    portfolioId: string,
    holdings: PortfolioHolding[],
    period?: { start: Date; end: Date }
  ): Promise<PortfolioPerformance> {
    // In a real implementation, this would fetch historical returns data
    // For now, we'll use simulated data
    const periodStart = period?.start || new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
    const periodEnd = period?.end || new Date();
    
    // Simulate monthly returns (would come from data source)
    const portfolioReturns = this.generateSimulatedReturns(12, 0.008, 0.04);
    const benchmarkReturns = this.generateSimulatedReturns(12, 0.007, 0.035);

    return this.portfolioAnalyzer.calculatePerformance(
      portfolioId,
      portfolioReturns,
      benchmarkReturns,
      periodStart,
      periodEnd
    );
  }

  /**
   * Assess portfolio risk
   */
  private async assessPortfolioRisk(
    portfolioId: string,
    holdings: PortfolioHolding[],
    portfolioValue: number
  ): Promise<RiskAssessment> {
    // Generate simulated asset returns (would come from historical data)
    const assetReturns = holdings.map(h => ({
      assetId: h.assetId,
      returns: this.generateSimulatedReturns(252, 0.0003, 0.015),
      mean: 0.0003,
      stdDev: 0.015
    }));

    return this.riskAssessor.assessRisk(
      portfolioId,
      holdings,
      assetReturns,
      portfolioValue
    );
  }

  /**
   * Generate rebalancing recommendations
   */
  private async generateRebalancingRecommendations(
    portfolioId: string,
    holdings: PortfolioHolding[],
    userProfile: UserProfile
  ): Promise<RebalancingRecommendation[]> {
    // Get target allocation from user profile or strategy
    const targetAllocations: TargetAllocation[] = userProfile.riskTolerance 
      ? this.getDefaultTargetAllocations(userProfile.riskTolerance)
      : [];

    const cashBalance = userProfile.currentPortfolioValue 
      ? userProfile.currentPortfolioValue - holdings.reduce((sum, h) => sum + h.marketValue, 0)
      : 0;

    const recommendation = this.rebalancer.analyzeAndRecommend(
      portfolioId,
      holdings,
      targetAllocations,
      cashBalance
    );

    return recommendation ? [recommendation] : [];
  }

  /**
   * Analyze market trends for holdings
   */
  private async analyzeMarketTrends(holdings: PortfolioHolding[]): Promise<MarketTrendAnalysis[]> {
    const analyses: MarketTrendAnalysis[] = [];

    for (const holding of holdings.slice(0, 10)) { // Limit to top 10 holdings
      // Simulate price data (would come from market data provider)
      const priceData = this.generateSimulatedPriceData(252);
      
      const analysis = this.marketAnalyzer.analyzeMarketTrends(
        holding.assetId,
        holding.assetName,
        priceData
      );
      analyses.push(analysis);
    }

    return analyses;
  }

  /**
   * Generate investment strategies
   */
  private async generateStrategies(userProfile: UserProfile): Promise<InvestmentStrategy[]> {
    const strategy = this.strategyGenerator.generateStrategy(userProfile);
    return [strategy];
  }

  /**
   * Calculate portfolio health score (0-100)
   */
  private calculateHealthScore(response: InvestmentAnalysisResponse): number {
    let score = 50; // Base score

    // Diversification score (0-20)
    const uniqueAssetClasses = new Set(response.portfolioSummary.assetAllocation.map(a => a.assetClass)).size;
    score += Math.min(20, uniqueAssetClasses * 3);

    // Risk-adjusted performance (0-15)
    if (response.portfolioPerformance) {
      const sharpeRatio = response.portfolioPerformance.sharpeRatio;
      score += Math.min(15, Math.max(0, (sharpeRatio + 1) * 7.5));
    }

    // Rebalancing status (0-10)
    if (response.rebalancingRecommendations && response.rebalancingRecommendations.length > 0) {
      const hasUrgent = response.rebalancingRecommendations.some(r => r.priority === 'urgent');
      score -= hasUrgent ? 10 : 5;
    } else {
      score += 10;
    }

    // Cash position (0-5)
    const cashPercent = response.portfolioSummary.cashPercentage;
    if (cashPercent >= 5 && cashPercent <= 20) {
      score += 5;
    } else if (cashPercent > 30) {
      score -= 3;
    }

    return Math.max(0, Math.min(100, Math.round(score)));
  }

  /**
   * Generate key insights from analysis
   */
  private generateKeyInsights(response: InvestmentAnalysisResponse): string[] {
    const insights: string[] = [];

    // Portfolio composition insights
    const topAllocation = response.portfolioSummary.assetAllocation
      .sort((a, b) => b.currentWeight - a.currentWeight)[0];
    if (topAllocation) {
      insights.push(`Your portfolio is heavily weighted in ${topAllocation.assetClass} at ${topAllocation.currentWeight.toFixed(1)}%`);
    }

    // Performance insights
    if (response.portfolioPerformance) {
      const perf = response.portfolioPerformance;
      if (perf.sharpeRatio > 1) {
        insights.push('Your portfolio shows strong risk-adjusted returns with a Sharpe ratio above 1');
      }
      if (perf.benchmark.excessReturn > 0) {
        insights.push(`Your portfolio outperformed the ${perf.benchmark.name} benchmark by ${perf.benchmark.excessReturn.toFixed(2)}%`);
      }
    }

    // Risk insights
    if (response.riskAssessment) {
      const varPercent = response.riskAssessment.varParametric.varPercent;
      insights.push(`At 95% confidence, your maximum daily loss is estimated at ${varPercent.toFixed(2)}% of portfolio value`);
    }

    // Rebalancing insights
    if (response.rebalancingRecommendations && response.rebalancingRecommendations.length > 0) {
      const rec = response.rebalancingRecommendations[0];
      insights.push(`Rebalancing recommended: ${rec.allocationDrift.filter(d => d.exceedsThreshold).length} asset classes exceed drift thresholds`);
    }

    return insights.slice(0, 5);
  }

  /**
   * Get default target allocations for risk tolerance
   */
  private getDefaultTargetAllocations(riskTolerance: RiskTolerance): TargetAllocation[] {
    switch (riskTolerance) {
      case RiskTolerance.CONSERVATIVE:
        return [
          { assetClass: AssetClass.CASH, targetPercent: 15 },
          { assetClass: AssetClass.GOVERNMENT_BOND, targetPercent: 35 },
          { assetClass: AssetClass.CORPORATE_BOND, targetPercent: 25 },
          { assetClass: AssetClass.DOMESTIC_EQUITY, targetPercent: 20 },
          { assetClass: AssetClass.INTERNATIONAL_EQUITY, targetPercent: 5 }
        ];
      case RiskTolerance.MODERATE:
        return [
          { assetClass: AssetClass.CASH, targetPercent: 10 },
          { assetClass: AssetClass.GOVERNMENT_BOND, targetPercent: 20 },
          { assetClass: AssetClass.CORPORATE_BOND, targetPercent: 15 },
          { assetClass: AssetClass.DOMESTIC_EQUITY, targetPercent: 35 },
          { assetClass: AssetClass.INTERNATIONAL_EQUITY, targetPercent: 20 }
        ];
      case RiskTolerance.GROWTH:
        return [
          { assetClass: AssetClass.CASH, targetPercent: 5 },
          { assetClass: AssetClass.GOVERNMENT_BOND, targetPercent: 10 },
          { assetClass: AssetClass.CORPORATE_BOND, targetPercent: 10 },
          { assetClass: AssetClass.DOMESTIC_EQUITY, targetPercent: 40 },
          { assetClass: AssetClass.INTERNATIONAL_EQUITY, targetPercent: 25 },
          { assetClass: AssetClass.EMERGING_EQUITY, targetPercent: 10 }
        ];
      case RiskTolerance.AGGRESSIVE:
        return [
          { assetClass: AssetClass.CASH, targetPercent: 2 },
          { assetClass: AssetClass.DOMESTIC_EQUITY, targetPercent: 40 },
          { assetClass: AssetClass.INTERNATIONAL_EQUITY, targetPercent: 25 },
          { assetClass: AssetClass.EMERGING_EQUITY, targetPercent: 18 },
          { assetClass: AssetClass.REAL_ESTATE, targetPercent: 8 },
          { assetClass: AssetClass.COMMODITIES, targetPercent: 5 },
          { assetClass: AssetClass.CRYPTO, targetPercent: 2 }
        ];
      default:
        return this.getDefaultTargetAllocations(RiskTolerance.MODERATE);
    }
  }

  /**
   * Generate simulated returns for testing
   */
  private generateSimulatedReturns(
    periods: number,
    mean: number,
    stdDev: number
  ): number[] {
    const returns: number[] = [];
    for (let i = 0; i < periods; i++) {
      // Box-Muller transform for normal distribution
      const u1 = Math.random();
      const u2 = Math.random();
      const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      returns.push(mean + z * stdDev);
    }
    return returns;
  }

  /**
   * Generate simulated price data for testing
   */
  private generateSimulatedPriceData(days: number): PriceDataPoint[] {
    const prices: PriceDataPoint[] = [];
    let price = 100;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    for (let i = 0; i < days; i++) {
      const dailyReturn = (Math.random() - 0.5) * 0.02;
      price *= (1 + dailyReturn);
      
      const date = new Date(startDate);
      date.setDate(date.getDate() + i);
      
      prices.push({
        date,
        open: price * (1 + (Math.random() - 0.5) * 0.005),
        high: price * (1 + Math.random() * 0.01),
        low: price * (1 - Math.random() * 0.01),
        close: price,
        volume: Math.floor(1000000 + Math.random() * 5000000)
      });
    }

    return prices;
  }

  /**
   * Create default dashboard integration
   */
  private createDefaultDashboardIntegration(): DashboardIntegration {
    return {
      getPortfolioData: async (userId: string) => {
        this.logger.info('Default getPortfolioData called', { userId });
        return { holdings: [], cashBalance: 0 };
      },
      getPriceHistory: async (assetIds: string[], days: number) => {
        this.logger.info('Default getPriceHistory called', { assetIds, days });
        return {};
      },
      updateAnalysisResults: async (userId: string, results: InvestmentAnalysisResponse) => {
        this.logger.info('Default updateAnalysisResults called', { userId, healthScore: results.healthScore });
      }
    };
  }
}

/**
 * Factory function to create InvestmentStrategyService
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @param vertexAI - Optional Vertex AI integration
 * @param dashboard - Optional dashboard integration
 * @returns InvestmentStrategyService instance
 */
export function createInvestmentStrategyService(
  config?: Partial<InvestmentModelConfig>,
  logger?: ServiceLogger,
  vertexAI?: VertexAIIntegration,
  dashboard?: DashboardIntegration
): InvestmentStrategyService {
  return new InvestmentStrategyService(config, logger, vertexAI, dashboard);
}
