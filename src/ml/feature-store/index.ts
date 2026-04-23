/**
 * Casper Vertex AI ML Infrastructure - Feature Store
 * 
 * Implementation of Vertex AI Feature Store for managing ML features
 * including entity types, feature definitions, ingestion, and serving.
 * 
 * @module @casper/ml/feature-store
 */

import {
  FeatureDefinition,
  EntityTypeDefinition,
  FeatureValueType,
  FeatureIngestionMode,
  FeatureIngestionRequest,
  FeatureStoreStats,
  FeatureFreshness,
  ModelType,
  FeatureMonitoringConfig
} from '../types';
import { getFeatureStoreEntityTypeId } from '../config';
import { getLogger } from '../../bot/utils/logger';
const _logger = getLogger();

/**
 * Logger interface for feature store operations
 */
export interface FeatureStoreLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

/**
 * Feature Store client interface
 */
export interface FeatureStoreClient {
  /** Initialize the feature store client */
  initialize(): Promise<void>;
  
  /** Create or update an entity type */
  createEntityType(definition: EntityTypeDefinition): Promise<void>;
  
  /** Get entity type by ID */
  getEntityType(entityTypeId: string): Promise<EntityTypeDefinition | null>;
  
  /** List all entity types */
  listEntityTypes(): Promise<EntityTypeDefinition[]>;
  
  /** Delete an entity type */
  deleteEntityType(entityTypeId: string): Promise<void>;
  
  /** Create or update a feature definition */
  createFeature(entityTypeId: string, feature: FeatureDefinition): Promise<void>;
  
  /** Get feature definition */
  getFeature(entityTypeId: string, featureId: string): Promise<FeatureDefinition | null>;
  
  /** List features for an entity type */
  listFeatures(entityTypeId: string): Promise<FeatureDefinition[]>;
  
  /** Ingest feature values */
  ingestFeatures(request: FeatureIngestionRequest): Promise<void>;
  
  /** Batch ingest features from BigQuery */
  batchIngestFromBigQuery(
    entityTypeId: string,
    sourceUri: string,
    featureSpecs: Record<string, FeatureValueType>
  ): Promise<string>;
  
  /** Read feature values for serving */
  readFeatures(
    entityTypeId: string,
    entityIds: string[],
    featureIds: string[]
  ): Promise<Record<string, Record<string, unknown>>>;
  
  /** Get feature store statistics */
  getStats(): Promise<FeatureStoreStats>;
  
  /** Get feature freshness information */
  getFeatureFreshness(entityTypeId: string): Promise<Record<string, FeatureFreshness>>;
  
  /** Update feature monitoring config */
  updateMonitoringConfig(
    entityTypeId: string,
    config: FeatureMonitoringConfig
  ): Promise<void>;
  
  /** Close the client */
  close(): Promise<void>;
}

/**
 * Feature Store client configuration
 */
export interface FeatureStoreClientConfig {
  /** GCP project ID */
  projectId: string;
  /** Vertex AI region */
  region: string;
  /** Feature store ID */
  featureStoreId: string;
  /** Online serving node count */
  onlineServingNodeCount: number;
  /** Online serving node type */
  onlineServingNodeType: string;
  /** Logger instance */
  logger?: FeatureStoreLogger;
}

/**
 * Default feature store client configuration
 */
const DEFAULT_CONFIG: Partial<FeatureStoreClientConfig> = {
  onlineServingNodeCount: 1,
  onlineServingNodeType: 'read-node-count'
};

/**
 * Transaction categorization feature definitions
 */
export const TRANSACTION_CATEGORIZATION_FEATURES: FeatureDefinition[] = [
  {
    name: 'transaction_amount',
    valueType: FeatureValueType.DOUBLE,
    description: 'Transaction amount in dollars',
    required: true
  },
  {
    name: 'transaction_hour',
    valueType: FeatureValueType.INT64,
    description: 'Hour of day when transaction occurred (0-23)',
    required: true
  },
  {
    name: 'transaction_day_of_week',
    valueType: FeatureValueType.INT64,
    description: 'Day of week when transaction occurred (0-6)',
    required: true
  },
  {
    name: 'merchant_name',
    valueType: FeatureValueType.STRING,
    description: 'Normalized merchant name',
    required: true
  },
  {
    name: 'merchant_category_code',
    valueType: FeatureValueType.STRING,
    description: 'Merchant category code (MCC)',
    required: false
  },
  {
    name: 'is_recurring',
    valueType: FeatureValueType.BOOL,
    description: 'Whether this is a recurring transaction',
    required: false,
    defaultValue: false
  },
  {
    name: 'days_since_last_transaction',
    valueType: FeatureValueType.INT64,
    description: 'Days since last transaction with this merchant',
    required: false
  },
  {
    name: 'transaction_count_30d',
    valueType: FeatureValueType.INT64,
    description: 'Number of transactions in the last 30 days',
    required: false
  },
  {
    name: 'avg_transaction_amount_30d',
    valueType: FeatureValueType.DOUBLE,
    description: 'Average transaction amount in the last 30 days',
    required: false
  },
  {
    name: 'category_keywords',
    valueType: FeatureValueType.STRING_ARRAY,
    description: 'Keywords extracted from transaction description',
    required: false
  }
];

/**
 * Anomaly detection feature definitions
 */
export const ANOMALY_DETECTION_FEATURES: FeatureDefinition[] = [
  {
    name: 'transaction_amount',
    valueType: FeatureValueType.DOUBLE,
    description: 'Transaction amount in dollars',
    required: true
  },
  {
    name: 'amount_zscore',
    valueType: FeatureValueType.DOUBLE,
    description: 'Z-score of transaction amount vs user history',
    required: true
  },
  {
    name: 'time_since_last_transaction',
    valueType: FeatureValueType.DOUBLE,
    description: 'Time in hours since last transaction',
    required: true
  },
  {
    name: 'is_unusual_merchant',
    valueType: FeatureValueType.BOOL,
    description: 'Whether this is an unusual merchant for the user',
    required: true
  },
  {
    name: 'is_unusual_location',
    valueType: FeatureValueType.BOOL,
    description: 'Whether this is an unusual location for the user',
    required: true
  },
  {
    name: 'is_unusual_time',
    valueType: FeatureValueType.BOOL,
    description: 'Whether this is an unusual time for the user',
    required: true
  },
  {
    name: 'transaction_velocity_1h',
    valueType: FeatureValueType.INT64,
    description: 'Number of transactions in the last hour',
    required: true
  },
  {
    name: 'transaction_velocity_24h',
    valueType: FeatureValueType.INT64,
    description: 'Number of transactions in the last 24 hours',
    required: true
  },
  {
    name: 'amount_velocity_24h',
    valueType: FeatureValueType.DOUBLE,
    description: 'Total transaction amount in the last 24 hours',
    required: true
  },
  {
    name: 'device_fingerprint',
    valueType: FeatureValueType.STRING,
    description: 'Device fingerprint for the transaction',
    required: false
  }
];

/**
 * Spending prediction feature definitions
 */
export const SPENDING_PREDICTION_FEATURES: FeatureDefinition[] = [
  {
    name: 'monthly_income',
    valueType: FeatureValueType.DOUBLE,
    description: 'User monthly income in dollars',
    required: true
  },
  {
    name: 'monthly_expenses',
    valueType: FeatureValueType.DOUBLE,
    description: 'User monthly expenses in dollars',
    required: true
  },
  {
    name: 'savings_rate',
    valueType: FeatureValueType.DOUBLE,
    description: 'User savings rate (0-1)',
    required: true
  },
  {
    name: 'spending_trend_3m',
    valueType: FeatureValueType.DOUBLE,
    description: '3-month spending trend slope',
    required: true
  },
  {
    name: 'spending_trend_6m',
    valueType: FeatureValueType.DOUBLE,
    description: '6-month spending trend slope',
    required: true
  },
  {
    name: 'category_spending_ratios',
    valueType: FeatureValueType.DOUBLE_ARRAY,
    description: 'Spending ratios by category',
    required: false
  },
  {
    name: 'recurring_expenses_ratio',
    valueType: FeatureValueType.DOUBLE,
    description: 'Ratio of recurring to total expenses',
    required: false
  },
  {
    name: 'discretionary_spending_ratio',
    valueType: FeatureValueType.DOUBLE,
    description: 'Ratio of discretionary spending',
    required: false
  },
  {
    name: 'seasonal_factor',
    valueType: FeatureValueType.DOUBLE,
    description: 'Seasonal spending factor',
    required: false
  },
  {
    name: 'life_event_indicator',
    valueType: FeatureValueType.STRING,
    description: 'Current life event affecting spending',
    required: false
  }
];

/**
 * Create entity type definition for a model type
 */
export function createEntityTypeDefinition(
  modelType: ModelType,
  features: FeatureDefinition[],
  monitoringConfig?: FeatureMonitoringConfig
): EntityTypeDefinition {
  return {
    id: getFeatureStoreEntityTypeId(modelType),
    description: `Features for ${modelType} model`,
    features,
    monitoringConfig,
    labels: {
      'model-type': modelType,
      'managed-by': 'casper-ml'
    }
  };
}

/**
 * Create default feature store client (mock implementation)
 * 
 * In production, this would be replaced with actual Vertex AI Feature Store client
 */
export function createFeatureStoreClient(
  config: FeatureStoreClientConfig
): FeatureStoreClient {
  const logger = config.logger || createDefaultLogger();
  const entityTypes = new Map<string, EntityTypeDefinition>();
  const featureValues = new Map<string, Map<string, Record<string, unknown>>>();
  let initialized = false;

  return {
    async initialize(): Promise<void> {
      logger.info('Initializing Feature Store client', {
        projectId: config.projectId,
        region: config.region,
        featureStoreId: config.featureStoreId
      });
      initialized = true;
    },

    async createEntityType(definition: EntityTypeDefinition): Promise<void> {
      if (!initialized) {
        throw new Error('Feature Store client not initialized');
      }
      logger.info('Creating entity type', { entityTypeId: definition.id });
      entityTypes.set(definition.id, definition);
      featureValues.set(definition.id, new Map());
    },

    async getEntityType(entityTypeId: string): Promise<EntityTypeDefinition | null> {
      if (!initialized) {
        throw new Error('Feature Store client not initialized');
      }
      return entityTypes.get(entityTypeId) || null;
    },

    async listEntityTypes(): Promise<EntityTypeDefinition[]> {
      if (!initialized) {
        throw new Error('Feature Store client not initialized');
      }
      return Array.from(entityTypes.values());
    },

    async deleteEntityType(entityTypeId: string): Promise<void> {
      if (!initialized) {
        throw new Error('Feature Store client not initialized');
      }
      logger.info('Deleting entity type', { entityTypeId });
      entityTypes.delete(entityTypeId);
      featureValues.delete(entityTypeId);
    },

    async createFeature(entityTypeId: string, feature: FeatureDefinition): Promise<void> {
      if (!initialized) {
        throw new Error('Feature Store client not initialized');
      }
      const entityType = entityTypes.get(entityTypeId);
      if (!entityType) {
        throw new Error(`Entity type ${entityTypeId} not found`);
      }
      logger.info('Creating feature', { entityTypeId, featureId: feature.name });
      entityType.features.push(feature);
    },

    async getFeature(entityTypeId: string, featureId: string): Promise<FeatureDefinition | null> {
      if (!initialized) {
        throw new Error('Feature Store client not initialized');
      }
      const entityType = entityTypes.get(entityTypeId);
      if (!entityType) {
        return null;
      }
      return entityType.features.find(f => f.name === featureId) || null;
    },

    async listFeatures(entityTypeId: string): Promise<FeatureDefinition[]> {
      if (!initialized) {
        throw new Error('Feature Store client not initialized');
      }
      const entityType = entityTypes.get(entityTypeId);
      return entityType?.features || [];
    },

    async ingestFeatures(request: FeatureIngestionRequest): Promise<void> {
      if (!initialized) {
        throw new Error('Feature Store client not initialized');
      }
      const entityValues = featureValues.get(request.entityTypeId);
      if (!entityValues) {
        throw new Error(`Entity type ${request.entityTypeId} not found`);
      }

      logger.info('Ingesting features', {
        entityTypeId: request.entityTypeId,
        count: Object.keys(request.featureValues).length,
        source: request.source
      });

      for (const [entityId, values] of Object.entries(request.featureValues)) {
        entityValues.set(entityId, {
          ...values,
          _ingestion_timestamp: request.ingestionTimestamp.toISOString(),
          _request_id: request.requestId
        });
      }
    },

    async batchIngestFromBigQuery(
      entityTypeId: string,
      sourceUri: string,
      featureSpecs: Record<string, FeatureValueType>
    ): Promise<string> {
      if (!initialized) {
        throw new Error('Feature Store client not initialized');
      }
      logger.info('Starting batch ingestion from BigQuery', {
        entityTypeId,
        sourceUri,
        featureCount: Object.keys(featureSpecs).length
      });
      // Return a mock job ID
      return `batch-ingest-${Date.now()}-${Math.random().toString(36).substring(7)}`;
    },

    async readFeatures(
      entityTypeId: string,
      entityIds: string[],
      featureIds: string[]
    ): Promise<Record<string, Record<string, unknown>>> {
      if (!initialized) {
        throw new Error('Feature Store client not initialized');
      }
      const entityValues = featureValues.get(entityTypeId);
      if (!entityValues) {
        throw new Error(`Entity type ${entityTypeId} not found`);
      }

      const result: Record<string, Record<string, unknown>> = {};
      for (const entityId of entityIds) {
        const values = entityValues.get(entityId);
        if (values) {
          const filtered: Record<string, unknown> = {};
          for (const featureId of featureIds) {
            if (values[featureId] !== undefined) {
              filtered[featureId] = values[featureId];
            }
          }
          result[entityId] = filtered;
        }
      }
      return result;
    },

    async getStats(): Promise<FeatureStoreStats> {
      if (!initialized) {
        throw new Error('Feature Store client not initialized');
      }
      let totalFeatureValues = 0;
      for (const values of featureValues.values()) {
        totalFeatureValues += values.size;
      }

      return {
        totalEntities: entityTypes.size,
        totalFeatures: Array.from(entityTypes.values()).reduce(
          (sum, et) => sum + et.features.length, 0
        ),
        totalFeatureValues,
        storageBytes: totalFeatureValues * 1024, // Estimate
        lastIngestionTime: new Date(),
        featureFreshness: {}
      };
    },

    async getFeatureFreshness(entityTypeId: string): Promise<Record<string, FeatureFreshness>> {
      if (!initialized) {
        throw new Error('Feature Store client not initialized');
      }
      const entityType = entityTypes.get(entityTypeId);
      if (!entityType) {
        return {};
      }

      const freshness: Record<string, FeatureFreshness> = {};
      for (const feature of entityType.features) {
        freshness[feature.name] = {
          featureName: feature.name,
          lastUpdateTime: new Date(),
          ageSeconds: 0,
          isStale: false
        };
      }
      return freshness;
    },

    async updateMonitoringConfig(
      entityTypeId: string,
      config: FeatureMonitoringConfig
    ): Promise<void> {
      if (!initialized) {
        throw new Error('Feature Store client not initialized');
      }
      const entityType = entityTypes.get(entityTypeId);
      if (!entityType) {
        throw new Error(`Entity type ${entityTypeId} not found`);
      }
      logger.info('Updating monitoring config', { entityTypeId });
      entityType.monitoringConfig = config;
    },

    async close(): Promise<void> {
      logger.info('Closing Feature Store client');
      initialized = false;
    }
  };
}

/**
 * Create default logger
 */
function createDefaultLogger(): FeatureStoreLogger {
  return {
    info: (message: string, metadata?: Record<string, unknown>) => {
      _logger.info(`[FeatureStore INFO] ${message}`, metadata || '');
    },
    warn: (message: string, metadata?: Record<string, unknown>) => {
      _logger.warn(`[FeatureStore WARN] ${message}`, metadata || '');
    },
    error: (message: string, metadata?: Record<string, unknown>) => {
      _logger.error(`[FeatureStore ERROR] ${message}`, metadata || '');
    },
    debug: (message: string, metadata?: Record<string, unknown>) => {
      _logger.debug(`[FeatureStore DEBUG] ${message}`, metadata || '');
    }
  };
}

/**
 * Feature engineering utilities for financial data
 */
export class FeatureEngineer {
  /**
   * Extract features from a transaction for categorization
   */
  static extractTransactionCategorizationFeatures(
    transaction: Record<string, unknown>
  ): Record<string, unknown> {
    const amount = typeof transaction.amount === 'number' ? transaction.amount : 0;
    const date = transaction.date instanceof Date 
      ? transaction.date 
      : new Date(transaction.date as string);
    
    return {
      transaction_amount: amount,
      transaction_hour: date.getHours(),
      transaction_day_of_week: date.getDay(),
      merchant_name: (transaction.merchant_name as string)?.toLowerCase() || '',
      merchant_category_code: (transaction.merchant_category_code as string) || '',
      is_recurring: Boolean(transaction.is_recurring),
      days_since_last_transaction: typeof transaction.days_since_last_transaction === 'number' 
        ? transaction.days_since_last_transaction 
        : -1,
      transaction_count_30d: typeof transaction.transaction_count_30d === 'number' 
        ? transaction.transaction_count_30d 
        : 0,
      avg_transaction_amount_30d: typeof transaction.avg_transaction_amount_30d === 'number' 
        ? transaction.avg_transaction_amount_30d 
        : 0,
      category_keywords: Array.isArray(transaction.category_keywords) 
        ? transaction.category_keywords 
        : []
    };
  }

  /**
   * Extract features for anomaly detection
   */
  static extractAnomalyDetectionFeatures(
    transaction: Record<string, unknown>,
    userHistory: Record<string, unknown>
  ): Record<string, unknown> {
    const amount = typeof transaction.amount === 'number' ? transaction.amount : 0;
    const userAvgAmount = typeof userHistory.avg_amount === 'number' ? userHistory.avg_amount : 0;
    const userStdAmount = typeof userHistory.std_amount === 'number' ? userHistory.std_amount : 1;
    
    const zscore = userStdAmount > 0 
      ? (amount - userAvgAmount) / userStdAmount 
      : 0;

    return {
      transaction_amount: amount,
      amount_zscore: zscore,
      time_since_last_transaction: typeof transaction.time_since_last_transaction === 'number' 
        ? transaction.time_since_last_transaction 
        : 0,
      is_unusual_merchant: Boolean(transaction.is_unusual_merchant),
      is_unusual_location: Boolean(transaction.is_unusual_location),
      is_unusual_time: Boolean(transaction.is_unusual_time),
      transaction_velocity_1h: typeof transaction.transaction_velocity_1h === 'number' 
        ? transaction.transaction_velocity_1h 
        : 0,
      transaction_velocity_24h: typeof transaction.transaction_velocity_24h === 'number' 
        ? transaction.transaction_velocity_24h 
        : 0,
      amount_velocity_24h: typeof transaction.amount_velocity_24h === 'number' 
        ? transaction.amount_velocity_24h 
        : 0,
      device_fingerprint: (transaction.device_fingerprint as string) || ''
    };
  }

  /**
   * Extract features for spending prediction
   */
  static extractSpendingPredictionFeatures(
    userData: Record<string, unknown>
  ): Record<string, unknown> {
    const monthlyIncome = typeof userData.monthly_income === 'number' ? userData.monthly_income : 0;
    const monthlyExpenses = typeof userData.monthly_expenses === 'number' ? userData.monthly_expenses : 0;
    const savingsRate = monthlyIncome > 0 
      ? (monthlyIncome - monthlyExpenses) / monthlyIncome 
      : 0;

    return {
      monthly_income: monthlyIncome,
      monthly_expenses: monthlyExpenses,
      savings_rate: Math.max(0, Math.min(1, savingsRate)),
      spending_trend_3m: typeof userData.spending_trend_3m === 'number' 
        ? userData.spending_trend_3m 
        : 0,
      spending_trend_6m: typeof userData.spending_trend_6m === 'number' 
        ? userData.spending_trend_6m 
        : 0,
      category_spending_ratios: Array.isArray(userData.category_spending_ratios) 
        ? userData.category_spending_ratios 
        : [],
      recurring_expenses_ratio: typeof userData.recurring_expenses_ratio === 'number' 
        ? userData.recurring_expenses_ratio 
        : 0,
      discretionary_spending_ratio: typeof userData.discretionary_spending_ratio === 'number' 
        ? userData.discretionary_spending_ratio 
        : 0,
      seasonal_factor: typeof userData.seasonal_factor === 'number' 
        ? userData.seasonal_factor 
        : 1,
      life_event_indicator: (userData.life_event_indicator as string) || 'none'
    };
  }
}
