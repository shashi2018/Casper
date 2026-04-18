/**
 * Casper Vertex AI ML Infrastructure - Type Definitions
 * 
 * Comprehensive TypeScript interfaces and types for the Vertex AI ML
 * infrastructure including model training, feature store, deployment,
 * A/B testing, and monitoring.
 * 
 * @module @casper/ml/types
 */

/**
 * ML Model types supported in the Casper financial assistant
 */
export enum ModelType {
  /** Transaction categorization model */
  TRANSACTION_CATEGORIZATION = 'transaction-categorization',
  /** Anomaly detection for fraud/spending patterns */
  ANOMALY_DETECTION = 'anomaly-detection',
  /** Spending prediction and forecasting */
  SPENDING_PREDICTION = 'spending-prediction',
  /** Budget recommendation model */
  BUDGET_RECOMMENDATION = 'budget-recommendation',
  /** Investment suggestion model */
  INVESTMENT_SUGGESTION = 'investment-suggestion'
}

/**
 * Model deployment status
 */
export enum ModelStatus {
  /** Model is being trained */
  TRAINING = 'training',
  /** Model training completed successfully */
  TRAINED = 'trained',
  /** Model is being deployed */
  DEPLOYING = 'deploying',
  /** Model is deployed and serving */
  DEPLOYED = 'deployed',
  /** Model deployment failed */
  DEPLOYMENT_FAILED = 'deployment-failed',
  /** Model training failed */
  TRAINING_FAILED = 'training-failed',
  /** Model is being rolled back */
  ROLLING_BACK = 'rolling-back',
  /** Model has been rolled back */
  ROLLED_BACK = 'rolled-back',
  /** Model is deprecated */
  DEPRECATED = 'deprecated',
  /** Model is archived */
  ARCHIVED = 'archived'
}

/**
 * Model deployment strategy
 */
export enum DeploymentStrategy {
  /** Replace existing model immediately */
  DIRECT = 'direct',
  /** Blue-green deployment with traffic switching */
  BLUE_GREEN = 'blue-green',
  /** Canary deployment with gradual traffic shift */
  CANARY = 'canary',
  /** A/B testing with traffic splitting */
  AB_TESTING = 'ab-testing'
}

/**
 * Feature data types for Vertex AI Feature Store
 */
export enum FeatureValueType {
  /** 64-bit floating point number */
  DOUBLE = 'DOUBLE',
  /** 64-bit integer */
  INT64 = 'INT64',
  /** String value */
  STRING = 'STRING',
  /** Boolean value */
  BOOL = 'BOOL',
  /** Timestamp value */
  TIMESTAMP = 'TIMESTAMP',
  /** Array of doubles */
  DOUBLE_ARRAY = 'DOUBLE_ARRAY',
  /** Array of strings */
  STRING_ARRAY = 'STRING_ARRAY',
  /** Bytes value */
  BYTES = 'BYTES'
}

/**
 * Feature ingestion mode
 */
export enum FeatureIngestionMode {
  /** Batch ingestion from BigQuery/GCS */
  BATCH = 'BATCH',
  /** Real-time streaming ingestion */
  STREAMING = 'STREAMING',
  /** Hybrid mode supporting both batch and streaming */
  HYBRID = 'HYBRID'
}

/**
 * Model training trigger type
 */
export enum TrainingTriggerType {
  /** Manual trigger */
  MANUAL = 'manual',
  /** Scheduled trigger based on time interval */
  SCHEDULED = 'scheduled',
  /** Data drift detected trigger */
  DATA_DRIFT = 'data-drift',
  /** Performance degradation trigger */
  PERFORMANCE_DEGRADATION = 'performance-degradation',
  /** New data volume threshold reached */
  DATA_VOLUME = 'data-volume'
}

/**
 * A/B testing experiment status
 */
export enum ExperimentStatus {
  /** Experiment is being set up */
  SETTING_UP = 'setting-up',
  /** Experiment is running */
  RUNNING = 'running',
  /** Experiment has completed */
  COMPLETED = 'completed',
  /** Experiment was stopped early */
  STOPPED = 'stopped',
  /** Experiment failed */
  FAILED = 'failed',
  /** Winner has been selected */
  WINNER_SELECTED = 'winner-selected'
}

/**
 * Statistical significance test type
 */
export enum SignificanceTestType {
  /** Two-sample t-test */
  T_TEST = 't-test',
  /** Chi-squared test */
  CHI_SQUARED = 'chi-squared',
  /** Mann-Whitney U test */
  MANN_WHITNEY = 'mann-whitney',
  /** Bayesian test */
  BAYESIAN = 'bayesian'
}

/**
 * Monitoring metric types
 */
export enum MetricType {
  /** Prediction latency in milliseconds */
  PREDICTION_LATENCY = 'prediction-latency',
  /** Prediction throughput per second */
  PREDICTION_THROUGHPUT = 'prediction-throughput',
  /** Model accuracy */
  ACCURACY = 'accuracy',
  /** Model precision */
  PRECISION = 'precision',
  /** Model recall */
  RECALL = 'recall',
  /** F1 score */
  F1_SCORE = 'f1-score',
  /** ROC AUC score */
  ROC_AUC = 'roc-auc',
  /** Mean absolute error */
  MAE = 'mae',
  /** Mean squared error */
  MSE = 'mse',
  /** Root mean squared error */
  RMSE = 'rmse',
  /** Log loss */
  LOG_LOSS = 'log-loss',
  /** Data drift score */
  DATA_DRIFT_SCORE = 'data-drift-score',
  /** Feature attribution skew */
  FEATURE_SKEW = 'feature-skew',
  /** Prediction drift */
  PREDICTION_DRIFT = 'prediction-drift',
  /** Error rate */
  ERROR_RATE = 'error-rate'
}

/**
 * Alert severity levels
 */
export enum AlertSeverity {
  /** Low priority informational alert */
  INFO = 'info',
  /** Warning that may need attention */
  WARNING = 'warning',
  /** Critical alert requiring immediate action */
  CRITICAL = 'critical',
  /** Emergency alert for system failure */
  EMERGENCY = 'emergency'
}

/**
 * Vertex AI region configuration
 */
export interface VertexAIRegion {
  /** Region name (e.g., 'us-central1') */
  name: string;
  /** Region display name */
  displayName: string;
  /** Whether this region is the primary region */
  isPrimary: boolean;
}

/**
 * Vertex AI configuration
 */
export interface VertexAIConfig {
  /** GCP project ID */
  projectId: string;
  /** Vertex AI region */
  region: string;
  /** Vertex AI API endpoint */
  apiEndpoint: string;
  /** Dataset ID for training data */
  datasetId?: string;
  /** Model display name prefix */
  modelDisplayNamePrefix: string;
  /** Endpoint display name prefix */
  endpointDisplayNamePrefix: string;
  /** Pipeline root GCS URI */
  pipelineRootGcsUri: string;
  /** Feature store ID */
  featureStoreId?: string;
  /** BigQuery dataset for ML data */
  bigQueryDatasetId: string;
  /** Training service account */
  trainingServiceAccount: string;
  /** Prediction service account */
  predictionServiceAccount: string;
}

/**
 * Model version information
 */
export interface ModelVersion {
  /** Version string (semver format) */
  version: string;
  /** Vertex AI model resource name */
  modelName: string;
  /** Model ID in Vertex AI */
  modelId: string;
  /** Model status */
  status: ModelStatus;
  /** Model type */
  modelType: ModelType;
  /** Training job ID */
  trainingJobId?: string;
  /** Pipeline job ID */
  pipelineJobId?: string;
  /** Training metrics */
  trainingMetrics?: TrainingMetrics;
  /** Training data snapshot time */
  trainingDataSnapshotTime: Date;
  /** Created at timestamp */
  createdAt: Date;
  /** Updated at timestamp */
  updatedAt: Date;
  /** Created by user/system */
  createdBy: string;
  /** Model artifacts GCS URI */
  modelArtifactsUri?: string;
  /** Model explanation metadata */
  explanationMetadata?: ExplanationMetadata;
  /** Labels for organization */
  labels?: Record<string, string>;
}

/**
 * Training metrics from model evaluation
 */
export interface TrainingMetrics {
  /** Accuracy score (0-1) */
  accuracy?: number;
  /** Precision score (0-1) */
  precision?: number;
  /** Recall score (0-1) */
  recall?: number;
  /** F1 score (0-1) */
  f1Score?: number;
  /** ROC AUC score (0-1) */
  rocAuc?: number;
  /** Log loss */
  logLoss?: number;
  /** Mean absolute error */
  mae?: number;
  /** Mean squared error */
  mse?: number;
  /** Root mean squared error */
  rmse?: number;
  /** Training duration in seconds */
  trainingDurationSeconds?: number;
  /** Training data size */
  trainingDataSize?: number;
  /** Validation data size */
  validationDataSize?: number;
  /** Additional custom metrics */
  customMetrics?: Record<string, number>;
}

/**
 * Model explanation metadata
 */
export interface ExplanationMetadata {
  /** Input feature metadata */
  inputs: Record<string, FeatureMetadata>;
  /** Output prediction metadata */
  outputs: Record<string, PredictionOutputMetadata>;
}

/**
 * Feature metadata for explanations
 */
export interface FeatureMetadata {
  /** Input tensor name */
  inputTensorName: string;
  /** Modality type */
  modality?: string;
  /** Feature index mapping */
  indexFeatureMapping?: string[];
  /** Encoding type */
  encoding?: string;
}

/**
 * Prediction output metadata
 */
export interface PredictionOutputMetadata {
  /** Output tensor name */
  outputTensorName: string;
  /** Index class mapping */
  indexClassMapping?: Record<string, string>;
}

/**
 * Model deployment configuration
 */
export interface ModelDeploymentConfig {
  /** Deployment strategy */
  strategy: DeploymentStrategy;
  /** Target endpoint ID */
  endpointId?: string;
  /** Traffic split configuration */
  trafficSplit?: Record<string, number>;
  /** Machine type for serving */
  machineType: string;
  /** Minimum replica count */
  minReplicaCount: number;
  /** Maximum replica count */
  maxReplicaCount: number;
  /** Auto-scaling CPU utilization target */
  autoScalingCpuTarget: number;
  /** Accelerator configuration */
  accelerator?: AcceleratorConfig;
  /** Container image URI for custom serving */
  containerImageUri?: string;
  /** Environment variables for serving container */
  env?: Record<string, string>;
  /** Deployment timeout in seconds */
  timeoutSeconds: number;
  /** Rollback configuration */
  rollback?: RollbackConfig;
}

/**
 * Accelerator configuration for model serving
 */
export interface AcceleratorConfig {
  /** Accelerator type (e.g., 'NVIDIA_TESLA_T4') */
  type: string;
  /** Number of accelerators */
  count: number;
}

/**
 * Rollback configuration
 */
export interface RollbackConfig {
  /** Enable automatic rollback */
  enabled: boolean;
  /** Performance threshold for automatic rollback */
  performanceThreshold: number;
  /** Monitoring window in seconds */
  monitoringWindowSeconds: number;
  /** Previous version to rollback to (if not specified, uses last deployed) */
  previousVersion?: string;
}

/**
 * Feature definition for Vertex AI Feature Store
 */
export interface FeatureDefinition {
  /** Feature name */
  name: string;
  /** Feature value type */
  valueType: FeatureValueType;
  /** Feature description */
  description: string;
  /** Whether feature is required */
  required: boolean;
  /** Default value if missing */
  defaultValue?: string | number | boolean;
  /** Feature tags for organization */
  tags?: string[];
  /** Feature labels */
  labels?: Record<string, string>;
}

/**
 * Entity type definition for Feature Store
 */
export interface EntityTypeDefinition {
  /** Entity type ID */
  id: string;
  /** Entity type description */
  description: string;
  /** Features belonging to this entity type */
  features: FeatureDefinition[];
  /** Monitoring configuration for this entity type */
  monitoringConfig?: FeatureMonitoringConfig;
  /** Labels for organization */
  labels?: Record<string, string>;
}

/**
 * Feature monitoring configuration
 */
export interface FeatureMonitoringConfig {
  /** Enable monitoring */
  enabled: boolean;
  /** Monitoring interval in seconds */
  monitoringIntervalSeconds: number;
  /** Snapshot analysis configuration */
  snapshotAnalysis?: SnapshotAnalysisConfig;
  /** Import analysis configuration */
  importAnalysis?: ImportAnalysisConfig;
  /** Drift threshold for triggering alerts */
  driftThreshold: number;
  /** Skew threshold for triggering alerts */
  skewThreshold: number;
}

/**
 * Snapshot analysis configuration
 */
export interface SnapshotAnalysisConfig {
  /** Enable snapshot analysis */
  enabled: boolean;
  /** Analysis interval in days */
  monitoringIntervalDays: number;
  /** Staleness threshold in days */
  stalenessThresholdDays: number;
}

/**
 * Import analysis configuration
 */
export interface ImportAnalysisConfig {
  /** Enable import analysis */
  enabled: boolean;
  /** Anomaly detection threshold */
  anomalyThreshold: number;
}

/**
 * Feature ingestion request
 */
export interface FeatureIngestionRequest {
  /** Entity type ID */
  entityTypeId: string;
  /** Feature values to ingest */
  featureValues: Record<string, Record<string, unknown>>;
  /** Ingestion timestamp */
  ingestionTimestamp: Date;
  /** Source of the features (batch/streaming) */
  source: FeatureIngestionMode;
  /** Request ID for idempotency */
  requestId: string;
}

/**
 * Training pipeline configuration
 */
export interface TrainingPipelineConfig {
  /** Pipeline display name */
  displayName: string;
  /** Model type */
  modelType: ModelType;
  /** Training dataset BigQuery URI */
  trainingDatasetUri: string;
  /** Validation dataset BigQuery URI */
  validationDatasetUri?: string;
  /** Test dataset BigQuery URI */
  testDatasetUri?: string;
  /** Target column for supervised learning */
  targetColumn?: string;
  /** Training budget in milli node hours */
  budgetMilliNodeHours: number;
  /** Model optimization objective */
  optimizationObjective?: string;
  /** Hyperparameter tuning configuration */
  hyperparameterTuning?: HyperparameterTuningConfig;
  /** Pipeline parameters */
  parameters?: Record<string, unknown>;
  /** Labels for organization */
  labels?: Record<string, string>;
}

/**
 * Hyperparameter tuning configuration
 */
export interface HyperparameterTuningConfig {
  /** Maximum trial count */
  maxTrialCount: number;
  /** Parallel trial count */
  parallelTrialCount: number;
  /** Search algorithm */
  searchAlgorithm: 'grid' | 'random' | 'bayesian';
  /** Metric to optimize */
  metric: string;
  /** Metric goal */
  metricGoal: 'maximize' | 'minimize';
  /** Hyperparameter specifications */
  hyperparameters: HyperparameterSpec[];
}

/**
 * Hyperparameter specification
 */
export interface HyperparameterSpec {
  /** Parameter name */
  parameterName: string;
  /** Parameter type */
  type: 'double' | 'integer' | 'categorical' | 'discrete';
  /** Scale type for continuous parameters */
  scaleType?: 'unit-linear' | 'log' | 'reverse-log' | 'auto';
  /** Minimum value for continuous parameters */
  minValue?: number;
  /** Maximum value for continuous parameters */
  maxValue?: number;
  /** Possible values for categorical parameters */
  values?: string[];
  /** Possible values for discrete parameters */
  discreteValues?: number[];
  /** Step size for integer parameters */
  stepSize?: number;
}

/**
 * A/B testing experiment configuration
 */
export interface ABTestConfig {
  /** Experiment ID */
  id: string;
  /** Experiment display name */
  displayName: string;
  /** Experiment description */
  description: string;
  /** Model type being tested */
  modelType: ModelType;
  /** Endpoint ID for the experiment */
  endpointId: string;
  /** Traffic split configuration */
  trafficSplit: TrafficSplitConfig;
  /** Experiment duration in seconds */
  durationSeconds: number;
  /** Start time */
  startTime?: Date;
  /** End time */
  endTime?: Date;
  /** Statistical significance level (alpha) */
  significanceLevel: number;
  /** Statistical test type */
  significanceTestType: SignificanceTestType;
  /** Primary metric for comparison */
  primaryMetric: MetricType;
  /** Secondary metrics for comparison */
  secondaryMetrics?: MetricType[];
  /** Minimum sample size per variant */
  minSampleSize: number;
  /** Auto-stop configuration */
  autoStop?: AutoStopConfig;
  /** Labels for organization */
  labels?: Record<string, string>;
}

/**
 * Traffic split configuration for A/B testing
 */
export interface TrafficSplitConfig {
  /** Traffic allocation per model variant */
  allocations: TrafficAllocation[];
  /** Traffic splitting algorithm */
  algorithm: 'random' | 'sticky' | 'weighted';
  /** Sticky session duration in seconds */
  stickySessionDurationSeconds?: number;
}

/**
 * Traffic allocation for a model variant
 */
export interface TrafficAllocation {
  /** Variant name */
  variant: string;
  /** Model version ID */
  modelVersion: string;
  /** Traffic percentage (0-100) */
  trafficPercentage: number;
  /** Whether this is the control variant */
  isControl: boolean;
}

/**
 * A/B testing experiment result
 */
export interface ABTestResult {
  /** Experiment ID */
  experimentId: string;
  /** Experiment status */
  status: ExperimentStatus;
  /** Results per variant */
  variantResults: VariantResult[];
  /** Statistical test results */
  statisticalResults: StatisticalTestResult[];
  /** Winner variant (if determined) */
  winnerVariant?: string;
  /** Confidence level of winner selection */
  winnerConfidence?: number;
  /** Whether results are statistically significant */
  isSignificant: boolean;
  /** P-value */
  pValue?: number;
  /** Recommendations */
  recommendations?: string[];
  /** Analysis timestamp */
  analyzedAt: Date;
}

/**
 * Variant result in A/B testing
 */
export interface VariantResult {
  /** Variant name */
  variant: string;
  /** Model version */
  modelVersion: string;
  /** Number of predictions served */
  predictionCount: number;
  /** Metric values */
  metrics: Record<string, number>;
  /** Confidence intervals */
  confidenceIntervals?: Record<string, ConfidenceInterval>;
  /** Start time */
  startTime: Date;
  /** End time */
  endTime?: Date;
}

/**
 * Confidence interval
 */
export interface ConfidenceInterval {
  /** Lower bound */
  lower: number;
  /** Upper bound */
  upper: number;
  /** Confidence level (e.g., 0.95) */
  confidenceLevel: number;
}

/**
 * Statistical test result
 */
export interface StatisticalTestResult {
  /** Test name */
  testName: string;
  /** Test type */
  testType: SignificanceTestType;
  /** P-value */
  pValue: number;
  /** Test statistic */
  statistic: number;
  /** Degrees of freedom */
  degreesOfFreedom?: number;
  /** Effect size */
  effectSize?: number;
  /** Whether null hypothesis is rejected */
  rejectNullHypothesis: boolean;
}

/**
 * Auto-stop configuration for A/B testing
 */
export interface AutoStopConfig {
  /** Enable auto-stop */
  enabled: boolean;
  /** Minimum duration before auto-stop can trigger */
  minDurationSeconds: number;
  /** Significance threshold for early stopping */
  significanceThreshold: number;
  /** Minimum improvement threshold */
  minImprovementThreshold: number;
}

/**
 * Model monitoring configuration
 */
export interface ModelMonitoringConfig {
  /** Enable monitoring */
  enabled: boolean;
  /** Monitoring interval in seconds */
  monitoringIntervalSeconds: number;
  /** Data drift detection configuration */
  dataDriftConfig?: DataDriftConfig;
  /** Model performance monitoring configuration */
  performanceConfig?: PerformanceMonitoringConfig;
  /** Prediction sampling configuration */
  predictionSamplingConfig?: PredictionSamplingConfig;
  /** Alert configuration */
  alertConfig?: AlertConfig;
  /** Logging configuration */
  loggingConfig?: LoggingConfig;
}

/**
 * Data drift detection configuration
 */
export interface DataDriftConfig {
  /** Enable drift detection */
  enabled: boolean;
  /** Drift detection algorithm */
  algorithm: 'ks-test' | 'psi' | 'jensen-shannon' | 'wasserstein';
  /** Drift threshold */
  threshold: number;
  /** Features to monitor for drift */
  monitoredFeatures?: string[];
  /** Baseline dataset BigQuery URI */
  baselineDatasetUri?: string;
  /** Comparison window in seconds */
  comparisonWindowSeconds: number;
  /** Minimum sample size for drift detection */
  minSampleSize: number;
}

/**
 * Performance monitoring configuration
 */
export interface PerformanceMonitoringConfig {
  /** Enable performance monitoring */
  enabled: boolean;
  /** Metrics to monitor */
  monitoredMetrics: MetricType[];
  /** Performance thresholds */
  thresholds: Record<MetricType, PerformanceThreshold>;
  /** Evaluation interval in seconds */
  evaluationIntervalSeconds: number;
  /** Ground truth data source */
  groundTruthSource?: GroundTruthSource;
}

/**
 * Performance threshold for a metric
 */
export interface PerformanceThreshold {
  /** Lower bound (if applicable) */
  lower?: number;
  /** Upper bound (if applicable) */
  upper?: number;
  /** Alert severity when threshold is breached */
  alertSeverity: AlertSeverity;
  /** Action to take when threshold is breached */
  action?: 'alert' | 'retrain' | 'rollback' | 'stop-serving';
}

/**
 * Ground truth data source configuration
 */
export interface GroundTruthSource {
  /** BigQuery URI containing ground truth data */
  bigqueryUri: string;
  /** Ground truth column name */
  groundTruthColumn: string;
  /** Prediction column name */
  predictionColumn: string;
  /** Join key column name */
  joinKeyColumn: string;
}

/**
 * Prediction sampling configuration
 */
export interface PredictionSamplingConfig {
  /** Enable prediction sampling */
  enabled: boolean;
  /** Sample rate (0-1) */
  sampleRate: number;
  /** Maximum samples per hour */
  maxSamplesPerHour: number;
  /** Storage destination for sampled predictions */
  storageDestination: string;
}

/**
 * Alert configuration
 */
export interface AlertConfig {
  /** Enable alerts */
  enabled: boolean;
  /** Alert channels */
  channels: AlertChannel[];
  /** Alert notification email */
  notificationEmails?: string[];
  /** Alert notification Pub/Sub topic */
  notificationPubSubTopic?: string;
  /** Alert cooldown in seconds */
  cooldownSeconds: number;
}

/**
 * Alert channel type
 */
export enum AlertChannel {
  /** Email notification */
  EMAIL = 'email',
  /** Pub/Sub notification */
  PUBSUB = 'pubsub',
  /** Slack notification */
  SLACK = 'slack',
  /** PagerDuty notification */
  PAGERDUTY = 'pagerduty',
  /** Cloud Monitoring notification */
  CLOUD_MONITORING = 'cloud-monitoring'
}

/**
 * Logging configuration
 */
export interface LoggingConfig {
  /** Enable request-response logging */
  enabled: boolean;
  /** Log level */
  level: 'debug' | 'info' | 'warn' | 'error';
  /** Log destination */
  destination: 'cloud-logging' | 'bigquery' | 'gcs';
  /** Log retention in days */
  retentionDays: number;
  /** Whether to log request payloads */
  logRequestPayloads: boolean;
  /** Whether to log response payloads */
  logResponsePayloads: boolean;
}

/**
 * Model monitoring alert
 */
export interface ModelMonitoringAlert {
  /** Alert ID */
  id: string;
  /** Alert type */
  type: AlertType;
  /** Alert severity */
  severity: AlertSeverity;
  /** Alert message */
  message: string;
  /** Alert details */
  details: Record<string, unknown>;
  /** Model ID that triggered the alert */
  modelId: string;
  /** Model version that triggered the alert */
  modelVersion?: string;
  /** Timestamp when alert was triggered */
  triggeredAt: Date;
  /** Whether alert has been acknowledged */
  acknowledged: boolean;
  /** Who acknowledged the alert */
  acknowledgedBy?: string;
  /** When alert was acknowledged */
  acknowledgedAt?: Date;
  /** Resolution notes */
  resolutionNotes?: string;
}

/**
 * Alert type
 */
export enum AlertType {
  /** Data drift detected */
  DATA_DRIFT = 'data-drift',
  /** Model performance degraded */
  PERFORMANCE_DEGRADED = 'performance-degraded',
  /** Prediction latency high */
  HIGH_LATENCY = 'high-latency',
  /** Error rate high */
  HIGH_ERROR_RATE = 'high-error-rate',
  /** Feature skew detected */
  FEATURE_SKEW = 'feature-skew',
  /** Training failed */
  TRAINING_FAILED = 'training-failed',
  /** Deployment failed */
  DEPLOYMENT_FAILED = 'deployment-failed',
  /** Model retraining triggered */
  RETRAINING_TRIGGERED = 'retraining-triggered',
  /** A/B test completed */
  AB_TEST_COMPLETED = 'ab-test-completed',
  /** Custom alert */
  CUSTOM = 'custom'
}

/**
 * Training trigger configuration
 */
export interface TrainingTriggerConfig {
  /** Trigger ID */
  id: string;
  /** Trigger type */
  type: TrainingTriggerType;
  /** Model types this trigger applies to */
  modelTypes: ModelType[];
  /** Trigger configuration */
  config: TriggerCondition;
  /** Whether trigger is enabled */
  enabled: boolean;
  /** Cooldown period in seconds between triggers */
  cooldownSeconds: number;
  /** Last triggered timestamp */
  lastTriggeredAt?: Date;
  /** Created at timestamp */
  createdAt: Date;
  /** Updated at timestamp */
  updatedAt: Date;
}

/**
 * Trigger condition configuration
 */
export interface TriggerCondition {
  /** For SCHEDULED: cron expression */
  cronExpression?: string;
  /** For DATA_DRIFT: drift threshold */
  driftThreshold?: number;
  /** For PERFORMANCE_DEGRADATION: performance threshold */
  performanceThreshold?: number;
  /** For DATA_VOLUME: minimum new samples */
  minNewSamples?: number;
  /** For DATA_VOLUME: time window */
  timeWindowSeconds?: number;
}

/**
 * Pipeline execution result
 */
export interface PipelineExecutionResult {
  /** Pipeline job ID */
  jobId: string;
  /** Pipeline display name */
  pipelineName: string;
  /** Pipeline state */
  state: PipelineState;
  /** Start time */
  startTime: Date;
  /** End time */
  endTime?: Date;
  /** Error message if failed */
  error?: string;
  /** Output artifacts */
  artifacts?: Record<string, string>;
  /** Pipeline parameters used */
  parameters?: Record<string, unknown>;
  /** Training metrics if applicable */
  metrics?: TrainingMetrics;
}

/**
 * Pipeline execution state
 */
export enum PipelineState {
  /** Pipeline is running */
  RUNNING = 'RUNNING',
  /** Pipeline completed successfully */
  SUCCEEDED = 'SUCCEEDED',
  /** Pipeline failed */
  FAILED = 'FAILED',
  /** Pipeline was cancelled */
  CANCELLED = 'CANCELLED',
  /** Pipeline is being cancelled */
  CANCELLING = 'CANCELLING',
  /** Pipeline is queued */
  QUEUED = 'QUEUED',
  /** Pipeline state is unknown */
  UNKNOWN = 'UNKNOWN'
}

/**
 * Feature Store statistics
 */
export interface FeatureStoreStats {
  /** Total number of entities */
  totalEntities: number;
  /** Total number of features */
  totalFeatures: number;
  /** Total number of feature values */
  totalFeatureValues: number;
  /** Storage usage in bytes */
  storageBytes: number;
  /** Last ingestion time */
  lastIngestionTime?: Date;
  /** Feature freshness stats */
  featureFreshness?: Record<string, FeatureFreshness>;
}

/**
 * Feature freshness information
 */
export interface FeatureFreshness {
  /** Feature name */
  featureName: string;
  /** Last update time */
  lastUpdateTime: Date;
  /** Age in seconds */
  ageSeconds: number;
  /** Whether feature is stale */
  isStale: boolean;
}

/**
 * Model prediction request
 */
export interface PredictionRequest {
  /** Model endpoint ID */
  endpointId: string;
  /** Instances to predict */
  instances: Record<string, unknown>[];
  /** Request ID for tracing */
  requestId: string;
  /** User ID for tracking */
  userId?: string;
  /** Additional parameters */
  parameters?: Record<string, unknown>;
}

/**
 * Model prediction response
 */
export interface PredictionResponse {
  /** Request ID */
  requestId: string;
  /** Predictions */
  predictions: Prediction[];
  /** Deployed model ID */
  deployedModelId: string;
  /** Model version */
  modelVersion: string;
  /** Prediction latency in milliseconds */
  latencyMs: number;
}

/**
 * Single prediction result
 */
export interface Prediction {
  /** Prediction output */
  output: Record<string, unknown>;
  /** Confidence score (0-1) */
  confidence?: number;
  /** Feature attributions if available */
  attributions?: FeatureAttribution[];
  /** Explanation metadata */
  explanation?: Record<string, unknown>;
}

/**
 * Feature attribution for explainability
 */
export interface FeatureAttribution {
  /** Feature name */
  featureName: string;
  /** Attribution value */
  attributionValue: number;
  /** Baseline value */
  baselineValue?: number;
}
