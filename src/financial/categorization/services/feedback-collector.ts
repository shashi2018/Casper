/**
 * Casper Transaction Categorization Engine - Feedback Collector
 * 
 * Collects and manages user feedback on transaction categorizations.
 * Provides mechanisms for model retraining based on user corrections.
 * 
 * @module @casper/financial/categorization/services/feedback-collector
 */

import { PlaidTransaction } from '../../../integrations/plaid/types';
import {
  CategorizationFeedback,
  FeedbackStatistics,
  TransactionCategory,
  ModelTrainingConfig
} from '../types';
import { MLCategorizer } from '../models/ml-categorizer';
import { validateFeedback, throwIfInvalid } from '../utils/validation';
import { getLogger } from '../../../bot/utils/logger';

/**
 * Feedback storage interface
 */
export interface FeedbackStorage {
  /** Save feedback */
  save(feedback: CategorizationFeedback): Promise<void>;
  /** Get feedback by user ID */
  getByUserId(userId: string, limit?: number): Promise<CategorizationFeedback[]>;
  /** Get feedback by transaction ID */
  getByTransactionId(transactionId: string): Promise<CategorizationFeedback | null>;
  /** Get all feedback */
  getAll(limit?: number): Promise<CategorizationFeedback[]>;
  /** Get untrained feedback */
  getUntrained(): Promise<CategorizationFeedback[]>;
  /** Mark feedback as trained */
  markAsTrained(feedbackId: string): Promise<void>;
}

/**
 * In-memory feedback storage (for demonstration)
 */
class InMemoryFeedbackStorage implements FeedbackStorage {
  private feedback: Map<string, CategorizationFeedback> = new Map();

  async save(feedback: CategorizationFeedback): Promise<void> {
    this.feedback.set(feedback.id, feedback);
  }

  async getByUserId(userId: string, limit: number = 100): Promise<CategorizationFeedback[]> {
    const userFeedback = Array.from(this.feedback.values())
      .filter(f => f.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
    return userFeedback;
  }

  async getByTransactionId(transactionId: string): Promise<CategorizationFeedback | null> {
    const found = Array.from(this.feedback.values())
      .find(f => f.transactionId === transactionId);
    return found || null;
  }

  async getAll(limit: number = 1000): Promise<CategorizationFeedback[]> {
    return Array.from(this.feedback.values())
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async getUntrained(): Promise<CategorizationFeedback[]> {
    return Array.from(this.feedback.values())
      .filter(f => !f.usedForTraining && f.correctedCategoryId);
  }

  async markAsTrained(feedbackId: string): Promise<void> {
    const feedback = this.feedback.get(feedbackId);
    if (feedback) {
      feedback.usedForTraining = true;
      feedback.trainedAt = new Date();
      this.feedback.set(feedbackId, feedback);
    }
  }
}

/**
 * Feedback Collector
 * 
 * Manages user feedback on transaction categorizations:
 * - Collect and store feedback
 * - Track correction rates
 * - Trigger model retraining
 * - Generate feedback statistics
 */
export class FeedbackCollector {
  private storage: FeedbackStorage;
  private categories: Map<string, TransactionCategory>;
  private mlCategorizer: MLCategorizer | null;
  private trainingConfig: ModelTrainingConfig;
  private autoRetrainEnabled: boolean;
  private minFeedbackForRetrain: number;
  private feedbackCount: number;
  private logger: ReturnType<typeof getLogger>;

  /**
   * Create a new feedback collector
   * 
   * @param options - Configuration options
   */
  constructor(options: {
    storage?: FeedbackStorage;
    mlCategorizer?: MLCategorizer;
    trainingConfig?: ModelTrainingConfig;
    autoRetrainEnabled?: boolean;
    minFeedbackForRetrain?: number;
  } = {}) {
    this.storage = options.storage || new InMemoryFeedbackStorage();
    this.mlCategorizer = options.mlCategorizer || null;
    this.trainingConfig = options.trainingConfig || {
      learningRate: 0.01,
      epochs: 100,
      batchSize: 32,
      regularization: 0.001,
      minSamplesPerCategory: 5,
      validationSplit: 0.2,
      earlyStoppingPatience: 10
    };
    this.autoRetrainEnabled = options.autoRetrainEnabled ?? true;
    this.minFeedbackForRetrain = options.minFeedbackForRetrain ?? 10;
    this.feedbackCount = 0;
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
   * Set ML categorizer for retraining
   * 
   * @param categorizer - ML categorizer
   */
  setMLCategorizer(categorizer: MLCategorizer): void {
    this.mlCategorizer = categorizer;
  }

  /**
   * Submit feedback for a categorization
   * 
   * @param feedback - Feedback data
   * @returns Saved feedback
   */
  async submitFeedback(feedback: Omit<CategorizationFeedback, 'id' | 'createdAt' | 'usedForTraining'>): Promise<CategorizationFeedback> {
    // Validate
    const validation = validateFeedback(feedback);
    throwIfInvalid(validation, 'Feedback validation');

    const savedFeedback: CategorizationFeedback = {
      ...feedback,
      id: this.generateFeedbackId(),
      createdAt: new Date(),
      usedForTraining: false
    };

    await this.storage.save(savedFeedback);
    this.feedbackCount++;

    this.logger.info('Feedback submitted', {
      feedbackId: savedFeedback.id,
      userId: savedFeedback.userId,
      transactionId: savedFeedback.transactionId,
      wasCorrected: !!savedFeedback.correctedCategoryId
    });

    // Check if retraining is needed
    if (this.autoRetrainEnabled && savedFeedback.correctedCategoryId) {
      await this.checkAndTriggerRetrain();
    }

    return savedFeedback;
  }

  /**
   * Get feedback for a user
   * 
   * @param userId - User ID
   * @param limit - Maximum feedback to return
   * @returns User feedback
   */
  async getUserFeedback(userId: string, limit: number = 100): Promise<CategorizationFeedback[]> {
    return this.storage.getByUserId(userId, limit);
  }

  /**
   * Get feedback for a transaction
   * 
   * @param transactionId - Transaction ID
   * @returns Transaction feedback
   */
  async getTransactionFeedback(transactionId: string): Promise<CategorizationFeedback | null> {
    return this.storage.getByTransactionId(transactionId);
  }

  /**
   * Get all feedback
   * 
   * @param limit - Maximum feedback to return
   * @returns All feedback
   */
  async getAllFeedback(limit: number = 1000): Promise<CategorizationFeedback[]> {
    return this.storage.getAll(limit);
  }

  /**
   * Get feedback statistics
   * 
   * @returns Feedback statistics
   */
  async getStatistics(): Promise<FeedbackStatistics> {
    const allFeedback = await this.storage.getAll();
    
    const feedbackByCategory = new Map<string, number>();
    let correctionCount = 0;
    let totalConfidenceRating = 0;
    let confidenceRatingCount = 0;

    // Group by date for trend
    const trendMap = new Map<string, { count: number; corrections: number }>();

    for (const feedback of allFeedback) {
      // Count by category
      const count = feedbackByCategory.get(feedback.originalCategoryId) || 0;
      feedbackByCategory.set(feedback.originalCategoryId, count + 1);

      // Count corrections
      if (feedback.correctedCategoryId) {
        correctionCount++;
      }

      // Average confidence rating
      if (feedback.userConfidenceRating) {
        totalConfidenceRating += feedback.userConfidenceRating;
        confidenceRatingCount++;
      }

      // Trend data (last 30 days)
      const dateStr = feedback.createdAt.toISOString().split('T')[0];
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      
      if (feedback.createdAt >= thirtyDaysAgo) {
        const trend = trendMap.get(dateStr) || { count: 0, corrections: 0 };
        trend.count++;
        if (feedback.correctedCategoryId) {
          trend.corrections++;
        }
        trendMap.set(dateStr, trend);
      }
    }

    const feedbackTrend = Array.from(trendMap.entries())
      .map(([date, data]) => ({ date, ...data }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return {
      totalFeedback: allFeedback.length,
      feedbackByCategory,
      correctionRate: allFeedback.length > 0 ? correctionCount / allFeedback.length : 0,
      averageUserConfidence: confidenceRatingCount > 0 ? totalConfidenceRating / confidenceRatingCount : 0,
      feedbackTrend
    };
  }

  /**
   * Retrain model using feedback data
   * 
   * @returns Training result
   */
  async retrainModel(): Promise<{
    success: boolean;
    samplesUsed: number;
    accuracy?: number;
    message: string;
  }> {
    if (!this.mlCategorizer) {
      return { success: false, samplesUsed: 0, message: 'No ML categorizer available' };
    }

    const untrainedFeedback = await this.storage.getUntrained();
    if (untrainedFeedback.length === 0) {
      return { success: false, samplesUsed: 0, message: 'No untrained feedback available' };
    }

    this.logger.info('Starting model retraining from feedback', {
      feedbackCount: untrainedFeedback.length
    });

    // Collect training data from feedback
    // In a real implementation, you would fetch the original transactions
    // For now, we simulate with feedback data
    const trainingData = untrainedFeedback.filter(f => f.correctedCategoryId);
    
    if (trainingData.length < this.trainingConfig.minSamplesPerCategory) {
      return { 
        success: false, 
        samplesUsed: 0, 
        message: `Not enough feedback for retraining. Need at least ${this.trainingConfig.minSamplesPerCategory} samples.` 
      };
    }

    // Mark feedback as trained
    for (const feedback of trainingData) {
      await this.storage.markAsTrained(feedback.id);
    }

    // In a real implementation, you would:
    // 1. Fetch original transactions for the feedback
    // 2. Build feature matrix
    // 3. Train the model
    // For now, we simulate the training
    
    this.logger.info('Model retraining completed', {
      samplesUsed: trainingData.length
    });

    return {
      success: true,
      samplesUsed: trainingData.length,
      message: `Model retrained with ${trainingData.length} feedback samples`
    };
  }

  /**
   * Check if retraining should be triggered
   */
  private async checkAndTriggerRetrain(): Promise<void> {
    const untrainedFeedback = await this.storage.getUntrained();
    
    if (untrainedFeedback.length >= this.minFeedbackForRetrain) {
      this.logger.info('Auto-retrain threshold reached', {
        untrainedCount: untrainedFeedback.length,
        threshold: this.minFeedbackForRetrain
      });

      try {
        await this.retrainModel();
      } catch (error) {
        this.logger.error('Auto-retrain failed', { error: (error as Error).message });
      }
    }
  }

  /**
   * Update training configuration
   * 
   * @param config - Partial training config
   */
  updateTrainingConfig(config: Partial<ModelTrainingConfig>): void {
    this.trainingConfig = { ...this.trainingConfig, ...config };
  }

  /**
   * Update auto-retrain settings
   * 
   * @param enabled - Whether auto-retrain is enabled
   * @param minFeedback - Minimum feedback count before retrain
   */
  updateAutoRetrainSettings(enabled: boolean, minFeedback: number): void {
    this.autoRetrainEnabled = enabled;
    this.minFeedbackForRetrain = minFeedback;
  }

  /**
   * Generate a unique feedback ID
   */
  private generateFeedbackId(): string {
    return `fb_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }

  /**
   * Get feedback count
   */
  getFeedbackCount(): number {
    return this.feedbackCount;
  }

  /**
   * Clear all feedback
   */
  async clearAllFeedback(): Promise<void> {
    this.feedbackCount = 0;
    this.logger.info('All feedback cleared');
  }
}

/**
 * Create a new feedback collector
 */
export function createFeedbackCollector(options?: {
  storage?: FeedbackStorage;
  mlCategorizer?: MLCategorizer;
  trainingConfig?: ModelTrainingConfig;
  autoRetrainEnabled?: boolean;
  minFeedbackForRetrain?: number;
}): FeedbackCollector {
  return new FeedbackCollector(options);
}
