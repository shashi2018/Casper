/**
 * Casper Transaction Categorization Engine - Feature Extractor
 * 
 * Feature extraction utilities for ML model training and prediction.
 * Converts transaction data into numerical feature vectors.
 * 
 * @module @casper/financial/categorization/utils/feature-extractor
 */

import { PlaidTransaction } from '../../../integrations/plaid/types';
import { FeatureVector } from '../types';
import { 
  tokenize, 
  extractFeatures, 
  cleanTransactionDescription,
  calculateTFIDF,
  extractMerchantName
} from './text-processor';

/**
 * Feature extraction configuration
 */
export interface FeatureExtractorConfig {
  /** Maximum vocabulary size */
  maxVocabularySize: number;
  /** Maximum text feature dimension */
  maxTextFeatures: number;
  /** Whether to include amount features */
  includeAmountFeatures: boolean;
  /** Whether to include temporal features */
  includeTemporalFeatures: boolean;
  /** Whether to include merchant features */
  includeMerchantFeatures: boolean;
  /** Whether to include categorical features */
  includeCategoricalFeatures: boolean;
}

/**
 * Default feature extractor configuration
 */
export const DEFAULT_FEATURE_EXTRACTOR_CONFIG: FeatureExtractorConfig = {
  maxVocabularySize: 5000,
  maxTextFeatures: 1000,
  includeAmountFeatures: true,
  includeTemporalFeatures: true,
  includeMerchantFeatures: true,
  includeCategoricalFeatures: true
};

/**
 * Extract features from a single transaction
 * 
 * @param transaction - Plaid transaction
 * @param vocabulary - Word vocabulary map
 * @param idfValues - IDF values for TF-IDF
 * @param config - Feature extraction configuration
 * @returns Feature vector
 */
export function extractTransactionFeatures(
  transaction: PlaidTransaction,
  vocabulary: Map<string, number>,
  idfValues: number[],
  config: FeatureExtractorConfig = DEFAULT_FEATURE_EXTRACTOR_CONFIG
): FeatureVector {
  // Text features from description
  const textFeatures = extractTextFeatures(transaction, vocabulary, idfValues, config);
  
  // Amount features
  const amountFeatures = config.includeAmountFeatures 
    ? extractAmountFeatures(transaction) 
    : [];
  
  // Merchant features
  const merchantFeatures = config.includeMerchantFeatures 
    ? extractMerchantFeatures(transaction, vocabulary, idfValues) 
    : [];
  
  // Temporal features
  const temporalFeatures = config.includeTemporalFeatures 
    ? extractTemporalFeatures(transaction) 
    : [];
  
  // Categorical features
  const categoricalFeatures = config.includeCategoricalFeatures 
    ? extractCategoricalFeatures(transaction) 
    : [];

  // Build feature names
  const featureNames: string[] = [];
  featureNames.push(...Array(textFeatures.length).fill('text'));
  featureNames.push(...Array(amountFeatures.length).fill('amount'));
  featureNames.push(...Array(merchantFeatures.length).fill('merchant'));
  featureNames.push(...Array(temporalFeatures.length).fill('temporal'));
  featureNames.push(...Array(categoricalFeatures.length).fill('categorical'));

  return {
    textFeatures,
    amountFeatures,
    merchantFeatures,
    temporalFeatures,
    categoricalFeatures,
    featureNames
  };
}

/**
 * Extract text features from transaction description
 */
function extractTextFeatures(
  transaction: PlaidTransaction,
  vocabulary: Map<string, number>,
  idfValues: number[],
  config: FeatureExtractorConfig
): number[] {
  // Combine name, original description, and merchant name
  const descriptionParts = [
    transaction.name,
    transaction.original_description || '',
    transaction.merchant_name || ''
  ].filter(Boolean).join(' ');

  const cleaned = cleanTransactionDescription(descriptionParts);
  const tokens = tokenize(cleaned);
  
  // Calculate TF-IDF
  const tfidf = calculateTFIDF(tokens, vocabulary, idfValues);
  
  // Truncate to max features
  return tfidf.slice(0, config.maxTextFeatures);
}

/**
 * Extract amount-based features
 */
function extractAmountFeatures(transaction: PlaidTransaction): number[] {
  const amount = Math.abs(transaction.amount);
  
  return [
    amount,                                    // Raw amount
    Math.log1p(amount),                        // Log-transformed amount
    amount > 100 ? 1 : 0,                      // Is large transaction (>100)
    amount > 500 ? 1 : 0,                      // Is very large transaction (>500)
    amount > 1000 ? 1 : 0,                     // Is huge transaction (>1000)
    transaction.amount < 0 ? 1 : 0,            // Is credit (negative amount)
    transaction.pending ? 1 : 0,               // Is pending
    amount % 1 === 0 ? 1 : 0,                  // Is round amount
    amount < 10 ? 1 : 0,                       // Is small transaction
    amount > 50 && amount < 200 ? 1 : 0,       // Is medium transaction
  ];
}

/**
 * Extract merchant-based features
 */
function extractMerchantFeatures(
  transaction: PlaidTransaction,
  vocabulary: Map<string, number>,
  idfValues: number[]
): number[] {
  const merchantName = transaction.merchant_name || 
    extractMerchantName(transaction.name) || 
    '';

  if (!merchantName) {
    return [0, 0, 0, 0, 0];
  }

  const tokens = tokenize(merchantName.toLowerCase());
  const tfidf = calculateTFIDF(tokens, vocabulary, idfValues);
  
  // Merchant name length features
  const nameLength = merchantName.length;
  const wordCount = tokens.length;
  
  return [
    ...(tfidf.slice(0, 3)),  // First 3 TF-IDF values
    nameLength,
    wordCount
  ];
}

/**
 * Extract temporal features from transaction date
 */
function extractTemporalFeatures(transaction: PlaidTransaction): number[] {
  const date = new Date(transaction.date);
  
  return [
    date.getDay(),                             // Day of week (0-6)
    date.getDate(),                            // Day of month (1-31)
    date.getMonth(),                           // Month (0-11)
    date.getHours(),                           // Hour (if available)
    date.getDay() >= 1 && date.getDay() <= 5 ? 1 : 0,  // Is weekday
    date.getDay() === 0 || date.getDay() === 6 ? 1 : 0,  // Is weekend
    date.getMonth() >= 10 || date.getMonth() <= 1 ? 1 : 0,  // Is holiday season
    date.getDate() <= 7 ? 1 : 0,               // Is beginning of month
    date.getDate() >= 25 ? 1 : 0,              // Is end of month
    date.getDate() >= 14 && date.getDate() <= 16 ? 1 : 0,  // Is mid-month
  ];
}

/**
 * Extract categorical features from transaction type and category
 */
function extractCategoricalFeatures(transaction: PlaidTransaction): number[] {
  // Encode transaction type as one-hot
  const transactionType = transaction.transaction_type || '';
  const typeFeatures = [
    transactionType === 'purchase' ? 1 : 0,
    transactionType === 'payment' ? 1 : 0,
    transactionType === 'transfer' ? 1 : 0,
    transactionType === 'direct deposit' ? 1 : 0,
    transactionType === 'fee' ? 1 : 0,
    transactionType === 'interest' ? 1 : 0,
    transactionType === 'cash' ? 1 : 0,
    transactionType === 'check' ? 1 : 0,
  ];

  // Encode legacy category presence
  const hasCategory = transaction.category && transaction.category.length > 0 ? 1 : 0;
  const categoryCount = transaction.category ? transaction.category.length : 0;

  return [...typeFeatures, hasCategory, categoryCount];
}

/**
 * Flatten feature vector into single array
 * 
 * @param featureVector - Feature vector
 * @returns Flattened feature array
 */
export function flattenFeatureVector(featureVector: FeatureVector): number[] {
  return [
    ...featureVector.textFeatures,
    ...featureVector.amountFeatures,
    ...featureVector.merchantFeatures,
    ...featureVector.temporalFeatures,
    ...featureVector.categoricalFeatures
  ];
}

/**
 * Get feature vector dimension
 * 
 * @param featureVector - Feature vector
 * @returns Total dimension
 */
export function getFeatureDimension(featureVector: FeatureVector): number {
  return (
    featureVector.textFeatures.length +
    featureVector.amountFeatures.length +
    featureVector.merchantFeatures.length +
    featureVector.temporalFeatures.length +
    featureVector.categoricalFeatures.length
  );
}

/**
 * Build feature matrix from multiple transactions
 * 
 * @param transactions - Array of transactions
 * @param vocabulary - Word vocabulary
 * @param idfValues - IDF values
 * @param config - Feature extraction config
 * @returns Array of feature vectors
 */
export function buildFeatureMatrix(
  transactions: PlaidTransaction[],
  vocabulary: Map<string, number>,
  idfValues: number[],
  config: FeatureExtractorConfig = DEFAULT_FEATURE_EXTRACTOR_CONFIG
): FeatureVector[] {
  return transactions.map(tx => 
    extractTransactionFeatures(tx, vocabulary, idfValues, config)
  );
}

/**
 * Normalize feature vector (min-max scaling)
 * 
 * @param features - Feature array
 * @param minValues - Minimum values for each feature
 * @param maxValues - Maximum values for each feature
 * @returns Normalized features
 */
export function normalizeFeatures(
  features: number[],
  minValues: number[],
  maxValues: number[]
): number[] {
  return features.map((value, i) => {
    const min = minValues[i] ?? 0;
    const max = maxValues[i] ?? 1;
    const range = max - min || 1;
    return (value - min) / range;
  });
}

/**
 * Calculate feature statistics from dataset
 * 
 * @param featureVectors - Array of feature vectors
 * @returns Min and max values for each feature
 */
export function calculateFeatureStats(
  featureVectors: FeatureVector[]
): { minValues: number[]; maxValues: number[]; meanValues: number[] } {
  if (featureVectors.length === 0) {
    return { minValues: [], maxValues: [], meanValues: [] };
  }

  const flattened = featureVectors.map(flattenFeatureVector);
  const dimension = flattened[0].length;

  const minValues: number[] = new Array(dimension).fill(Infinity);
  const maxValues: number[] = new Array(dimension).fill(-Infinity);
  const sumValues: number[] = new Array(dimension).fill(0);

  for (const features of flattened) {
    for (let i = 0; i < dimension; i++) {
      minValues[i] = Math.min(minValues[i], features[i]);
      maxValues[i] = Math.max(maxValues[i], features[i]);
      sumValues[i] += features[i];
    }
  }

  const meanValues = sumValues.map(sum => sum / flattened.length);

  return { minValues, maxValues, meanValues };
}
