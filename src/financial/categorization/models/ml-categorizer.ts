/**
 * Casper Transaction Categorization Engine - ML Categorizer
 * 
 * Machine learning model for automatic transaction categorization.
 * Implements logistic regression with TF-IDF features for text classification.
 * 
 * @module @casper/financial/categorization/models/ml-categorizer
 */

import { PlaidTransaction } from '../../../integrations/plaid/types';
import {
  MLCategorizationModel,
  MLCategorizationResult,
  CategoryWeights,
  FeatureVector,
  ConfidenceLevel,
  ModelTrainingConfig
} from '../types';
import {
  extractTransactionFeatures,
  flattenFeatureVector,
  buildFeatureMatrix,
  calculateFeatureStats,
  DEFAULT_FEATURE_EXTRACTOR_CONFIG,
  FeatureExtractorConfig
} from '../utils/feature-extractor';
import {
  tokenize,
  buildVocabulary,
  calculateIDF,
  extractFeatures
} from '../utils/text-processor';
import { getLogger } from '../../../bot/utils/logger';

/**
 * ML Categorizer
 * 
 * Implements a multi-class logistic regression model for transaction categorization.
 * Uses TF-IDF features from transaction text and additional numerical features.
 */
export class MLCategorizer {
  private model: MLCategorizationModel | null = null;
  private idfValues: number[] = [];
  private featureConfig: FeatureExtractorConfig;
  private logger: ReturnType<typeof getLogger>;

  /**
   * Create a new ML categorizer
   * 
   * @param featureConfig - Feature extraction configuration
   */
  constructor(featureConfig: FeatureExtractorConfig = DEFAULT_FEATURE_EXTRACTOR_CONFIG) {
    this.featureConfig = featureConfig;
    this.logger = getLogger();
  }

  /**
   * Initialize a new model with empty weights
   * 
   * @param categoryIds - List of category IDs
   * @param vocabulary - Feature vocabulary
   * @param idfValues - IDF values
   * @param modelType - Model type
   * @returns Initialized model
   */
  initializeModel(
    categoryIds: string[],
    vocabulary: Map<string, number>,
    idfValues: number[],
    modelType: 'logistic_regression' | 'naive_bayes' | 'svm' = 'logistic_regression',
    featureDimension?: number
  ): MLCategorizationModel {
    const categoryWeights = new Map<string, CategoryWeights>();
    const actualFeatureDimension = featureDimension ?? (vocabulary.size + 27);

    for (const categoryId of categoryIds) {
      categoryWeights.set(categoryId, {
        categoryId,
        weights: new Array(actualFeatureDimension).fill(0).map(() => (Math.random() - 0.5) * 0.01),
        bias: 0,
        trainingSamples: 0,
        lastUpdated: new Date()
      });
    }

    this.model = {
      version: '1.0.0',
      modelType,
      categoryWeights,
      featureVocabulary: vocabulary,
      idfValues: new Map([...vocabulary.entries()].map(([word, idx]) => [word, idfValues[idx] || 1])),
      trainingStats: {
        totalSamples: 0,
        samplesPerCategory: new Map(categoryIds.map(id => [id, 0])),
        accuracy: 0,
        lastTrainedAt: new Date()
      },
      metadata: {
        createdAt: new Date(),
        updatedAt: new Date(),
        trainedBy: 'ml-categorizer',
        trainingDataSource: 'user-feedback'
      }
    };

    this.idfValues = idfValues;

    this.logger.info('ML model initialized', {
      categoryCount: categoryIds.length,
      vocabularySize: vocabulary.size,
      featureDimension
    });

    return this.model;
  }

  /**
   * Load a pre-trained model
   * 
   * @param model - Pre-trained model
   */
  loadModel(model: MLCategorizationModel): void {
    this.model = model;
    this.idfValues = [...model.idfValues.values()];
    this.logger.info('ML model loaded', {
      version: model.version,
      categoryCount: model.categoryWeights.size,
      vocabularySize: model.featureVocabulary.size
    });
  }

  /**
   * Get the current model
   */
  getModel(): MLCategorizationModel | null {
    return this.model;
  }

  /**
   * Train the model on labeled transactions
   * 
   * @param transactions - Array of labeled transactions
   * @param labels - Array of category IDs (same length as transactions)
   * @param config - Training configuration
   * @returns Training accuracy
   */
  train(
    transactions: PlaidTransaction[],
    labels: string[],
    config: ModelTrainingConfig
  ): number {
    if (transactions.length === 0) {
      this.logger.warn('No training data provided');
      return 0;
    }

    if (transactions.length !== labels.length) {
      throw new Error('Transactions and labels must have the same length');
    }

    this.logger.info('Starting model training', {
      sampleCount: transactions.length,
      uniqueCategories: new Set(labels).size,
      config
    });

    // Build vocabulary from training data
    const texts = transactions.map(tx => 
      [tx.name, tx.original_description || '', tx.merchant_name || ''].filter(Boolean).join(' ')
    );
    const vocabulary = buildVocabulary(texts, 2);
    const idfValues = calculateIDF(
      transactions.map(tx => tokenize([tx.name, tx.original_description || ''].join(' '))),
      vocabulary
    );

    // Get unique categories
    const categoryIds = [...new Set(labels)];

    // Extract features first to determine actual feature dimension
    const featureVectors = buildFeatureMatrix(transactions, vocabulary, idfValues, this.featureConfig);
    const featureMatrix = featureVectors.map(flattenFeatureVector);
    const featureDimension = featureMatrix[0]?.length ?? vocabulary.size + 27;

    // Initialize model with the correct feature dimension
    this.initializeModel(categoryIds, vocabulary, idfValues, 'logistic_regression', featureDimension);

    if (!this.model) {
      throw new Error('Model initialization failed');
    }

    // Train using stochastic gradient descent
    const { learningRate, epochs, batchSize, regularization, earlyStoppingPatience, validationSplit } = config;
    
    // Split into train/validation
    const splitIndex = Math.floor(transactions.length * (1 - validationSplit));
    const trainFeatures = featureMatrix.slice(0, splitIndex);
    const trainLabels = labels.slice(0, splitIndex);
    const valFeatures = featureMatrix.slice(splitIndex);
    const valLabels = labels.slice(splitIndex);

    let bestAccuracy = 0;
    let patienceCounter = 0;

    for (let epoch = 0; epoch < epochs; epoch++) {
      // Shuffle training data
      const indices = Array.from({ length: trainFeatures.length }, (_, i) => i);
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }

      // Mini-batch SGD
      for (let batchStart = 0; batchStart < trainFeatures.length; batchStart += batchSize) {
        const batchEnd = Math.min(batchStart + batchSize, trainFeatures.length);
        const batchIndices = indices.slice(batchStart, batchEnd);

        for (const idx of batchIndices) {
          const features = trainFeatures[idx];
          const label = trainLabels[idx];

          // Forward pass
          const scores = this.computeScores(features);
          const probabilities = this.softmax(scores);

          // Compute gradients and update weights
          for (const [categoryId, weightData] of this.model.categoryWeights) {
            const target = categoryId === label ? 1 : 0;
            const predicted = probabilities.get(categoryId) || 0;
            const error = predicted - target;

            // Update weights with L2 regularization
            for (let i = 0; i < featureDimension; i++) {
              weightData.weights[i] -= learningRate * (error * features[i] + regularization * weightData.weights[i]);
            }
            weightData.bias -= learningRate * error;
          }
        }
      }

      // Update training stats
      this.model.trainingStats.totalSamples = transactions.length;
      for (const label of labels) {
        const count = this.model.trainingStats.samplesPerCategory.get(label) || 0;
        this.model.trainingStats.samplesPerCategory.set(label, count + 1);
      }

      // Validate
      if (valFeatures.length > 0) {
        const valAccuracy = this.evaluate(valFeatures, valLabels);
        
        if (valAccuracy > bestAccuracy) {
          bestAccuracy = valAccuracy;
          patienceCounter = 0;
        } else {
          patienceCounter++;
        }

        if (epoch % 10 === 0) {
          this.logger.debug(`Training epoch ${epoch}/${epochs}, validation accuracy: ${valAccuracy.toFixed(4)}`);
        }

        // Early stopping
        if (patienceCounter >= earlyStoppingPatience) {
          this.logger.info(`Early stopping at epoch ${epoch}, best accuracy: ${bestAccuracy.toFixed(4)}`);
          break;
        }
      }
    }

    // Final training accuracy
    const trainAccuracy = this.evaluate(trainFeatures, trainLabels);
    this.model.trainingStats.accuracy = trainAccuracy;
    this.model.trainingStats.lastTrainedAt = new Date();
    this.model.metadata.updatedAt = new Date();

    this.logger.info('Model training completed', {
      trainAccuracy: trainAccuracy.toFixed(4),
      bestValidationAccuracy: bestAccuracy.toFixed(4),
      epochsCompleted: Math.min(epochs, this.model.trainingStats.totalSamples)
    });

    return trainAccuracy;
  }

  /**
   * Categorize a single transaction
   * 
   * @param transaction - Transaction to categorize
   * @returns Categorization result
   */
  categorize(transaction: PlaidTransaction): MLCategorizationResult | null {
    if (!this.model) {
      this.logger.warn('No model available for categorization');
      return null;
    }

    const idfArray = this.idfValues.length > 0 
      ? this.idfValues 
      : [...this.model.idfValues.values()];

    // Extract features
    const featureVector = extractTransactionFeatures(
      transaction,
      this.model.featureVocabulary,
      idfArray,
      this.featureConfig
    );
    const features = flattenFeatureVector(featureVector);

    // Compute scores
    const scores = this.computeScores(features);
    const probabilities = this.softmax(scores);

    // Find best category
    let bestCategoryId = '';
    let bestScore = -Infinity;

    const allScores: Array<{ categoryId: string; score: number }> = [];

    for (const [categoryId, score] of scores) {
      const probability = probabilities.get(categoryId) || 0;
      allScores.push({ categoryId, score: probability });

      if (score > bestScore) {
        bestScore = score;
        bestCategoryId = categoryId;
      }
    }

    // Sort by score descending
    allScores.sort((a, b) => b.score - a.score);

    // Get top features
    const topFeatures = this.getTopFeatures(features, bestCategoryId, 5);

    const confidence = probabilities.get(bestCategoryId) || 0;

    return {
      categoryId: bestCategoryId,
      confidence,
      confidenceLevel: this.getConfidenceLevel(confidence),
      allScores,
      topFeatures,
      modelVersion: this.model.version
    };
  }

  /**
   * Compute raw scores for all categories
   */
  private computeScores(features: number[]): Map<string, number> {
    if (!this.model) {
      return new Map();
    }

    const scores = new Map<string, number>();

    for (const [categoryId, weightData] of this.model.categoryWeights) {
      let score = weightData.bias;
      for (let i = 0; i < features.length && i < weightData.weights.length; i++) {
        score += weightData.weights[i] * features[i];
      }
      scores.set(categoryId, score);
    }

    return scores;
  }

  /**
   * Apply softmax to convert scores to probabilities
   */
  private softmax(scores: Map<string, number>): Map<string, number> {
    const values = Array.from(scores.values());
    const maxScore = Math.max(...values);
    
    // Numerical stability: subtract max
    const expScores = new Map<string, number>();
    let sumExp = 0;

    for (const [categoryId, score] of scores) {
      const exp = Math.exp(score - maxScore);
      expScores.set(categoryId, exp);
      sumExp += exp;
    }

    const probabilities = new Map<string, number>();
    for (const [categoryId, exp] of expScores) {
      probabilities.set(categoryId, exp / sumExp);
    }

    return probabilities;
  }

  /**
   * Get top contributing features for a category
   */
  private getTopFeatures(
    features: number[],
    categoryId: string,
    topN: number
  ): Array<{ feature: string; weight: number }> {
    if (!this.model) {
      return [];
    }

    const weightData = this.model.categoryWeights.get(categoryId);
    if (!weightData) {
      return [];
    }

    const featureImportance: Array<{ feature: string; weight: number; index: number }> = [];

    for (let i = 0; i < Math.min(features.length, weightData.weights.length); i++) {
      const importance = Math.abs(weightData.weights[i] * features[i]);
      const word = [...this.model.featureVocabulary.entries()].find(([, idx]) => idx === i)?.[0];
      
      if (word && importance > 0) {
        featureImportance.push({
          feature: word,
          weight: weightData.weights[i] * features[i],
          index: i
        });
      }
    }

    // Sort by absolute weight and return top N
    featureImportance.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));
    return featureImportance.slice(0, topN).map(({ feature, weight }) => ({ feature, weight }));
  }

  /**
   * Evaluate model accuracy on a dataset
   */
  private evaluate(features: number[][], labels: string[]): number {
    if (features.length === 0) {
      return 0;
    }

    let correct = 0;

    for (let i = 0; i < features.length; i++) {
      const scores = this.computeScores(features[i]);
      let bestCategory = '';
      let bestScore = -Infinity;

      for (const [categoryId, score] of scores) {
        if (score > bestScore) {
          bestScore = score;
          bestCategory = categoryId;
        }
      }

      if (bestCategory === labels[i]) {
        correct++;
      }
    }

    return correct / features.length;
  }

  /**
   * Get confidence level from score
   */
  private getConfidenceLevel(confidence: number): ConfidenceLevel {
    if (confidence >= 0.9) return ConfidenceLevel.VERY_HIGH;
    if (confidence >= 0.7) return ConfidenceLevel.HIGH;
    if (confidence >= 0.5) return ConfidenceLevel.MEDIUM;
    if (confidence >= 0.3) return ConfidenceLevel.LOW;
    return ConfidenceLevel.VERY_LOW;
  }

  /**
   * Update model with new training data (incremental learning)
   * 
   * @param transactions - New transactions
   * @param labels - Corresponding labels
   * @param learningRate - Learning rate for update
   */
  update(
    transactions: PlaidTransaction[],
    labels: string[],
    learningRate: number = 0.001
  ): void {
    if (!this.model || transactions.length === 0) {
      return;
    }

    const idfArray = [...this.model.idfValues.values()];
    const featureVectors = buildFeatureMatrix(
      transactions,
      this.model.featureVocabulary,
      idfArray,
      this.featureConfig
    );
    const featureMatrix = featureVectors.map(flattenFeatureVector);
    const featureDimension = featureMatrix[0]?.length || 0;

    for (let i = 0; i < transactions.length; i++) {
      const features = featureMatrix[i];
      const label = labels[i];

      const scores = this.computeScores(features);
      const probabilities = this.softmax(scores);

      for (const [categoryId, weightData] of this.model.categoryWeights) {
        const target = categoryId === label ? 1 : 0;
        const predicted = probabilities.get(categoryId) || 0;
        const error = predicted - target;

        for (let j = 0; j < featureDimension && j < weightData.weights.length; j++) {
          weightData.weights[j] -= learningRate * error * features[j];
        }
        weightData.bias -= learningRate * error;
        weightData.trainingSamples++;
        weightData.lastUpdated = new Date();
      }
    }

    this.model.trainingStats.totalSamples += transactions.length;
    this.model.trainingStats.lastTrainedAt = new Date();
    this.model.metadata.updatedAt = new Date();

    this.logger.info('Model updated with new data', {
      newSamples: transactions.length,
      totalSamples: this.model.trainingStats.totalSamples
    });
  }

  /**
   * Retrain model from scratch with combined data
   * 
   * @param transactions - All transactions
   * @param labels - All labels
   * @param config - Training config
   */
  retrain(
    transactions: PlaidTransaction[],
    labels: string[],
    config: ModelTrainingConfig
  ): number {
    this.logger.info('Retraining model from scratch', {
      totalSamples: transactions.length
    });

    return this.train(transactions, labels, config);
  }

  /**
   * Export model for serialization
   */
  exportModel(): MLCategorizationModel | null {
    if (!this.model) {
      return null;
    }

    return {
      ...this.model,
      categoryWeights: new Map(this.model.categoryWeights),
      featureVocabulary: new Map(this.model.featureVocabulary),
      idfValues: new Map(this.model.idfValues),
      trainingStats: {
        ...this.model.trainingStats,
        samplesPerCategory: new Map(this.model.trainingStats.samplesPerCategory)
      }
    };
  }

  /**
   * Check if model is trained
   */
  isTrained(): boolean {
    return this.model !== null && this.model.trainingStats.totalSamples > 0;
  }

  /**
   * Get model statistics
   */
  getStats(): {
    totalSamples: number;
    samplesPerCategory: Map<string, number>;
    accuracy: number;
    vocabularySize: number;
    categoryCount: number;
  } | null {
    if (!this.model) {
      return null;
    }

    return {
      totalSamples: this.model.trainingStats.totalSamples,
      samplesPerCategory: this.model.trainingStats.samplesPerCategory,
      accuracy: this.model.trainingStats.accuracy,
      vocabularySize: this.model.featureVocabulary.size,
      categoryCount: this.model.categoryWeights.size
    };
  }
}

/**
 * Create a new ML categorizer instance
 */
export function createMLCategorizer(
  featureConfig?: FeatureExtractorConfig
): MLCategorizer {
  return new MLCategorizer(featureConfig);
}
