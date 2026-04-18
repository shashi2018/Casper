/**
 * Casper Transaction Categorization Engine - Categorization Service
 * 
 * Main service that orchestrates ML categorization, rule-based categorization,
 * confidence scoring, and fallback handling.
 * 
 * @module @casper/financial/categorization/services/categorization-service
 */

import { PlaidTransaction } from '../../../integrations/plaid/types';
import {
  CategorizationResult,
  CategorizationRequest,
  CategorizationEngineConfig,
  TransactionCategory,
  MLCategorizationResult,
  RuleEngineResult,
  ConfidenceLevel,
  DEFAULT_CATEGORIZATION_ENGINE_CONFIG
} from '../types';
import { MLCategorizer, createMLCategorizer } from '../models/ml-categorizer';
import { RuleEngine, createRuleEngine } from '../models/rule-engine';
import { ConfidenceScorer, createConfidenceScorer } from '../models/confidence-scorer';
import { buildCategoryMap, buildRuleQueue, getDefaultRules } from '../config';
import { validateCategorizationRequest, throwIfInvalid } from '../utils/validation';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Categorization statistics
 */
export interface CategorizationStats {
  totalCategorized: number;
  mlCategorized: number;
  ruleCategorized: number;
  fallbackCategorized: number;
  userOverridden: number;
  averageConfidence: number;
  highConfidenceCount: number;
  lowConfidenceCount: number;
  categoryDistribution: Map<string, number>;
}

/**
 * Categorization Service
 * 
 * Main orchestrator for transaction categorization:
 * - Combines ML model and rule engine results
 * - Applies confidence scoring and thresholds
 * - Falls back to default category when needed
 * - Tracks categorization statistics
 */
export class CategorizationService {
  private mlCategorizer: MLCategorizer;
  private ruleEngine: RuleEngine;
  private confidenceScorer: ConfidenceScorer;
  private categories: Map<string, TransactionCategory>;
  private config: CategorizationEngineConfig;
  private stats: CategorizationStats;
  private logger: ReturnType<typeof getLogger>;

  /**
   * Create a new categorization service
   * 
   * @param config - Engine configuration
   */
  constructor(config: CategorizationEngineConfig = DEFAULT_CATEGORIZATION_ENGINE_CONFIG) {
    this.config = config;
    this.mlCategorizer = createMLCategorizer();
    this.ruleEngine = createRuleEngine();
    this.confidenceScorer = createConfidenceScorer({
      minConfidenceThreshold: config.confidence.minThreshold,
      fallbackCategoryId: config.confidence.fallbackCategoryId,
      enableCalibration: config.confidence.enableCalibration,
      calibrationTemperature: 1.5,
      mlConfidenceWeight: 0.6,
      ruleConfidenceWeight: 0.3,
      categoryMatchWeight: 0.1
    });
    this.categories = new Map();
    this.logger = getLogger();

    this.stats = {
      totalCategorized: 0,
      mlCategorized: 0,
      ruleCategorized: 0,
      fallbackCategorized: 0,
      userOverridden: 0,
      averageConfidence: 0,
      highConfidenceCount: 0,
      lowConfidenceCount: 0,
      categoryDistribution: new Map()
    };

    // Initialize with default rules
    const defaultRules = getDefaultRules();
    this.ruleEngine.addRules(buildRuleQueue(defaultRules));

    this.logger.info('Categorization service initialized', {
      mlEnabled: config.ml.enabled,
      rulesEnabled: config.rules.enabled,
      defaultRulesLoaded: defaultRules.length
    });
  }

  /**
   * Set categories for lookup
   * 
   * @param categories - Array of categories
   */
  setCategories(categories: TransactionCategory[]): void {
    this.categories = buildCategoryMap(categories);
    this.confidenceScorer.setCategories(this.categories);
    this.ruleEngine.setCategories(this.categories);
    this.logger.info('Categories set', { count: categories.length });
  }

  /**
   * Set the ML model
   * 
   * @param model - Pre-trained ML model
   */
  setMLModel(model: Parameters<MLCategorizer['loadModel']>[0]): void {
    this.mlCategorizer.loadModel(model);
    this.logger.info('ML model set', { version: model.version });
  }

  /**
   * Get the ML categorizer
   */
  getMLCategorizer(): MLCategorizer {
    return this.mlCategorizer;
  }

  /**
   * Get the rule engine
   */
  getRuleEngine(): RuleEngine {
    return this.ruleEngine;
  }

  /**
   * Get the confidence scorer
   */
  getConfidenceScorer(): ConfidenceScorer {
    return this.confidenceScorer;
  }

  /**
   * Categorize a single transaction
   * 
   * @param request - Categorization request
   * @returns Categorization result
   */
  async categorize(request: CategorizationRequest): Promise<CategorizationResult> {
    // Validate request
    const validation = validateCategorizationRequest(request);
    throwIfInvalid(validation, 'Categorization request validation');

    const { transaction, useML, useRules, includeAlternatives, maxAlternatives } = request;
    const minConfidence = request.minConfidence ?? this.config.confidence.minThreshold;

    this.logger.debug('Categorizing transaction', {
      transactionId: transaction.transaction_id,
      useML,
      useRules
    });

    let mlResult: MLCategorizationResult | null = null;
    let ruleResult: RuleEngineResult | null = null;
    let categoryId: string = '';
    let method: 'ml' | 'rule' | 'fallback' | 'user_override' = 'fallback';

    // Try rule-based categorization first (higher priority for specific patterns)
    if (useRules && this.config.rules.enabled) {
      ruleResult = this.ruleEngine.evaluate(transaction);
      if (ruleResult) {
        categoryId = ruleResult.categoryId;
        method = 'rule';
      }
    }

    // Try ML categorization if no rule matched
    if (!categoryId && useML && this.config.ml.enabled && this.mlCategorizer.isTrained()) {
      mlResult = this.mlCategorizer.categorize(transaction);
      if (mlResult && mlResult.confidence >= minConfidence) {
        categoryId = mlResult.categoryId;
        method = 'ml';
      }
    }

    // Fall back to uncategorized if no confident prediction
    if (!categoryId) {
      categoryId = this.confidenceScorer.getFallbackCategoryId();
      method = 'fallback';
    }

    // Build result with confidence scoring
    const result = this.confidenceScorer.buildResult(
      categoryId,
      mlResult,
      ruleResult,
      method,
      includeAlternatives,
      maxAlternatives
    );

    // Update statistics
    this.updateStats(result);

    this.logger.info('Transaction categorized', {
      transactionId: transaction.transaction_id,
      categoryId: result.categoryId,
      confidence: result.confidence,
      method: result.method
    });

    return result;
  }

  /**
   * Categorize multiple transactions in batch
   * 
   * @param transactions - Array of transactions
   * @param userId - User ID
   * @param options - Categorization options
   * @returns Array of categorization results
   */
  async categorizeBatch(
    transactions: PlaidTransaction[],
    userId: string,
    options: {
      useML?: boolean;
      useRules?: boolean;
      minConfidence?: number;
      includeAlternatives?: boolean;
      maxAlternatives?: number;
    } = {}
  ): Promise<CategorizationResult[]> {
    const results: CategorizationResult[] = [];

    for (const transaction of transactions) {
      const request: CategorizationRequest = {
        transaction,
        userId,
        useML: options.useML ?? true,
        useRules: options.useRules ?? true,
        minConfidence: options.minConfidence,
        includeAlternatives: options.includeAlternatives,
        maxAlternatives: options.maxAlternatives
      };

      const result = await this.categorize(request);
      results.push(result);
    }

    this.logger.info('Batch categorization completed', {
      transactionCount: transactions.length,
      resultsCount: results.length
    });

    return results;
  }

  /**
   * Apply user override to a categorization
   * 
   * @param transactionId - Transaction ID
   * @param newCategoryId - New category ID
   * @param userId - User ID
   * @returns Updated categorization result
   */
  applyUserOverride(
    transactionId: string,
    newCategoryId: string,
    userId: string
  ): CategorizationResult {
    const category = this.categories.get(newCategoryId);
    if (!category) {
      throw new Error(`Category "${newCategoryId}" not found`);
    }

    const result: CategorizationResult = {
      categoryId: newCategoryId,
      categoryName: category.name,
      confidence: 1.0,
      confidenceLevel: ConfidenceLevel.VERY_HIGH,
      method: 'user_override',
      categorizedAt: new Date()
    };

    this.stats.userOverridden++;
    this.updateCategoryDistribution(newCategoryId);

    this.logger.info('User override applied', {
      transactionId,
      userId,
      categoryId: newCategoryId
    });

    return result;
  }

  /**
   * Update statistics with new result
   */
  private updateStats(result: CategorizationResult): void {
    this.stats.totalCategorized++;

    switch (result.method) {
      case 'ml':
        this.stats.mlCategorized++;
        break;
      case 'rule':
        this.stats.ruleCategorized++;
        break;
      case 'fallback':
        this.stats.fallbackCategorized++;
        break;
      case 'user_override':
        this.stats.userOverridden++;
        break;
    }

    if (result.confidence >= 0.7) {
      this.stats.highConfidenceCount++;
    }
    if (result.confidence < 0.5) {
      this.stats.lowConfidenceCount++;
    }

    // Update running average
    const totalConfidence = this.stats.averageConfidence * (this.stats.totalCategorized - 1) + result.confidence;
    this.stats.averageConfidence = totalConfidence / this.stats.totalCategorized;

    this.updateCategoryDistribution(result.categoryId);
  }

  /**
   * Update category distribution
   */
  private updateCategoryDistribution(categoryId: string): void {
    const count = this.stats.categoryDistribution.get(categoryId) || 0;
    this.stats.categoryDistribution.set(categoryId, count + 1);
  }

  /**
   * Get categorization statistics
   */
  getStats(): CategorizationStats {
    return { ...this.stats, categoryDistribution: new Map(this.stats.categoryDistribution) };
  }

  /**
   * Reset statistics
   */
  resetStats(): void {
    this.stats = {
      totalCategorized: 0,
      mlCategorized: 0,
      ruleCategorized: 0,
      fallbackCategorized: 0,
      userOverridden: 0,
      averageConfidence: 0,
      highConfidenceCount: 0,
      lowConfidenceCount: 0,
      categoryDistribution: new Map()
    };
    this.logger.info('Categorization stats reset');
  }

  /**
   * Get configuration
   */
  getConfig(): CategorizationEngineConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   * 
   * @param config - Partial configuration
   */
  updateConfig(config: Partial<CategorizationEngineConfig>): void {
    this.config = { ...this.config, ...config };
    this.logger.info('Categorization service config updated');
  }
}

/**
 * Create a new categorization service
 */
export function createCategorizationService(
  config?: CategorizationEngineConfig
): CategorizationService {
  return new CategorizationService(config);
}
