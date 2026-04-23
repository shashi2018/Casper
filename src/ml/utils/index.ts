/**
 * Casper Vertex AI ML Infrastructure - Utilities
 * 
 * Common utilities for the ML infrastructure including encryption
 * integration, logging, and data transformation helpers.
 * 
 * @module @casper/ml/utils
 */

import {
  ModelType,
  PredictionRequest,
  PredictionResponse,
  FeatureValueType
} from '../types';
import { getLogger } from '../../bot/utils/logger';
const _logger = getLogger();

/**
 * Logger interface
 */
export interface MLLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

/**
 * Encryption service interface for ML data
 */
export interface MLEncryptionService {
  /** Encrypt sensitive ML data */
  encrypt(data: string): Promise<string>;
  /** Decrypt sensitive ML data */
  decrypt(encryptedData: string): Promise<string>;
  /** Encrypt model artifacts metadata */
  encryptModelMetadata(metadata: Record<string, string>): Promise<Record<string, string>>;
  /** Decrypt model artifacts metadata */
  decryptModelMetadata(encryptedMetadata: Record<string, string>): Promise<Record<string, string>>;
}

/**
 * Create ML encryption service wrapper
 * Integrates with existing Casper encryption utilities
 */
export function createMLEncryptionService(
  encryptionModule: {
    encrypt: (data: string) => Promise<string>;
    decrypt: (data: string) => Promise<string>;
  }
): MLEncryptionService {
  return {
    async encrypt(data: string): Promise<string> {
      return encryptionModule.encrypt(data);
    },

    async decrypt(encryptedData: string): Promise<string> {
      return encryptionModule.decrypt(encryptedData);
    },

    async encryptModelMetadata(metadata: Record<string, string>): Promise<Record<string, string>> {
      const encrypted: Record<string, string> = {};
      for (const [key, value] of Object.entries(metadata)) {
        encrypted[key] = await encryptionModule.encrypt(value);
      }
      return encrypted;
    },

    async decryptModelMetadata(encryptedMetadata: Record<string, string>): Promise<Record<string, string>> {
      const decrypted: Record<string, string> = {};
      for (const [key, value] of Object.entries(encryptedMetadata)) {
        decrypted[key] = await encryptionModule.decrypt(value);
      }
      return decrypted;
    }
  };
}

/**
 * Create default logger
 */
export function createDefaultLogger(): MLLogger {
  return {
    info: (message: string, metadata?: Record<string, unknown>) => {
      _logger.info(`[ML Utils INFO] ${message}`, metadata || '');
    },
    warn: (message: string, metadata?: Record<string, unknown>) => {
      _logger.warn(`[ML Utils WARN] ${message}`, metadata || '');
    },
    error: (message: string, metadata?: Record<string, unknown>) => {
      _logger.error(`[ML Utils ERROR] ${message}`, metadata || '');
    },
    debug: (message: string, metadata?: Record<string, unknown>) => {
      _logger.debug(`[ML Utils DEBUG] ${message}`, metadata || '');
    }
  };
}

/**
 * Data transformation utilities for financial data
 */
export class FinancialDataTransformer {
  /**
   * Transform Plaid transaction to ML feature format
   */
  static transformPlaidTransaction(
    transaction: Record<string, unknown>
  ): Record<string, unknown> {
    const amount = typeof transaction.amount === 'number' 
      ? Math.abs(transaction.amount) 
      : 0;
    
    const date = transaction.date instanceof Date 
      ? transaction.date 
      : new Date(transaction.date as string || Date.now());

    return {
      amount,
      transaction_hour: date.getHours(),
      transaction_day_of_week: date.getDay(),
      transaction_day_of_month: date.getDate(),
      transaction_month: date.getMonth(),
      merchant_name: (transaction.merchant_name as string)?.toLowerCase() || '',
      category: (transaction.category as string) || '',
      category_id: (transaction.category_id as string) || '',
      account_type: (transaction.account_type as string) || '',
      is_pending: Boolean(transaction.pending),
      transaction_type: (transaction.transaction_type as string) || '',
      payment_channel: (transaction.payment_channel as string) || '',
      location_city: ((transaction.location as Record<string, unknown>)?.city as string) || '',
      location_state: ((transaction.location as Record<string, unknown>)?.region as string) || '',
      location_country: ((transaction.location as Record<string, unknown>)?.country as string) || ''
    };
  }

  /**
   * Transform user profile data to ML features
   */
  static transformUserProfile(
    profile: Record<string, unknown>
  ): Record<string, unknown> {
    return {
      age: typeof profile.age === 'number' ? profile.age : 0,
      income_bracket: (profile.income_bracket as string) || '',
      employment_status: (profile.employment_status as string) || '',
      account_age_days: typeof profile.account_age_days === 'number' 
        ? profile.account_age_days 
        : 0,
      linked_accounts_count: typeof profile.linked_accounts_count === 'number' 
        ? profile.linked_accounts_count 
        : 0,
      transaction_history_days: typeof profile.transaction_history_days === 'number' 
        ? profile.transaction_history_days 
        : 0,
      has_budget: Boolean(profile.has_budget),
      has_goals: Boolean(profile.has_goals),
      risk_tolerance: (profile.risk_tolerance as string) || 'medium'
    };
  }

  /**
   * Aggregate transaction history into features
   */
  static aggregateTransactionHistory(
    transactions: Record<string, unknown>[]
  ): Record<string, unknown> {
    if (transactions.length === 0) {
      return {
        total_transactions: 0,
        total_amount: 0,
        avg_transaction_amount: 0,
        median_transaction_amount: 0,
        std_transaction_amount: 0,
        max_transaction_amount: 0,
        min_transaction_amount: 0,
        unique_merchants: 0,
        unique_categories: 0,
        recurring_transaction_ratio: 0
      };
    }

    const amounts = transactions
      .map(t => typeof t.amount === 'number' ? Math.abs(t.amount) : 0)
      .filter(a => a > 0);

    const total = amounts.reduce((sum, a) => sum + a, 0);
    const avg = total / amounts.length;
    const sorted = [...amounts].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const variance = amounts.reduce((sum, a) => sum + Math.pow(a - avg, 2), 0) / amounts.length;
    const std = Math.sqrt(variance);

    const merchants = new Set(transactions.map(t => t.merchant_name).filter(Boolean));
    const categories = new Set(transactions.map(t => t.category).filter(Boolean));
    const recurring = transactions.filter(t => Boolean(t.is_recurring)).length;

    return {
      total_transactions: transactions.length,
      total_amount: total,
      avg_transaction_amount: avg,
      median_transaction_amount: median,
      std_transaction_amount: std,
      max_transaction_amount: Math.max(...amounts),
      min_transaction_amount: Math.min(...amounts),
      unique_merchants: merchants.size,
      unique_categories: categories.size,
      recurring_transaction_ratio: recurring / transactions.length
    };
  }

  /**
   * Create feature vector from transaction and user data
   */
  static createFeatureVector(
    transaction: Record<string, unknown>,
    userProfile: Record<string, unknown>,
    transactionHistory: Record<string, unknown>[]
  ): Record<string, unknown> {
    const txFeatures = this.transformPlaidTransaction(transaction);
    const profileFeatures = this.transformUserProfile(userProfile);
    const historyFeatures = this.aggregateTransactionHistory(transactionHistory);

    return {
      ...txFeatures,
      ...profileFeatures,
      ...historyFeatures
    };
  }
}

/**
 * Feature value type conversion utilities
 */
export class FeatureValueTypeUtils {
  /**
   * Convert JavaScript value to FeatureValueType
   */
  static inferValueType(value: unknown): FeatureValueType {
    if (typeof value === 'number') {
      return Number.isInteger(value) ? FeatureValueType.INT64 : FeatureValueType.DOUBLE;
    }
    if (typeof value === 'string') {
      return FeatureValueType.STRING;
    }
    if (typeof value === 'boolean') {
      return FeatureValueType.BOOL;
    }
    if (value instanceof Date) {
      return FeatureValueType.TIMESTAMP;
    }
    if (value instanceof Uint8Array || value instanceof ArrayBuffer) {
      return FeatureValueType.BYTES;
    }
    if (Array.isArray(value)) {
      if (value.length === 0) return FeatureValueType.STRING_ARRAY;
      if (typeof value[0] === 'number') return FeatureValueType.DOUBLE_ARRAY;
      return FeatureValueType.STRING_ARRAY;
    }
    return FeatureValueType.STRING;
  }

  /**
   * Convert value to string for feature store
   */
  static valueToString(value: unknown, valueType: FeatureValueType): string {
    switch (valueType) {
      case FeatureValueType.DOUBLE:
      case FeatureValueType.INT64:
        return String(value);
      case FeatureValueType.STRING:
        return String(value);
      case FeatureValueType.BOOL:
        return value ? 'true' : 'false';
      case FeatureValueType.TIMESTAMP:
        return value instanceof Date ? value.toISOString() : String(value);
      case FeatureValueType.DOUBLE_ARRAY:
      case FeatureValueType.STRING_ARRAY:
        return Array.isArray(value) ? JSON.stringify(value) : String(value);
      case FeatureValueType.BYTES:
        return btoa(String(value));
      default:
        return String(value);
    }
  }

  /**
   * Parse string value back to original type
   */
  static stringToValue(value: string, valueType: FeatureValueType): unknown {
    switch (valueType) {
      case FeatureValueType.DOUBLE:
        return parseFloat(value);
      case FeatureValueType.INT64:
        return parseInt(value, 10);
      case FeatureValueType.STRING:
        return value;
      case FeatureValueType.BOOL:
        return value === 'true';
      case FeatureValueType.TIMESTAMP:
        return new Date(value);
      case FeatureValueType.DOUBLE_ARRAY:
      case FeatureValueType.STRING_ARRAY:
        try {
          return JSON.parse(value);
        } catch {
          return value.split(',');
        }
      case FeatureValueType.BYTES:
        return atob(value);
      default:
        return value;
    }
  }
}

/**
 * Retry utilities for ML operations
 */
export class RetryUtils {
  /**
   * Execute function with retry logic
   */
  static async retry<T>(
    fn: () => Promise<T>,
    options: {
      maxRetries?: number;
      baseDelayMs?: number;
      maxDelayMs?: number;
      retryableErrors?: string[];
    } = {}
  ): Promise<T> {
    const {
      maxRetries = 3,
      baseDelayMs = 1000,
      maxDelayMs = 30000,
      retryableErrors = ['RESOURCE_EXHAUSTED', 'UNAVAILABLE', 'DEADLINE_EXCEEDED']
    } = options;

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error as Error;
        const errorMessage = (error as Error).message;
        
        // Check if error is retryable
        const isRetryable = retryableErrors.some(e => errorMessage.includes(e));
        
        if (!isRetryable || attempt === maxRetries) {
          throw error;
        }

        // Exponential backoff with jitter
        const delay = Math.min(
          baseDelayMs * Math.pow(2, attempt) + Math.random() * 1000,
          maxDelayMs
        );

        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }

    throw lastError;
  }
}

/**
 * Validation utilities for ML data
 */
export class MLValidationUtils {
  /**
   * Validate prediction request
   */
  static validatePredictionRequest(request: PredictionRequest): string[] {
    const errors: string[] = [];

    if (!request.endpointId) {
      errors.push('endpointId is required');
    }

    if (!request.instances || request.instances.length === 0) {
      errors.push('At least one instance is required');
    }

    if (!request.requestId) {
      errors.push('requestId is required');
    }

    return errors;
  }

  /**
   * Validate feature values
   */
  static validateFeatureValues(
    features: Record<string, unknown>,
    expectedTypes: Record<string, FeatureValueType>
  ): string[] {
    const errors: string[] = [];

    for (const [featureName, expectedType] of Object.entries(expectedTypes)) {
      const value = features[featureName];
      
      if (value === undefined || value === null) {
        errors.push(`Missing required feature: ${featureName}`);
        continue;
      }

      const actualType = FeatureValueTypeUtils.inferValueType(value);
      
      if (actualType !== expectedType) {
        // Allow some flexibility
        const compatibleTypes: Record<FeatureValueType, FeatureValueType[]> = {
          [FeatureValueType.DOUBLE]: [FeatureValueType.INT64],
          [FeatureValueType.INT64]: [FeatureValueType.DOUBLE],
          [FeatureValueType.STRING]: [],
          [FeatureValueType.BOOL]: [],
          [FeatureValueType.TIMESTAMP]: [],
          [FeatureValueType.DOUBLE_ARRAY]: [FeatureValueType.STRING_ARRAY],
          [FeatureValueType.STRING_ARRAY]: [FeatureValueType.DOUBLE_ARRAY],
          [FeatureValueType.BYTES]: []
        };

        if (!compatibleTypes[expectedType]?.includes(actualType)) {
          errors.push(
            `Feature ${featureName} has type ${actualType}, expected ${expectedType}`
          );
        }
      }
    }

    return errors;
  }

  /**
   * Validate model version string (semver format)
   */
  static validateVersionString(version: string): boolean {
    const semverRegex = /^\d+\.\d+\.\d+(-[\w.]+)?(\+[\w.]+)?$/;
    return semverRegex.test(version);
  }

  /**
   * Validate traffic split configuration
   */
  static validateTrafficSplit(
    trafficSplit: Record<string, number>
  ): string[] {
    const errors: string[] = [];

    if (Object.keys(trafficSplit).length === 0) {
      errors.push('Traffic split must have at least one entry');
      return errors;
    }

    const total = Object.values(trafficSplit).reduce((sum, val) => sum + val, 0);
    
    if (Math.abs(total - 100) > 0.01) {
      errors.push(`Traffic split must sum to 100, got ${total}`);
    }

    for (const [key, value] of Object.entries(trafficSplit)) {
      if (value < 0 || value > 100) {
        errors.push(`Traffic percentage for ${key} must be between 0 and 100`);
      }
    }

    return errors;
  }
}

/**
 * BigQuery URI utilities
 */
export class BigQueryUriUtils {
  /**
   * Build BigQuery URI from components
   */
  static buildUri(projectId: string, datasetId: string, tableId: string): string {
    return `bq://${projectId}.${datasetId}.${tableId}`;
  }

  /**
   * Parse BigQuery URI
   */
  static parseUri(uri: string): { projectId: string; datasetId: string; tableId: string } | null {
    const match = uri.match(/^bq:\/\/([^.]+)\.([^.]+)\.([^.]+)$/);
    if (!match) return null;
    
    return {
      projectId: match[1],
      datasetId: match[2],
      tableId: match[3]
    };
  }

  /**
   * Build BigQuery table reference for ML training
   */
  static buildTrainingTableUri(
    projectId: string,
    datasetId: string,
    modelType: ModelType,
    split: 'train' | 'validation' | 'test'
  ): string {
    const tableId = `${modelType.replace(/-/g, '_')}_${split}`;
    return this.buildUri(projectId, datasetId, tableId);
  }
}

/**
 * GCS URI utilities
 */
export class GCSUriUtils {
  /**
   * Build GCS URI
   */
  static buildUri(bucket: string, path: string): string {
    return `gs://${bucket}/${path}`;
  }

  /**
   * Parse GCS URI
   */
  static parseUri(uri: string): { bucket: string; path: string } | null {
    const match = uri.match(/^gs:\/\/([^/]+)\/(.+)$/);
    if (!match) return null;
    
    return {
      bucket: match[1],
      path: match[2]
    };
  }

  /**
   * Build model artifacts path
   */
  static buildModelArtifactsUri(
    bucket: string,
    modelType: ModelType,
    version: string
  ): string {
    return this.buildUri(bucket, `models/${modelType}/${version}`);
  }

  /**
   * Build pipeline root URI
   */
  static buildPipelineRootUri(bucket: string, pipelineName: string): string {
    return this.buildUri(bucket, `pipelines/${pipelineName}`);
  }
}
