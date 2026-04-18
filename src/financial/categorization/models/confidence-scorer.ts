/**
 * Casper Transaction Categorization Engine - Confidence Scorer
 * 
 * Confidence scoring and calibration for transaction categorizations.
 * Provides confidence levels and alternative category suggestions.
 * 
 * @module @casper/financial/categorization/models/confidence-scorer
 */

import {
  CategorizationResult,
  MLCategorizationResult,
  RuleEngineResult,
  ConfidenceLevel,
  TransactionCategory
} from '../types';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Confidence scorer configuration
 */
export interface ConfidenceScorerConfig {
  /** Minimum confidence threshold for auto-categorization */
  minConfidenceThreshold: number;
  /** Fallback category ID for low confidence */
  fallbackCategoryId: string;
  /** Enable confidence calibration */
  enableCalibration: boolean;
  /** Calibration temperature (for softmax scaling) */
  calibrationTemperature: number;
  /** Weight for ML confidence */
  mlConfidenceWeight: number;
  /** Weight for rule confidence */
  ruleConfidenceWeight: number;
  /** Weight for category match strength */
  categoryMatchWeight: number;
}

/**
 * Default confidence scorer configuration
 */
export const DEFAULT_CONFIDENCE_SCORER_CONFIG: ConfidenceScorerConfig = {
  minConfidenceThreshold: 0.5,
  fallbackCategoryId: 'uncategorized',
  enableCalibration: true,
  calibrationTemperature: 1.5,
  mlConfidenceWeight: 0.6,
  ruleConfidenceWeight: 0.3,
  categoryMatchWeight: 0.1
};

/**
 * Confidence Scorer
 * 
 * Calculates and calibrates confidence scores for categorizations.
 * Combines ML model confidence with rule-based confidence and category match strength.
 */
export class ConfidenceScorer {
  private config: ConfidenceScorerConfig;
  private categories: Map<string, TransactionCategory>;
  private logger: ReturnType<typeof getLogger>;
  private confidenceHistory: number[] = [];

  /**
   * Create a new confidence scorer
   * 
   * @param config - Confidence scorer configuration
   */
  constructor(config: ConfidenceScorerConfig = DEFAULT_CONFIDENCE_SCORER_CONFIG) {
    this.config = config;
    this.categories = new Map();
    this.logger = getLogger();
  }

  /**
   * Set category lookup map
   * 
   * @param categories - Category map
   */
  setCategories(categories: Map<string, TransactionCategory>): void {
    this.categories = categories;
  }

  /**
   * Update configuration
   * 
   * @param config - Partial configuration
   */
  updateConfig(config: Partial<ConfidenceScorerConfig>): void {
    this.config = { ...this.config, ...config };
    this.logger.debug('Confidence scorer config updated', this.config);
  }

  /**
   * Get current configuration
   */
  getConfig(): ConfidenceScorerConfig {
    return { ...this.config };
  }

  /**
   * Calculate combined confidence score
   * 
   * @param mlResult - ML categorization result (if available)
   * @param ruleResult - Rule engine result (if available)
   * @param categoryId - Final category ID
   * @returns Combined confidence score (0-1)
   */
  calculateConfidence(
    mlResult: MLCategorizationResult | null,
    ruleResult: RuleEngineResult | null,
    categoryId: string
  ): number {
    let confidence = 0;

    if (ruleResult) {
      // Rule-based categorization has high confidence
      confidence = ruleResult.confidence * this.config.ruleConfidenceWeight;
    }

    if (mlResult) {
      // ML confidence with calibration
      let mlConfidence = mlResult.confidence;
      if (this.config.enableCalibration) {
        mlConfidence = this.calibrateConfidence(mlConfidence);
      }
      confidence += mlConfidence * this.config.mlConfidenceWeight;
    }

    // Category match strength
    const categoryMatchStrength = this.calculateCategoryMatchStrength(categoryId, mlResult, ruleResult);
    confidence += categoryMatchStrength * this.config.categoryMatchWeight;

    // Normalize to 0-1
    const totalWeight = this.config.mlConfidenceWeight + this.config.ruleConfidenceWeight + this.config.categoryMatchWeight;
    confidence = Math.min(1, Math.max(0, confidence / totalWeight));

    return confidence;
  }

  /**
   * Calibrate raw ML confidence score
   * 
   * @param rawConfidence - Raw confidence from ML model
   * @returns Calibrated confidence
   */
  calibrateConfidence(rawConfidence: number): number {
    if (!this.config.enableCalibration) {
      return rawConfidence;
    }

    // Apply temperature scaling
    const temperature = this.config.calibrationTemperature;
    const scaled = Math.pow(rawConfidence, 1 / temperature);

    // Track for adaptive calibration
    this.confidenceHistory.push(scaled);
    if (this.confidenceHistory.length > 1000) {
      this.confidenceHistory = this.confidenceHistory.slice(-500);
    }

    return Math.min(1, Math.max(0, scaled));
  }

  /**
   * Calculate category match strength
   * 
   * @param categoryId - Category ID
   * @param mlResult - ML result
   * @param ruleResult - Rule result
   * @returns Match strength (0-1)
   */
  private calculateCategoryMatchStrength(
    categoryId: string,
    mlResult: MLCategorizationResult | null,
    ruleResult: RuleEngineResult | null
  ): number {
    // If ML result agrees with final category, boost confidence
    if (mlResult && mlResult.categoryId === categoryId) {
      return mlResult.confidence;
    }

    // If rule result agrees with final category, boost confidence
    if (ruleResult && ruleResult.categoryId === categoryId) {
      return 1.0;
    }

    // Check if category has strong keyword/merchant patterns
    const category = this.categories.get(categoryId);
    if (category) {
      const hasStrongPatterns = 
        (category.keywords && category.keywords.length > 5) ||
        (category.merchantPatterns && category.merchantPatterns.length > 5);
      return hasStrongPatterns ? 0.7 : 0.5;
    }

    return 0.3;
  }

  /**
   * Get confidence level from score
   * 
   * @param confidence - Confidence score (0-1)
   * @returns Confidence level
   */
  getConfidenceLevel(confidence: number): ConfidenceLevel {
    if (confidence >= 0.9) return ConfidenceLevel.VERY_HIGH;
    if (confidence >= 0.7) return ConfidenceLevel.HIGH;
    if (confidence >= 0.5) return ConfidenceLevel.MEDIUM;
    if (confidence >= 0.3) return ConfidenceLevel.LOW;
    return ConfidenceLevel.VERY_LOW;
  }

  /**
   * Check if confidence meets threshold
   * 
   * @param confidence - Confidence score
   * @returns True if confidence meets threshold
   */
  meetsThreshold(confidence: number): boolean {
    return confidence >= this.config.minConfidenceThreshold;
  }

  /**
   * Get alternative categories based on ML scores
   * 
   * @param mlResult - ML categorization result
   * @param maxAlternatives - Maximum alternatives to return
   * @param excludeCategoryId - Category ID to exclude
   * @returns Array of alternative categories
   */
  getAlternatives(
    mlResult: MLCategorizationResult | null,
    maxAlternatives: number = 3,
    excludeCategoryId?: string
  ): Array<{ categoryId: string; categoryName: string; confidence: number }> {
    if (!mlResult || !mlResult.allScores) {
      return [];
    }

    return mlResult.allScores
      .filter(score => score.categoryId !== excludeCategoryId)
      .slice(0, maxAlternatives)
      .map(score => ({
        categoryId: score.categoryId,
        categoryName: this.categories.get(score.categoryId)?.name || score.categoryId,
        confidence: score.score
      }));
  }

  /**
   * Build final categorization result
   * 
   * @param categoryId - Final category ID
   * @param mlResult - ML result
   * @param ruleResult - Rule result
   * @param method - Categorization method
   * @param includeAlternatives - Whether to include alternatives
   * @param maxAlternatives - Maximum alternatives
   * @returns Complete categorization result
   */
  buildResult(
    categoryId: string,
    mlResult: MLCategorizationResult | null,
    ruleResult: RuleEngineResult | null,
    method: 'ml' | 'rule' | 'fallback' | 'user_override',
    includeAlternatives: boolean = false,
    maxAlternatives: number = 3
  ): CategorizationResult {
    const confidence = this.calculateConfidence(mlResult, ruleResult, categoryId);
    const confidenceLevel = this.getConfidenceLevel(confidence);

    const result: CategorizationResult = {
      categoryId,
      categoryName: this.categories.get(categoryId)?.name || categoryId,
      confidence,
      confidenceLevel,
      method,
      mlResult: mlResult || undefined,
      ruleResult: ruleResult || undefined,
      categorizedAt: new Date()
    };

    if (includeAlternatives && mlResult) {
      result.alternatives = this.getAlternatives(mlResult, maxAlternatives, categoryId);
    }

    return result;
  }

  /**
   * Get fallback category ID
   */
  getFallbackCategoryId(): string {
    return this.config.fallbackCategoryId;
  }

  /**
   * Get confidence statistics
   */
  getStats(): {
    averageConfidence: number;
    highConfidenceCount: number;
    lowConfidenceCount: number;
    totalScored: number;
  } {
    if (this.confidenceHistory.length === 0) {
      return {
        averageConfidence: 0,
        highConfidenceCount: 0,
        lowConfidenceCount: 0,
        totalScored: 0
      };
    }

    const avg = this.confidenceHistory.reduce((a, b) => a + b, 0) / this.confidenceHistory.length;
    const highCount = this.confidenceHistory.filter(c => c >= 0.7).length;
    const lowCount = this.confidenceHistory.filter(c => c < 0.5).length;

    return {
      averageConfidence: avg,
      highConfidenceCount: highCount,
      lowConfidenceCount: lowCount,
      totalScored: this.confidenceHistory.length
    };
  }

  /**
   * Reset confidence history
   */
  resetHistory(): void {
    this.confidenceHistory = [];
    this.logger.info('Confidence history reset');
  }
}

/**
 * Create a new confidence scorer instance
 */
export function createConfidenceScorer(
  config?: ConfidenceScorerConfig
): ConfidenceScorer {
  return new ConfidenceScorer(config);
}
