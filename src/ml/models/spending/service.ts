/**
 * Casper Spending Pattern Analysis Model - Main Service
 * 
 * Unified service that orchestrates all spending pattern analysis
 * components including time series analysis, anomaly detection,
 * predictive forecasting, budget recommendations, and insights.
 * 
 * @module @casper/ml/models/spending/service
 */

import {
  SpendingModelType,
  SpendingAnalysisRequest,
  SpendingAnalysisResponse,
  SpendingModelConfig,
  SpendingTransaction,
  TimeGranularity
} from './types';
import {
  buildSpendingModelConfig,
  validateSpendingModelConfig
} from './config';
import {
  TimeSeriesAnalysisService,
  createTimeSeriesAnalysisService
} from './time-series';
import {
  AnomalyDetectionService,
  createAnomalyDetectionService,
  AnomalyDetectionConfig
} from './anomaly-detection';
import {
  PredictiveForecastingService,
  createPredictiveForecastingService,
  ForecastingConfig
} from './predictive-forecasting';
import {
  BudgetRecommendationService,
  createBudgetRecommendationService,
  BudgetRecommendationConfig
} from './budget-recommendation';
import {
  InsightsGenerationService,
  createInsightsGenerationService,
  InsightsConfig
} from './insights-generation';
import { getLogger } from '../../../bot/utils/logger';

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
 * Spending Pattern Analysis Service
 * 
 * Main service that orchestrates all spending pattern analysis
 * components for comprehensive financial analysis.
 */
export class SpendingPatternAnalysisService {
  private config: SpendingModelConfig;
  private logger: ServiceLogger;
  
  // Component services
  private timeSeriesService: TimeSeriesAnalysisService;
  private anomalyDetectionService: AnomalyDetectionService | null = null;
  private forecastingService: PredictiveForecastingService | null = null;
  private budgetRecommendationService: BudgetRecommendationService | null = null;
  private insightsService: InsightsGenerationService | null = null;

  constructor(config?: Partial<SpendingModelConfig>, logger?: ServiceLogger) {
    this.config = buildSpendingModelConfig(config);
    this.logger = logger || defaultLogger;

    // Validate configuration
    const errors = validateSpendingModelConfig(this.config);
    if (errors.length > 0) {
      this.logger.warn('Configuration validation warnings', { errors });
    }

    // Initialize component services
    this.timeSeriesService = createTimeSeriesAnalysisService(this.logger);

    if (this.config.anomalyDetection.enabled) {
      const anomalyConfig: AnomalyDetectionConfig = {
        methods: this.config.anomalyDetection.methods,
        sensitivity: this.config.anomalyDetection.sensitivity,
        zScoreThreshold: this.config.anomalyDetection.zScoreThreshold,
        iqrMultiplier: this.config.anomalyDetection.iqrMultiplier,
        minTransactions: this.config.anomalyDetection.minTransactions,
        severityThresholds: this.config.anomalyDetection.severityThresholds
      };
      this.anomalyDetectionService = createAnomalyDetectionService(anomalyConfig, this.logger);
    }

    if (this.config.predictiveModeling.enabled) {
      const forecastConfig: ForecastingConfig = {
        defaultHorizonDays: this.config.predictiveModeling.defaultHorizonDays,
        confidenceLevels: this.config.predictiveModeling.confidenceLevels,
        modelType: this.config.predictiveModeling.modelType,
        minHistoricalDataDays: this.config.predictiveModeling.minHistoricalDataDays,
        seasonalPeriods: this.config.predictiveModeling.seasonalPeriods,
        smoothingFactor: 0.3
      };
      this.forecastingService = createPredictiveForecastingService(forecastConfig, this.logger);
    }

    if (this.config.budgetRecommendation.enabled) {
      const budgetConfig: BudgetRecommendationConfig = {
        riskTolerance: this.config.budgetRecommendation.riskTolerance,
        minConfidence: this.config.budgetRecommendation.minConfidence,
        considerSeasonality: this.config.budgetRecommendation.considerSeasonality,
        bufferPercentage: this.config.budgetRecommendation.bufferPercentage,
        budgetPeriod: 'monthly'
      };
      this.budgetRecommendationService = createBudgetRecommendationService(budgetConfig, this.logger);
    }

    if (this.config.insightsGeneration.enabled) {
      const insightsConfig: InsightsConfig = {
        maxInsights: this.config.insightsGeneration.maxInsights,
        minRelevanceScore: this.config.insightsGeneration.minRelevanceScore,
        insightTypes: this.config.insightsGeneration.insightTypes,
        personalizationFactors: this.config.insightsGeneration.personalizationFactors
      };
      this.insightsService = createInsightsGenerationService(insightsConfig, this.logger);
    }
  }

  /**
   * Analyze spending patterns
   * 
   * @param request - Analysis request
   * @param transactions - Transaction data
   * @param categoryMetadata - Category metadata
   * @returns Analysis response with all requested components
   */
  async analyzeSpending(
    request: SpendingAnalysisRequest,
    transactions: SpendingTransaction[],
    categoryMetadata: Record<string, { name: string; type?: string }>
  ): Promise<SpendingAnalysisResponse> {
    const startTime = Date.now();
    this.logger.info('Starting spending analysis', { 
      userId: request.userId, 
      analysisTypes: request.analysisTypes 
    });

    // Filter transactions by category if specified
    const filteredTransactions = request.categoryIds && request.categoryIds.length > 0
      ? transactions.filter(t => request.categoryIds!.includes(t.categoryId))
      : transactions;

    // Get unique categories
    const categoryIds = [...new Set(filteredTransactions.map(t => t.categoryId))];

    // Time series analysis
    const timeSeriesResults = this.config.timeSeries.enabled
      ? this.runTimeSeriesAnalysis(filteredTransactions, categoryIds, categoryMetadata, request.granularity)
      : [];

    // Anomaly detection
    const anomalyResults = request.includeAnomalyDetection && this.anomalyDetectionService
      ? this.anomalyDetectionService.detectAnomalies(filteredTransactions, categoryMetadata)
      : [];

    // Predictive forecasting
    const forecastResults = request.includePredictions && this.forecastingService
      ? this.runForecasting(filteredTransactions, categoryIds, categoryMetadata, request.predictionHorizonDays)
      : [];

    // Budget recommendations
    const budgetRecommendations = request.includeRecommendations && this.budgetRecommendationService
      ? this.budgetRecommendationService.generateRecommendations(filteredTransactions, categoryMetadata)
      : [];

    // Generate optimization plan
    const optimizationPlan = request.includeRecommendations && this.budgetRecommendationService && budgetRecommendations.length > 0
      ? this.budgetRecommendationService.generateOptimizationPlan(request.userId, budgetRecommendations)
      : undefined;

    // Generate insights
    const insights = request.includeInsights && this.insightsService
      ? this.insightsService.generateInsights(
          filteredTransactions,
          timeSeriesResults,
          anomalyResults,
          forecastResults,
          budgetRecommendations,
          categoryMetadata
        )
      : [];

    // Build summary
    const summary = this.buildSummary(
      request.userId,
      filteredTransactions,
      categoryIds,
      categoryMetadata,
      timeSeriesResults,
      anomalyResults,
      budgetRecommendations
    );

    const analysisDuration = Date.now() - startTime;

    const response: SpendingAnalysisResponse = {
      userId: request.userId,
      summary,
      timeSeriesResults,
      anomalyResults,
      forecastResults,
      budgetRecommendations,
      optimizationPlan,
      insights,
      metadata: {
        analysisDurationMs: analysisDuration,
        dataPointsAnalyzed: filteredTransactions.length,
        modelsUsed: this.getModelsUsed(request),
        analyzedAt: new Date()
      }
    };

    this.logger.info('Spending analysis completed', { 
      duration: analysisDuration,
      insightsGenerated: insights.length
    });

    return response;
  }

  /**
   * Run time series analysis for all categories
   */
  private runTimeSeriesAnalysis(
    transactions: SpendingTransaction[],
    categoryIds: string[],
    categoryMetadata: Record<string, { name: string }>,
    granularity: TimeGranularity
  ) {
    const results = [];
    
    for (const categoryId of categoryIds) {
      const categoryName = categoryMetadata[categoryId]?.name || categoryId;
      const result = this.timeSeriesService.analyze(
        categoryId,
        categoryName,
        transactions,
        granularity
      );
      if (result) {
        results.push(result);
      }
    }

    return results;
  }

  /**
   * Run forecasting for all categories
   */
  private runForecasting(
    transactions: SpendingTransaction[],
    categoryIds: string[],
    categoryMetadata: Record<string, { name: string }>,
    horizonDays?: number
  ) {
    if (!this.forecastingService) return [];

    const results = [];
    
    for (const categoryId of categoryIds) {
      const categoryName = categoryMetadata[categoryId]?.name || categoryId;
      const categoryTransactions = transactions.filter(t => t.categoryId === categoryId);
      
      const result = this.forecastingService.forecast(
        categoryId,
        categoryName,
        categoryTransactions,
        horizonDays
      );
      if (result) {
        results.push(result);
      }
    }

    return results;
  }

  /**
   * Build analysis summary
   */
  private buildSummary(
    userId: string,
    transactions: SpendingTransaction[],
    categoryIds: string[],
    categoryMetadata: Record<string, { name: string }>,
    timeSeriesResults: ReturnType<TimeSeriesAnalysisService['analyze']>[],
    anomalyResults: ReturnType<AnomalyDetectionService['detectAnomalies']>,
    budgetRecommendations: ReturnType<BudgetRecommendationService['generateRecommendations']>
  ) {
    const totalSpending = transactions.reduce((sum, t) => sum + Math.abs(t.amount), 0);
    
    const spendingByCategory = categoryIds.map(categoryId => {
      const categoryTransactions = transactions.filter(t => t.categoryId === categoryId);
      const amount = categoryTransactions.reduce((sum, t) => sum + Math.abs(t.amount), 0);
      return {
        categoryId,
        categoryName: categoryMetadata[categoryId]?.name || categoryId,
        amount,
        percentage: totalSpending !== 0 ? (amount / totalSpending) * 100 : 0,
        transactionCount: categoryTransactions.length,
        averageTransaction: categoryTransactions.length > 0 ? amount / categoryTransactions.length : 0
      };
    });

    const trends = timeSeriesResults
      .filter((result): result is NonNullable<typeof result> => result !== null)
      .map(result => ({
        categoryId: result.categoryId,
        categoryName: result.categoryName,
        trend: result.trend.direction as 'increasing' | 'decreasing' | 'stable',
        changePercent: result.trend.slope !== 0 ? (result.trend.slope / (result.statistics.mean || 1)) * 100 : 0,
        previousAmount: result.statistics.mean * 0.9,
        currentAmount: result.statistics.mean * 1.1
      }));

    const now = new Date();
    const startDate = new Date(now);
    startDate.setMonth(startDate.getMonth() - 1);

    return {
      userId,
      period: {
        start: startDate,
        end: now
      },
      totalSpending,
      spendingByCategory,
      trends,
      patterns: [],
      anomalies: anomalyResults.slice(0, 10),
      generatedAt: new Date()
    };
  }

  /**
   * Get list of models used based on request
   */
  private getModelsUsed(request: SpendingAnalysisRequest): string[] {
    const models: string[] = [];
    
    if (this.config.timeSeries.enabled) {
      models.push('time-series-analysis');
    }
    if (request.includeAnomalyDetection && this.anomalyDetectionService) {
      models.push('anomaly-detection');
    }
    if (request.includePredictions && this.forecastingService) {
      models.push('predictive-forecasting');
    }
    if (request.includeRecommendations && this.budgetRecommendationService) {
      models.push('budget-recommendation');
    }
    if (request.includeInsights && this.insightsService) {
      models.push('insights-generation');
    }

    return models;
  }

  /**
   * Get configuration
   */
  getConfig(): SpendingModelConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<SpendingModelConfig>): void {
    this.config = buildSpendingModelConfig(config);
    const errors = validateSpendingModelConfig(this.config);
    if (errors.length > 0) {
      this.logger.warn('Configuration validation warnings after update', { errors });
    }
  }
}

/**
 * Factory function to create SpendingPatternAnalysisService
 * 
 * @param config - Optional configuration overrides
 * @param logger - Optional logger instance
 * @returns SpendingPatternAnalysisService instance
 */
export function createSpendingPatternAnalysisService(
  config?: Partial<SpendingModelConfig>,
  logger?: ServiceLogger
): SpendingPatternAnalysisService {
  return new SpendingPatternAnalysisService(config, logger);
}
