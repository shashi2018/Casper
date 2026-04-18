/**
 * Casper Vertex AI ML Infrastructure - Configuration
 *
 * Configuration management for the Vertex AI ML infrastructure including
 * environment variable handling, validation, and default settings.
 *
 * @module @casper/ml/config
 */

import {
  VertexAIConfig,
  VertexAIRegion,
  ModelType,
  DeploymentStrategy,
  FeatureIngestionMode,
  TrainingTriggerType,
  SignificanceTestType,
  MetricType,
  AlertChannel,
  AlertSeverity,
  TrainingPipelineConfig,
  ModelDeploymentConfig,
  ModelMonitoringConfig,
  ABTestConfig,
  TrainingTriggerConfig,
  PerformanceThreshold
} from '../types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Environment variable names for ML configuration
 */
export const MLEnvVars = {
  /** GCP Project ID */
  PROJECT_ID: 'GCP_PROJECT_ID',
  /** Vertex AI Region */
  REGION: 'VERTEX_AI_REGION',
  /** Vertex AI API Endpoint */
  API_ENDPOINT: 'VERTEX_AI_API_ENDPOINT',
  /** BigQuery Dataset ID for ML data */
  BIGQUERY_DATASET_ID: 'ML_BIGQUERY_DATASET_ID',
  /** GCS Bucket for pipeline artifacts */
  PIPELINE_ROOT_GCS_URI: 'ML_PIPELINE_ROOT_GCS_URI',
  /** Feature Store ID */
  FEATURE_STORE_ID: 'ML_FEATURE_STORE_ID',
  /** Training Service Account */
  TRAINING_SERVICE_ACCOUNT: 'ML_TRAINING_SERVICE_ACCOUNT',
  /** Prediction Service Account */
  PREDICTION_SERVICE_ACCOUNT: 'ML_PREDICTION_SERVICE_ACCOUNT',
  /** Model display name prefix */
  MODEL_DISPLAY_NAME_PREFIX: 'ML_MODEL_DISPLAY_NAME_PREFIX',
  /** Endpoint display name prefix */
  ENDPOINT_DISPLAY_NAME_PREFIX: 'ML_ENDPOINT_DISPLAY_NAME_PREFIX',
  /** Encryption Key ID for ML data */
  ENCRYPTION_KEY_ID: 'ML_ENCRYPTION_KEY_ID',
  /** Log level */
  LOG_LEVEL: 'ML_LOG_LEVEL',
  /** Enable automated retraining */
  ENABLE_AUTO_RETRAINING: 'ML_ENABLE_AUTO_RETRAINING',
  /** Enable A/B testing */
  ENABLE_AB_TESTING: 'ML_ENABLE_AB_TESTING',
  /** Enable model monitoring */
  ENABLE_MONITORING: 'ML_ENABLE_MONITORING'
} as const;

/**
 * Supported Vertex AI regions
 */
export const VERTEX_AI_REGIONS: VertexAIRegion[] = [
  {
    name: 'us-central1',
    displayName: 'Iowa, USA',
    isPrimary: true
  },
  {
    name: 'us-east1',
    displayName: 'South Carolina, USA',
    isPrimary: false
  },
  {
    name: 'us-east4',
    displayName: 'Northern Virginia, USA',
    isPrimary: false
  },
  {
    name: 'europe-west1',
    displayName: 'Belgium',
    isPrimary: false
  },
  {
    name: 'europe-west4',
    displayName: 'Netherlands',
    isPrimary: false
  },
  {
    name: 'asia-east1',
    displayName: 'Taiwan',
    isPrimary: false
  },
  {
    name: 'asia-northeast1',
    displayName: 'Tokyo, Japan',
    isPrimary: false
  }
];

/**
 * Default configuration values
 */
const DEFAULT_CONFIG = {
  region: 'us-central1',
  apiEndpoint: 'us-central1-aiplatform.googleapis.com',
  modelDisplayNamePrefix: 'casper',
  endpointDisplayNamePrefix: 'casper-endpoint',
  pipelineRootGcsUri: 'gs://casper-ml-pipeline-artifacts',
  bigQueryDatasetId: 'casper_ml_data',
  trainingServiceAccount: 'casper-ml-training@PROJECT_ID.iam.gserviceaccount.com',
  predictionServiceAccount: 'casper-ml-prediction@PROJECT_ID.iam.gserviceaccount.com',
  logLevel: 'info',
  enableAutoRetraining: true,
  enableABTesting: true,
  enableMonitoring: true
};

/**
 * Get environment variable with fallback
 */
function getEnvVar(name: string, fallback?: string): string | undefined {
  return process.env[name] || fallback;
}

/**
 * Get numeric environment variable
 */
function getEnvNumber(name: string, fallback: number): number {
  const value = process.env[name];
  if (value === undefined) return fallback;
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? fallback : parsed;
}

/**
 * Get boolean environment variable
 */
function getEnvBool(name: string, fallback: boolean): boolean {
  const value = process.env[name];
  if (value === undefined) return fallback;
  return value.toLowerCase() === 'true' || value === '1';
}

/**
 * Build Vertex AI configuration from environment variables
 */
export function buildConfig(): VertexAIConfig {
  const projectId = getEnvVar(MLEnvVars.PROJECT_ID);
  if (!projectId) {
    throw new Error(`${MLEnvVars.PROJECT_ID} environment variable is required`);
  }

  const region = getEnvVar(MLEnvVars.REGION, DEFAULT_CONFIG.region)!;
  
  return {
    projectId,
    region,
    apiEndpoint: getEnvVar(MLEnvVars.API_ENDPOINT, `${region}-aiplatform.googleapis.com`)!,
    datasetId: getEnvVar(MLEnvVars.BIGQUERY_DATASET_ID),
    modelDisplayNamePrefix: getEnvVar(MLEnvVars.MODEL_DISPLAY_NAME_PREFIX, DEFAULT_CONFIG.modelDisplayNamePrefix)!,
    endpointDisplayNamePrefix: getEnvVar(MLEnvVars.ENDPOINT_DISPLAY_NAME_PREFIX, DEFAULT_CONFIG.endpointDisplayNamePrefix)!,
    pipelineRootGcsUri: getEnvVar(MLEnvVars.PIPELINE_ROOT_GCS_URI, DEFAULT_CONFIG.pipelineRootGcsUri)!,
    featureStoreId: getEnvVar(MLEnvVars.FEATURE_STORE_ID),
    bigQueryDatasetId: getEnvVar(MLEnvVars.BIGQUERY_DATASET_ID, DEFAULT_CONFIG.bigQueryDatasetId)!,
    trainingServiceAccount: getEnvVar(MLEnvVars.TRAINING_SERVICE_ACCOUNT, DEFAULT_CONFIG.trainingServiceAccount.replace('PROJECT_ID', projectId))!,
    predictionServiceAccount: getEnvVar(MLEnvVars.PREDICTION_SERVICE_ACCOUNT, DEFAULT_CONFIG.predictionServiceAccount.replace('PROJECT_ID', projectId))!,
  };
}

/**
 * Validate Vertex AI configuration
 */
export function validateConfig(config: VertexAIConfig): string[] {
  const errors: string[] = [];

  if (!config.projectId) {
    errors.push('projectId is required');
  }

  if (!config.region) {
    errors.push('region is required');
  } else {
    const validRegions = VERTEX_AI_REGIONS.map(r => r.name);
    if (!validRegions.includes(config.region)) {
      errors.push(`Invalid region: ${config.region}. Valid regions: ${validRegions.join(', ')}`);
    }
  }

  if (!config.pipelineRootGcsUri || !config.pipelineRootGcsUri.startsWith('gs://')) {
    errors.push('pipelineRootGcsUri must be a valid GCS URI (gs://...)');
  }

  if (!config.bigQueryDatasetId) {
    errors.push('bigQueryDatasetId is required');
  }

  if (!config.trainingServiceAccount) {
    errors.push('trainingServiceAccount is required');
  }

  if (!config.predictionServiceAccount) {
    errors.push('predictionServiceAccount is required');
  }

  return errors;
}

/**
 * Default training pipeline configurations for each model type
 */
export const DEFAULT_TRAINING_PIPELINES: Record<ModelType, Partial<TrainingPipelineConfig>> = {
  [ModelType.TRANSACTION_CATEGORIZATION]: {
    displayName: 'Transaction Categorization Pipeline',
    budgetMilliNodeHours: 8000,
    optimizationObjective: 'MAXIMIZE_VALIDATION_ACCURACY',
    hyperparameterTuning: {
      maxTrialCount: 20,
      parallelTrialCount: 4,
      searchAlgorithm: 'bayesian',
      metric: 'validation-accuracy',
      metricGoal: 'maximize',
      hyperparameters: [
        {
          parameterName: 'learning_rate',
          type: 'double',
          scaleType: 'log',
          minValue: 0.0001,
          maxValue: 0.1
        },
        {
          parameterName: 'num_layers',
          type: 'integer',
          minValue: 2,
          maxValue: 8,
          stepSize: 1
        },
        {
          parameterName: 'batch_size',
          type: 'categorical',
          values: ['32', '64', '128', '256']
        }
      ]
    }
  },
  [ModelType.ANOMALY_DETECTION]: {
    displayName: 'Anomaly Detection Pipeline',
    budgetMilliNodeHours: 10000,
    optimizationObjective: 'MINIMIZE_VALIDATION_LOSS',
    hyperparameterTuning: {
      maxTrialCount: 25,
      parallelTrialCount: 5,
      searchAlgorithm: 'bayesian',
      metric: 'validation-loss',
      metricGoal: 'minimize',
      hyperparameters: [
        {
          parameterName: 'contamination',
          type: 'double',
          scaleType: 'unit-linear',
          minValue: 0.01,
          maxValue: 0.15
        },
        {
          parameterName: 'n_estimators',
          type: 'integer',
          minValue: 50,
          maxValue: 500,
          stepSize: 50
        }
      ]
    }
  },
  [ModelType.SPENDING_PREDICTION]: {
    displayName: 'Spending Prediction Pipeline',
    budgetMilliNodeHours: 12000,
    optimizationObjective: 'MINIMIZE_RMSE',
    hyperparameterTuning: {
      maxTrialCount: 30,
      parallelTrialCount: 5,
      searchAlgorithm: 'bayesian',
      metric: 'rmse',
      metricGoal: 'minimize',
      hyperparameters: [
        {
          parameterName: 'learning_rate',
          type: 'double',
          scaleType: 'log',
          minValue: 0.001,
          maxValue: 0.5
        },
        {
          parameterName: 'max_depth',
          type: 'integer',
          minValue: 3,
          maxValue: 15,
          stepSize: 1
        },
        {
          parameterName: 'n_estimators',
          type: 'integer',
          minValue: 100,
          maxValue: 1000,
          stepSize: 100
        }
      ]
    }
  },
  [ModelType.BUDGET_RECOMMENDATION]: {
    displayName: 'Budget Recommendation Pipeline',
    budgetMilliNodeHours: 8000,
    optimizationObjective: 'MAXIMIZE_VALIDATION_ACCURACY',
    hyperparameterTuning: {
      maxTrialCount: 20,
      parallelTrialCount: 4,
      searchAlgorithm: 'bayesian',
      metric: 'validation-accuracy',
      metricGoal: 'maximize',
      hyperparameters: [
        {
          parameterName: 'learning_rate',
          type: 'double',
          scaleType: 'log',
          minValue: 0.0001,
          maxValue: 0.1
        },
        {
          parameterName: 'num_factors',
          type: 'integer',
          minValue: 8,
          maxValue: 64,
          stepSize: 8
        }
      ]
    }
  },
  [ModelType.INVESTMENT_SUGGESTION]: {
    displayName: 'Investment Suggestion Pipeline',
    budgetMilliNodeHours: 15000,
    optimizationObjective: 'MAXIMIZE_VALIDATION_ACCURACY',
    hyperparameterTuning: {
      maxTrialCount: 25,
      parallelTrialCount: 5,
      searchAlgorithm: 'bayesian',
      metric: 'validation-accuracy',
      metricGoal: 'maximize',
      hyperparameters: [
        {
          parameterName: 'learning_rate',
          type: 'double',
          scaleType: 'log',
          minValue: 0.0001,
          maxValue: 0.1
        },
        {
          parameterName: 'hidden_units',
          type: 'categorical',
          values: ['64,32', '128,64', '256,128', '512,256']
        }
      ]
    }
  }
};

/**
 * Default model deployment configurations
 */
export const DEFAULT_DEPLOYMENT_CONFIGS: Record<ModelType, Partial<ModelDeploymentConfig>> = {
  [ModelType.TRANSACTION_CATEGORIZATION]: {
    strategy: DeploymentStrategy.BLUE_GREEN,
    machineType: 'n1-standard-4',
    minReplicaCount: 1,
    maxReplicaCount: 5,
    autoScalingCpuTarget: 0.7,
    timeoutSeconds: 300,
    rollback: {
      enabled: true,
      performanceThreshold: 0.85,
      monitoringWindowSeconds: 300
    }
  },
  [ModelType.ANOMALY_DETECTION]: {
    strategy: DeploymentStrategy.CANARY,
    machineType: 'n1-standard-4',
    minReplicaCount: 1,
    maxReplicaCount: 3,
    autoScalingCpuTarget: 0.6,
    timeoutSeconds: 300,
    rollback: {
      enabled: true,
      performanceThreshold: 0.90,
      monitoringWindowSeconds: 600
    }
  },
  [ModelType.SPENDING_PREDICTION]: {
    strategy: DeploymentStrategy.BLUE_GREEN,
    machineType: 'n1-standard-8',
    minReplicaCount: 1,
    maxReplicaCount: 5,
    autoScalingCpuTarget: 0.7,
    timeoutSeconds: 600,
    rollback: {
      enabled: true,
      performanceThreshold: 0.80,
      monitoringWindowSeconds: 300
    }
  },
  [ModelType.BUDGET_RECOMMENDATION]: {
    strategy: DeploymentStrategy.DIRECT,
    machineType: 'n1-standard-2',
    minReplicaCount: 1,
    maxReplicaCount: 3,
    autoScalingCpuTarget: 0.8,
    timeoutSeconds: 300,
    rollback: {
      enabled: true,
      performanceThreshold: 0.75,
      monitoringWindowSeconds: 600
    }
  },
  [ModelType.INVESTMENT_SUGGESTION]: {
    strategy: DeploymentStrategy.CANARY,
    machineType: 'n1-standard-4',
    minReplicaCount: 1,
    maxReplicaCount: 3,
    autoScalingCpuTarget: 0.7,
    timeoutSeconds: 300,
    rollback: {
      enabled: true,
      performanceThreshold: 0.80,
      monitoringWindowSeconds: 900
    }
  }
};

/**
 * Default model monitoring configurations
 */
export const DEFAULT_MONITORING_CONFIGS: Record<ModelType, Partial<ModelMonitoringConfig>> = {
  [ModelType.TRANSACTION_CATEGORIZATION]: {
    enabled: true,
    monitoringIntervalSeconds: 3600,
    dataDriftConfig: {
      enabled: true,
      algorithm: 'ks-test',
      threshold: 0.05,
      comparisonWindowSeconds: 86400,
      minSampleSize: 1000
    },
    performanceConfig: {
      enabled: true,
      monitoredMetrics: [MetricType.ACCURACY, MetricType.F1_SCORE, MetricType.PREDICTION_LATENCY],
      thresholds: {
        [MetricType.ACCURACY]: { lower: 0.85, alertSeverity: AlertSeverity.WARNING, action: 'retrain' },
        [MetricType.F1_SCORE]: { lower: 0.80, alertSeverity: AlertSeverity.WARNING, action: 'retrain' },
        [MetricType.PREDICTION_LATENCY]: { upper: 500, alertSeverity: AlertSeverity.WARNING }
      } as Record<MetricType, PerformanceThreshold>,
      evaluationIntervalSeconds: 3600
    },
    predictionSamplingConfig: {
      enabled: true,
      sampleRate: 0.1,
      maxSamplesPerHour: 10000,
      storageDestination: 'gs://casper-ml-prediction-samples'
    },
    alertConfig: {
      enabled: true,
      channels: [AlertChannel.CLOUD_MONITORING, AlertChannel.EMAIL],
      cooldownSeconds: 1800
    },
    loggingConfig: {
      enabled: true,
      level: 'info',
      destination: 'cloud-logging',
      retentionDays: 30,
      logRequestPayloads: false,
      logResponsePayloads: false
    }
  },
  [ModelType.ANOMALY_DETECTION]: {
    enabled: true,
    monitoringIntervalSeconds: 1800,
    dataDriftConfig: {
      enabled: true,
      algorithm: 'psi',
      threshold: 0.1,
      comparisonWindowSeconds: 43200,
      minSampleSize: 500
    },
    performanceConfig: {
      enabled: true,
      monitoredMetrics: [MetricType.PRECISION, MetricType.RECALL, MetricType.ERROR_RATE],
      thresholds: {
        [MetricType.PRECISION]: { lower: 0.90, alertSeverity: AlertSeverity.CRITICAL, action: 'alert' },
        [MetricType.RECALL]: { lower: 0.85, alertSeverity: AlertSeverity.CRITICAL, action: 'alert' },
        [MetricType.ERROR_RATE]: { upper: 0.05, alertSeverity: AlertSeverity.CRITICAL, action: 'stop-serving' }
      } as Record<MetricType, PerformanceThreshold>,
      evaluationIntervalSeconds: 1800
    },
    alertConfig: {
      enabled: true,
      channels: [AlertChannel.CLOUD_MONITORING, AlertChannel.EMAIL, AlertChannel.PAGERDUTY],
      cooldownSeconds: 900
    },
    loggingConfig: {
      enabled: true,
      level: 'debug',
      destination: 'cloud-logging',
      retentionDays: 90,
      logRequestPayloads: true,
      logResponsePayloads: true
    }
  },
  [ModelType.SPENDING_PREDICTION]: {
    enabled: true,
    monitoringIntervalSeconds: 7200,
    dataDriftConfig: {
      enabled: true,
      algorithm: 'ks-test',
      threshold: 0.05,
      comparisonWindowSeconds: 86400,
      minSampleSize: 2000
    },
    performanceConfig: {
      enabled: true,
      monitoredMetrics: [MetricType.RMSE, MetricType.MAE, MetricType.PREDICTION_LATENCY],
      thresholds: {
        [MetricType.RMSE]: { upper: 100, alertSeverity: AlertSeverity.WARNING, action: 'retrain' },
        [MetricType.MAE]: { upper: 50, alertSeverity: AlertSeverity.WARNING },
        [MetricType.PREDICTION_LATENCY]: { upper: 1000, alertSeverity: AlertSeverity.WARNING }
      } as Record<MetricType, PerformanceThreshold>,
      evaluationIntervalSeconds: 7200
    },
    alertConfig: {
      enabled: true,
      channels: [AlertChannel.CLOUD_MONITORING, AlertChannel.EMAIL],
      cooldownSeconds: 3600
    },
    loggingConfig: {
      enabled: true,
      level: 'info',
      destination: 'cloud-logging',
      retentionDays: 30,
      logRequestPayloads: false,
      logResponsePayloads: false
    }
  },
  [ModelType.BUDGET_RECOMMENDATION]: {
    enabled: true,
    monitoringIntervalSeconds: 86400,
    dataDriftConfig: {
      enabled: true,
      algorithm: 'jensen-shannon',
      threshold: 0.1,
      comparisonWindowSeconds: 604800,
      minSampleSize: 5000
    },
    performanceConfig: {
      enabled: true,
      monitoredMetrics: [MetricType.ACCURACY, MetricType.F1_SCORE],
      thresholds: {
        [MetricType.ACCURACY]: { lower: 0.75, alertSeverity: AlertSeverity.WARNING, action: 'retrain' },
        [MetricType.F1_SCORE]: { lower: 0.70, alertSeverity: AlertSeverity.WARNING }
      } as Record<MetricType, PerformanceThreshold>,
      evaluationIntervalSeconds: 86400
    },
    alertConfig: {
      enabled: true,
      channels: [AlertChannel.CLOUD_MONITORING],
      cooldownSeconds: 7200
    },
    loggingConfig: {
      enabled: true,
      level: 'info',
      destination: 'cloud-logging',
      retentionDays: 30,
      logRequestPayloads: false,
      logResponsePayloads: false
    }
  },
  [ModelType.INVESTMENT_SUGGESTION]: {
    enabled: true,
    monitoringIntervalSeconds: 86400,
    dataDriftConfig: {
      enabled: true,
      algorithm: 'wasserstein',
      threshold: 0.05,
      comparisonWindowSeconds: 604800,
      minSampleSize: 1000
    },
    performanceConfig: {
      enabled: true,
      monitoredMetrics: [MetricType.ACCURACY, MetricType.PRECISION],
      thresholds: {
        [MetricType.ACCURACY]: { lower: 0.70, alertSeverity: AlertSeverity.WARNING, action: 'retrain' },
        [MetricType.PRECISION]: { lower: 0.75, alertSeverity: AlertSeverity.WARNING }
      } as Record<MetricType, PerformanceThreshold>,
      evaluationIntervalSeconds: 86400
    },
    alertConfig: {
      enabled: true,
      channels: [AlertChannel.CLOUD_MONITORING, AlertChannel.EMAIL],
      cooldownSeconds: 7200
    },
    loggingConfig: {
      enabled: true,
      level: 'info',
      destination: 'cloud-logging',
      retentionDays: 60,
      logRequestPayloads: false,
      logResponsePayloads: false
    }
  }
};

/**
 * Default training trigger configurations
 */
export const DEFAULT_TRAINING_TRIGGERS: TrainingTriggerConfig[] = [
  {
    id: 'scheduled-weekly-retrain',
    type: TrainingTriggerType.SCHEDULED,
    modelTypes: [
      ModelType.TRANSACTION_CATEGORIZATION,
      ModelType.SPENDING_PREDICTION,
      ModelType.BUDGET_RECOMMENDATION
    ],
    config: {
      cronExpression: '0 2 * * 0' // Every Sunday at 2 AM
    },
    enabled: true,
    cooldownSeconds: 86400,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'data-drift-trigger',
    type: TrainingTriggerType.DATA_DRIFT,
    modelTypes: [
      ModelType.TRANSACTION_CATEGORIZATION,
      ModelType.ANOMALY_DETECTION,
      ModelType.SPENDING_PREDICTION
    ],
    config: {
      driftThreshold: 0.1
    },
    enabled: true,
    cooldownSeconds: 172800, // 2 days
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'performance-degradation-trigger',
    type: TrainingTriggerType.PERFORMANCE_DEGRADATION,
    modelTypes: Object.values(ModelType),
    config: {
      performanceThreshold: 0.80
    },
    enabled: true,
    cooldownSeconds: 86400,
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'data-volume-trigger',
    type: TrainingTriggerType.DATA_VOLUME,
    modelTypes: [
      ModelType.TRANSACTION_CATEGORIZATION,
      ModelType.ANOMALY_DETECTION
    ],
    config: {
      minNewSamples: 10000,
      timeWindowSeconds: 604800 // 1 week
    },
    enabled: true,
    cooldownSeconds: 259200, // 3 days
    createdAt: new Date(),
    updatedAt: new Date()
  }
];

/**
 * Default A/B testing configuration template
 */
export const DEFAULT_AB_TEST_CONFIG: Partial<ABTestConfig> = {
  significanceLevel: 0.05,
  significanceTestType: SignificanceTestType.T_TEST,
  primaryMetric: MetricType.ACCURACY,
  secondaryMetrics: [MetricType.F1_SCORE, MetricType.PREDICTION_LATENCY],
  minSampleSize: 1000,
  autoStop: {
    enabled: true,
    minDurationSeconds: 86400, // 1 day minimum
    significanceThreshold: 0.01,
    minImprovementThreshold: 0.05
  }
};

/**
 * Get log level from environment
 */
export function getLogLevel(): string {
  return getEnvVar(MLEnvVars.LOG_LEVEL, DEFAULT_CONFIG.logLevel)!;
}

/**
 * Check if auto-retraining is enabled
 */
export function isAutoRetrainingEnabled(): boolean {
  return getEnvBool(MLEnvVars.ENABLE_AUTO_RETRAINING, DEFAULT_CONFIG.enableAutoRetraining);
}

/**
 * Check if A/B testing is enabled
 */
export function isABTestingEnabled(): boolean {
  return getEnvBool(MLEnvVars.ENABLE_AB_TESTING, DEFAULT_CONFIG.enableABTesting);
}

/**
 * Check if monitoring is enabled
 */
export function isMonitoringEnabled(): boolean {
  return getEnvBool(MLEnvVars.ENABLE_MONITORING, DEFAULT_CONFIG.enableMonitoring);
}

/**
 * Build GCS URI for model artifacts
 */
export function getModelArtifactsUri(modelType: ModelType, version: string): string {
  const config = buildConfig();
  return `${config.pipelineRootGcsUri}/models/${modelType}/${version}`;
}

/**
 * Build BigQuery URI for training data
 */
export function getTrainingDataUri(modelType: ModelType, split: 'train' | 'validation' | 'test'): string {
  const config = buildConfig();
  return `bq://${config.projectId}.${config.bigQueryDatasetId}.${modelType}_${split}`;
}

/**
 * Build feature store entity type ID for a model type
 */
export function getFeatureStoreEntityTypeId(modelType: ModelType): string {
  return `casper_${modelType.replace(/-/g, '_')}_features`;
}
