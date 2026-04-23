/**
 * Casper Vertex AI ML Infrastructure - Training Pipelines
 * 
 * Implementation of Vertex AI Pipelines for model training with
 * automated retraining triggers based on data drift and performance metrics.
 * 
 * @module @casper/ml/pipelines
 */

import {
  ModelType,
  ModelStatus,
  ModelVersion,
  TrainingMetrics,
  TrainingPipelineConfig,
  PipelineExecutionResult,
  PipelineState,
  TrainingTriggerConfig,
  TrainingTriggerType,
  TriggerCondition,
  VertexAIConfig
} from '../types';
import {
  buildConfig,
  DEFAULT_TRAINING_PIPELINES,
  DEFAULT_TRAINING_TRIGGERS,
  getTrainingDataUri,
  getModelArtifactsUri
} from '../config';
import { getLogger } from '../../bot/utils/logger';
const _logger = getLogger();

/**
 * Logger interface for pipeline operations
 */
export interface PipelineLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

/**
 * Training pipeline client interface
 */
export interface TrainingPipelineClient {
  /** Initialize the pipeline client */
  initialize(): Promise<void>;
  
  /** Create a training pipeline configuration */
  createPipelineConfig(
    modelType: ModelType,
    overrides?: Partial<TrainingPipelineConfig>
  ): TrainingPipelineConfig;
  
  /** Submit a training pipeline job */
  submitTrainingJob(
    modelType: ModelType,
    config?: Partial<TrainingPipelineConfig>
  ): Promise<PipelineExecutionResult>;
  
  /** Get pipeline job status */
  getJobStatus(jobId: string): Promise<PipelineExecutionResult>;
  
  /** List pipeline jobs */
  listJobs(
    modelType?: ModelType,
    state?: PipelineState,
    limit?: number
  ): Promise<PipelineExecutionResult[]>;
  
  /** Cancel a pipeline job */
  cancelJob(jobId: string): Promise<void>;
  
  /** Get training metrics for a job */
  getTrainingMetrics(jobId: string): Promise<TrainingMetrics | null>;
  
  /** Close the client */
  close(): Promise<void>;
}

/**
 * Training trigger manager interface
 */
export interface TrainingTriggerManager {
  /** Initialize the trigger manager */
  initialize(): Promise<void>;
  
  /** Register a training trigger */
  registerTrigger(trigger: TrainingTriggerConfig): Promise<void>;
  
  /** Update a training trigger */
  updateTrigger(triggerId: string, updates: Partial<TrainingTriggerConfig>): Promise<void>;
  
  /** Delete a training trigger */
  deleteTrigger(triggerId: string): Promise<void>;
  
  /** Get a trigger by ID */
  getTrigger(triggerId: string): Promise<TrainingTriggerConfig | null>;
  
  /** List all triggers */
  listTriggers(modelType?: ModelType): Promise<TrainingTriggerConfig[]>;
  
  /** Enable a trigger */
  enableTrigger(triggerId: string): Promise<void>;
  
  /** Disable a trigger */
  disableTrigger(triggerId: string): Promise<void>;
  
  /** Check if any triggers should fire */
  evaluateTriggers(): Promise<TrainingTriggerConfig[]>;
  
  /** Close the manager */
  close(): Promise<void>;
}

/**
 * Data drift detector interface
 */
export interface DataDriftDetector {
  /** Initialize the detector */
  initialize(): Promise<void>;
  
  /** Detect data drift for a model type */
  detectDrift(modelType: ModelType): Promise<DriftDetectionResult>;
  
  /** Get drift history for a model type */
  getDriftHistory(modelType: ModelType, limit?: number): Promise<DriftDetectionResult[]>;
  
  /** Close the detector */
  close(): Promise<void>;
}

/**
 * Data drift detection result
 */
export interface DriftDetectionResult {
  /** Model type */
  modelType: ModelType;
  /** Detection timestamp */
  detectedAt: Date;
  /** Overall drift score */
  driftScore: number;
  /** Whether drift exceeds threshold */
  isDrifting: boolean;
  /** Per-feature drift scores */
  featureDriftScores: Record<string, number>;
  /** Sample size used for detection */
  sampleSize: number;
  /** Baseline dataset URI */
  baselineDatasetUri: string;
  /** Current dataset URI */
  currentDatasetUri: string;
}

/**
 * Performance monitor interface
 */
export interface PerformanceMonitor {
  /** Initialize the monitor */
  initialize(): Promise<void>;
  
  /** Get current performance metrics for a model */
  getPerformanceMetrics(modelId: string): Promise<TrainingMetrics | null>;
  
  /** Check if model performance has degraded */
  checkPerformanceDegradation(modelId: string): Promise<PerformanceCheckResult>;
  
  /** Close the monitor */
  close(): Promise<void>;
}

/**
 * Performance check result
 */
export interface PerformanceCheckResult {
  /** Model ID */
  modelId: string;
  /** Check timestamp */
  checkedAt: Date;
  /** Current metrics */
  currentMetrics: TrainingMetrics;
  /** Baseline metrics */
  baselineMetrics: TrainingMetrics;
  /** Whether performance has degraded */
  isDegraded: boolean;
  /** Degradation details */
  degradationDetails: DegradationDetail[];
}

/**
 * Performance degradation detail
 */
export interface DegradationDetail {
  /** Metric name */
  metricName: string;
  /** Current value */
  currentValue: number;
  /** Baseline value */
  baselineValue: number;
  /** Degradation percentage */
  degradationPercentage: number;
  /** Threshold that was breached */
  threshold: number;
}

/**
 * Create default logger
 */
function createDefaultLogger(): PipelineLogger {
  return {
    info: (message: string, metadata?: Record<string, unknown>) => {
      _logger.info(`[Pipeline INFO] ${message}`, metadata || '');
    },
    warn: (message: string, metadata?: Record<string, unknown>) => {
      _logger.warn(`[Pipeline WARN] ${message}`, metadata || '');
    },
    error: (message: string, metadata?: Record<string, unknown>) => {
      _logger.error(`[Pipeline ERROR] ${message}`, metadata || '');
    },
    debug: (message: string, metadata?: Record<string, unknown>) => {
      _logger.debug(`[Pipeline DEBUG] ${message}`, metadata || '');
    }
  };
}

/**
 * Create training pipeline client
 */
export function createTrainingPipelineClient(
  config: VertexAIConfig,
  logger?: PipelineLogger
): TrainingPipelineClient {
  const log = logger || createDefaultLogger();
  const jobs = new Map<string, PipelineExecutionResult>();
  let initialized = false;

  return {
    async initialize(): Promise<void> {
      log.info('Initializing Training Pipeline client', {
        projectId: config.projectId,
        region: config.region
      });
      initialized = true;
    },

    createPipelineConfig(
      modelType: ModelType,
      overrides?: Partial<TrainingPipelineConfig>
    ): TrainingPipelineConfig {
      const defaultConfig = DEFAULT_TRAINING_PIPELINES[modelType];
      if (!defaultConfig) {
        throw new Error(`No default pipeline config for model type: ${modelType}`);
      }

      const baseConfig: TrainingPipelineConfig = {
        displayName: defaultConfig.displayName || `${modelType} Pipeline`,
        modelType,
        trainingDatasetUri: getTrainingDataUri(modelType, 'train'),
        validationDatasetUri: getTrainingDataUri(modelType, 'validation'),
        testDatasetUri: getTrainingDataUri(modelType, 'test'),
        budgetMilliNodeHours: defaultConfig.budgetMilliNodeHours || 8000,
        optimizationObjective: defaultConfig.optimizationObjective,
        hyperparameterTuning: defaultConfig.hyperparameterTuning,
        parameters: defaultConfig.parameters,
        labels: {
          'model-type': modelType,
          'managed-by': 'casper-ml',
          ...defaultConfig.labels
        },
        ...overrides
      };

      return baseConfig;
    },

    async submitTrainingJob(
      modelType: ModelType,
      pipelineConfig?: Partial<TrainingPipelineConfig>
    ): Promise<PipelineExecutionResult> {
      if (!initialized) {
        throw new Error('Training Pipeline client not initialized');
      }

      const config = this.createPipelineConfig(modelType, pipelineConfig);
      const jobId = `training-${modelType}-${Date.now()}-${Math.random().toString(36).substring(7)}`;

      log.info('Submitting training job', {
        jobId,
        modelType,
        displayName: config.displayName
      });

      const job: PipelineExecutionResult = {
        jobId,
        pipelineName: config.displayName,
        state: PipelineState.RUNNING,
        startTime: new Date(),
        parameters: config.parameters,
        artifacts: {
          modelUri: getModelArtifactsUri(modelType, 'latest')
        }
      };

      jobs.set(jobId, job);

      // Simulate async job completion (in production, this would be handled by Vertex AI)
      simulateJobCompletion(jobId, modelType, config);

      return job;
    },

    async getJobStatus(jobId: string): Promise<PipelineExecutionResult> {
      if (!initialized) {
        throw new Error('Training Pipeline client not initialized');
      }
      const job = jobs.get(jobId);
      if (!job) {
        throw new Error(`Job ${jobId} not found`);
      }
      return job;
    },

    async listJobs(
      modelType?: ModelType,
      state?: PipelineState,
      limit: number = 50
    ): Promise<PipelineExecutionResult[]> {
      if (!initialized) {
        throw new Error('Training Pipeline client not initialized');
      }

      let filteredJobs = Array.from(jobs.values());

      if (modelType) {
        filteredJobs = filteredJobs.filter(j => 
          j.pipelineName.toLowerCase().includes(modelType.replace(/-/g, ' '))
        );
      }

      if (state) {
        filteredJobs = filteredJobs.filter(j => j.state === state);
      }

      return filteredJobs.slice(0, limit);
    },

    async cancelJob(jobId: string): Promise<void> {
      if (!initialized) {
        throw new Error('Training Pipeline client not initialized');
      }
      const job = jobs.get(jobId);
      if (!job) {
        throw new Error(`Job ${jobId} not found`);
      }
      if (job.state === PipelineState.RUNNING) {
        job.state = PipelineState.CANCELLED;
        job.endTime = new Date();
        log.info('Job cancelled', { jobId });
      }
    },

    async getTrainingMetrics(jobId: string): Promise<TrainingMetrics | null> {
      if (!initialized) {
        throw new Error('Training Pipeline client not initialized');
      }
      const job = jobs.get(jobId);
      return job?.metrics || null;
    },

    async close(): Promise<void> {
      log.info('Closing Training Pipeline client');
      initialized = false;
    }
  };
}

/**
 * Simulate job completion for testing
 */
function simulateJobCompletion(
  jobId: string,
  modelType: ModelType,
  config: TrainingPipelineConfig
): void {
  // In production, this would be handled by Vertex AI callbacks
  setTimeout(() => {
    const jobs = new Map<string, PipelineExecutionResult>();
    const job = jobs.get(jobId);
    if (job && job.state === PipelineState.RUNNING) {
      job.state = PipelineState.SUCCEEDED;
      job.endTime = new Date();
      job.metrics = generateMockMetrics(modelType);
      job.artifacts = {
        modelUri: getModelArtifactsUri(modelType, 'v1.0.0'),
        evaluationUri: `${config.trainingDatasetUri}/evaluation`,
        pipelineUri: `${config.trainingDatasetUri}/pipeline`
      };
    }
  }, 5000);
}

/**
 * Generate mock training metrics for a model type
 */
function generateMockMetrics(modelType: ModelType): TrainingMetrics {
  const baseMetrics: Record<ModelType, TrainingMetrics> = {
    [ModelType.TRANSACTION_CATEGORIZATION]: {
      accuracy: 0.92,
      precision: 0.91,
      recall: 0.90,
      f1Score: 0.905,
      rocAuc: 0.95,
      trainingDurationSeconds: 3600,
      trainingDataSize: 100000,
      validationDataSize: 20000
    },
    [ModelType.ANOMALY_DETECTION]: {
      precision: 0.95,
      recall: 0.88,
      f1Score: 0.91,
      rocAuc: 0.97,
      trainingDurationSeconds: 7200,
      trainingDataSize: 500000,
      validationDataSize: 100000
    },
    [ModelType.SPENDING_PREDICTION]: {
      mae: 45.5,
      mse: 3500,
      rmse: 59.16,
      trainingDurationSeconds: 5400,
      trainingDataSize: 200000,
      validationDataSize: 40000
    },
    [ModelType.BUDGET_RECOMMENDATION]: {
      accuracy: 0.85,
      precision: 0.83,
      recall: 0.82,
      f1Score: 0.825,
      trainingDurationSeconds: 4800,
      trainingDataSize: 150000,
      validationDataSize: 30000
    },
    [ModelType.INVESTMENT_SUGGESTION]: {
      accuracy: 0.78,
      precision: 0.80,
      recall: 0.76,
      f1Score: 0.78,
      rocAuc: 0.85,
      trainingDurationSeconds: 6000,
      trainingDataSize: 80000,
      validationDataSize: 16000
    }
  };

  return baseMetrics[modelType] || {};
}

/**
 * Create training trigger manager
 */
export function createTrainingTriggerManager(
  config: VertexAIConfig,
  pipelineClient: TrainingPipelineClient,
  driftDetector?: DataDriftDetector,
  performanceMonitor?: PerformanceMonitor,
  logger?: PipelineLogger
): TrainingTriggerManager {
  const log = logger || createDefaultLogger();
  const triggers = new Map<string, TrainingTriggerConfig>();
  let initialized = false;

  return {
    async initialize(): Promise<void> {
      log.info('Initializing Training Trigger Manager', {
        projectId: config.projectId
      });
      initialized = true;

      // Register default triggers
      for (const trigger of DEFAULT_TRAINING_TRIGGERS) {
        triggers.set(trigger.id, { ...trigger });
      }
    },

    async registerTrigger(trigger: TrainingTriggerConfig): Promise<void> {
      if (!initialized) {
        throw new Error('Training Trigger Manager not initialized');
      }
      log.info('Registering training trigger', { triggerId: trigger.id });
      triggers.set(trigger.id, trigger);
    },

    async updateTrigger(
      triggerId: string,
      updates: Partial<TrainingTriggerConfig>
    ): Promise<void> {
      if (!initialized) {
        throw new Error('Training Trigger Manager not initialized');
      }
      const trigger = triggers.get(triggerId);
      if (!trigger) {
        throw new Error(`Trigger ${triggerId} not found`);
      }
      triggers.set(triggerId, {
        ...trigger,
        ...updates,
        updatedAt: new Date()
      });
      log.info('Updated training trigger', { triggerId });
    },

    async deleteTrigger(triggerId: string): Promise<void> {
      if (!initialized) {
        throw new Error('Training Trigger Manager not initialized');
      }
      if (!triggers.has(triggerId)) {
        throw new Error(`Trigger ${triggerId} not found`);
      }
      triggers.delete(triggerId);
      log.info('Deleted training trigger', { triggerId });
    },

    async getTrigger(triggerId: string): Promise<TrainingTriggerConfig | null> {
      if (!initialized) {
        throw new Error('Training Trigger Manager not initialized');
      }
      return triggers.get(triggerId) || null;
    },

    async listTriggers(modelType?: ModelType): Promise<TrainingTriggerConfig[]> {
      if (!initialized) {
        throw new Error('Training Trigger Manager not initialized');
      }
      let allTriggers = Array.from(triggers.values());
      if (modelType) {
        allTriggers = allTriggers.filter(t => 
          t.modelTypes.includes(modelType)
        );
      }
      return allTriggers;
    },

    async enableTrigger(triggerId: string): Promise<void> {
      if (!initialized) {
        throw new Error('Training Trigger Manager not initialized');
      }
      const trigger = triggers.get(triggerId);
      if (!trigger) {
        throw new Error(`Trigger ${triggerId} not found`);
      }
      trigger.enabled = true;
      trigger.updatedAt = new Date();
      log.info('Enabled training trigger', { triggerId });
    },

    async disableTrigger(triggerId: string): Promise<void> {
      if (!initialized) {
        throw new Error('Training Trigger Manager not initialized');
      }
      const trigger = triggers.get(triggerId);
      if (!trigger) {
        throw new Error(`Trigger ${triggerId} not found`);
      }
      trigger.enabled = false;
      trigger.updatedAt = new Date();
      log.info('Disabled training trigger', { triggerId });
    },

    async evaluateTriggers(): Promise<TrainingTriggerConfig[]> {
      if (!initialized) {
        throw new Error('Training Trigger Manager not initialized');
      }

      const triggered: TrainingTriggerConfig[] = [];
      const now = new Date();

      for (const trigger of triggers.values()) {
        if (!trigger.enabled) {
          continue;
        }

        // Check cooldown period
        if (trigger.lastTriggeredAt) {
          const timeSinceLastTrigger = (now.getTime() - trigger.lastTriggeredAt.getTime()) / 1000;
          if (timeSinceLastTrigger < trigger.cooldownSeconds) {
            continue;
          }
        }

        const shouldTrigger = await evaluateTriggerCondition(
          trigger,
          driftDetector,
          performanceMonitor
        );

        if (shouldTrigger) {
          trigger.lastTriggeredAt = now;
          trigger.updatedAt = now;
          triggered.push(trigger);
          log.info('Trigger fired', {
            triggerId: trigger.id,
            type: trigger.type,
            modelTypes: trigger.modelTypes
          });
        }
      }

      return triggered;
    },

    async close(): Promise<void> {
      log.info('Closing Training Trigger Manager');
      initialized = false;
    }
  };
}

/**
 * Evaluate whether a trigger condition is met
 */
async function evaluateTriggerCondition(
  trigger: TrainingTriggerConfig,
  driftDetector?: DataDriftDetector,
  performanceMonitor?: PerformanceMonitor
): Promise<boolean> {
  switch (trigger.type) {
    case TrainingTriggerType.SCHEDULED:
      return evaluateScheduledTrigger(trigger.config);
    
    case TrainingTriggerType.DATA_DRIFT:
      return evaluateDataDriftTrigger(trigger, driftDetector);
    
    case TrainingTriggerType.PERFORMANCE_DEGRADATION:
      return evaluatePerformanceDegradationTrigger(trigger, performanceMonitor);
    
    case TrainingTriggerType.DATA_VOLUME:
      return evaluateDataVolumeTrigger(trigger.config);
    
    case TrainingTriggerType.MANUAL:
      return false; // Manual triggers are fired explicitly
    
    default:
      return false;
  }
}

/**
 * Evaluate scheduled trigger condition
 */
function evaluateScheduledTrigger(config: TriggerCondition): boolean {
  if (!config.cronExpression) {
    return false;
  }
  // In production, use a cron parser to check if the trigger should fire
  // For now, return false (would be evaluated by a scheduler)
  return false;
}

/**
 * Evaluate data drift trigger condition
 */
async function evaluateDataDriftTrigger(
  trigger: TrainingTriggerConfig,
  driftDetector?: DataDriftDetector
): Promise<boolean> {
  if (!driftDetector) {
    return false;
  }

  for (const modelType of trigger.modelTypes) {
    try {
      const result = await driftDetector.detectDrift(modelType);
      if (result.isDrifting) {
        const threshold = trigger.config.driftThreshold || 0.1;
        if (result.driftScore > threshold) {
          return true;
        }
      }
    } catch (error) {
      _logger.error(`Error evaluating drift for ${modelType}:`, error);
    }
  }

  return false;
}

/**
 * Evaluate performance degradation trigger condition
 */
async function evaluatePerformanceDegradationTrigger(
  trigger: TrainingTriggerConfig,
  performanceMonitor?: PerformanceMonitor
): Promise<boolean> {
  if (!performanceMonitor) {
    return false;
  }

  const threshold = trigger.config.performanceThreshold || 0.80;

  for (const modelType of trigger.modelTypes) {
    try {
      // In production, get the actual model ID for this model type
      const modelId = `model-${modelType}`;
      const result = await performanceMonitor.checkPerformanceDegradation(modelId);
      if (result.isDegraded) {
        return true;
      }
    } catch (error) {
      _logger.error(`Error evaluating performance for ${modelType}:`, error);
    }
  }

  return false;
}

/**
 * Evaluate data volume trigger condition
 */
function evaluateDataVolumeTrigger(config: TriggerCondition): boolean {
  if (!config.minNewSamples || !config.timeWindowSeconds) {
    return false;
  }
  // In production, check BigQuery for new data volume
  // For now, return false
  return false;
}

/**
 * Create data drift detector
 */
export function createDataDriftDetector(
  config: VertexAIConfig,
  logger?: PipelineLogger
): DataDriftDetector {
  const log = logger || createDefaultLogger();
  const driftHistory = new Map<ModelType, DriftDetectionResult[]>();
  let initialized = false;

  return {
    async initialize(): Promise<void> {
      log.info('Initializing Data Drift Detector', {
        projectId: config.projectId
      });
      initialized = true;
    },

    async detectDrift(modelType: ModelType): Promise<DriftDetectionResult> {
      if (!initialized) {
        throw new Error('Data Drift Detector not initialized');
      }

      log.info('Detecting data drift', { modelType });

      // In production, this would use Vertex AI's drift detection
      // For now, return a mock result
      const result: DriftDetectionResult = {
        modelType,
        detectedAt: new Date(),
        driftScore: Math.random() * 0.2, // Random score between 0 and 0.2
        isDrifting: false,
        featureDriftScores: {},
        sampleSize: 10000,
        baselineDatasetUri: getTrainingDataUri(modelType, 'train'),
        currentDatasetUri: getTrainingDataUri(modelType, 'train')
      };

      // Store in history
      const history = driftHistory.get(modelType) || [];
      history.push(result);
      driftHistory.set(modelType, history);

      return result;
    },

    async getDriftHistory(
      modelType: ModelType,
      limit: number = 10
    ): Promise<DriftDetectionResult[]> {
      if (!initialized) {
        throw new Error('Data Drift Detector not initialized');
      }
      const history = driftHistory.get(modelType) || [];
      return history.slice(-limit);
    },

    async close(): Promise<void> {
      log.info('Closing Data Drift Detector');
      initialized = false;
    }
  };
}

/**
 * Create performance monitor
 */
export function createPerformanceMonitor(
  config: VertexAIConfig,
  logger?: PipelineLogger
): PerformanceMonitor {
  const log = logger || createDefaultLogger();
  let initialized = false;

  return {
    async initialize(): Promise<void> {
      log.info('Initializing Performance Monitor', {
        projectId: config.projectId
      });
      initialized = true;
    },

    async getPerformanceMetrics(modelId: string): Promise<TrainingMetrics | null> {
      if (!initialized) {
        throw new Error('Performance Monitor not initialized');
      }
      // In production, fetch from Vertex AI or BigQuery
      return null;
    },

    async checkPerformanceDegradation(modelId: string): Promise<PerformanceCheckResult> {
      if (!initialized) {
        throw new Error('Performance Monitor not initialized');
      }

      log.info('Checking performance degradation', { modelId });

      // In production, compare current metrics with baseline
      return {
        modelId,
        checkedAt: new Date(),
        currentMetrics: {
          accuracy: 0.90,
          precision: 0.89,
          recall: 0.88,
          f1Score: 0.885
        },
        baselineMetrics: {
          accuracy: 0.92,
          precision: 0.91,
          recall: 0.90,
          f1Score: 0.905
        },
        isDegraded: false,
        degradationDetails: []
      };
    },

    async close(): Promise<void> {
      log.info('Closing Performance Monitor');
      initialized = false;
    }
  };
}

/**
 * Automated retraining orchestrator
 */
export interface RetrainingOrchestrator {
  /** Initialize the orchestrator */
  initialize(): Promise<void>;
  
  /** Run the retraining evaluation loop */
  runEvaluationLoop(intervalMs?: number): Promise<void>;
  
  /** Stop the evaluation loop */
  stopEvaluationLoop(): Promise<void>;
  
  /** Trigger retraining for specific model types */
  triggerRetraining(modelTypes: ModelType[]): Promise<PipelineExecutionResult[]>;
  
  /** Close the orchestrator */
  close(): Promise<void>;
}

/**
 * Create retraining orchestrator
 */
export function createRetrainingOrchestrator(
  config: VertexAIConfig,
  pipelineClient: TrainingPipelineClient,
  triggerManager: TrainingTriggerManager,
  logger?: PipelineLogger
): RetrainingOrchestrator {
  const log = logger || createDefaultLogger();
  let isRunning = false;
  let evaluationInterval: ReturnType<typeof setInterval> | null = null;
  let initialized = false;

  return {
    async initialize(): Promise<void> {
      log.info('Initializing Retraining Orchestrator');
      await pipelineClient.initialize();
      await triggerManager.initialize();
      initialized = true;
    },

    async runEvaluationLoop(intervalMs: number = 3600000): Promise<void> {
      if (!initialized) {
        throw new Error('Retraining Orchestrator not initialized');
      }
      if (isRunning) {
        log.warn('Evaluation loop already running');
        return;
      }

      isRunning = true;
      log.info('Starting evaluation loop', { intervalMs });

      evaluationInterval = setInterval(async () => {
        try {
          const triggeredTriggers = await triggerManager.evaluateTriggers();
          
          if (triggeredTriggers.length > 0) {
            for (const trigger of triggeredTriggers) {
              log.info('Triggering retraining', {
                triggerId: trigger.id,
                modelTypes: trigger.modelTypes
              });
              
              await this.triggerRetraining(trigger.modelTypes);
            }
          }
        } catch (error) {
          log.error('Error in evaluation loop', { error });
        }
      }, intervalMs);
    },

    async stopEvaluationLoop(): Promise<void> {
      if (evaluationInterval) {
        clearInterval(evaluationInterval);
        evaluationInterval = null;
      }
      isRunning = false;
      log.info('Stopped evaluation loop');
    },

    async triggerRetraining(modelTypes: ModelType[]): Promise<PipelineExecutionResult[]> {
      if (!initialized) {
        throw new Error('Retraining Orchestrator not initialized');
      }

      const results: PipelineExecutionResult[] = [];

      for (const modelType of modelTypes) {
        try {
          log.info('Starting retraining', { modelType });
          const result = await pipelineClient.submitTrainingJob(modelType);
          results.push(result);
        } catch (error) {
          log.error('Failed to start retraining', {
            modelType,
            error
          });
        }
      }

      return results;
    },

    async close(): Promise<void> {
      await this.stopEvaluationLoop();
      await pipelineClient.close();
      await triggerManager.close();
      log.info('Closed Retraining Orchestrator');
      initialized = false;
    }
  };
}
