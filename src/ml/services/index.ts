/**
 * Casper Vertex AI ML Infrastructure - ML Services
 * 
 * High-level service layer that integrates all ML components
 * for the Casper financial assistant.
 * 
 * @module @casper/ml/services
 */

import {
  ModelType,
  ModelStatus,
  ModelVersion,
  VertexAIConfig,
  PredictionRequest,
  PredictionResponse,
  TrainingMetrics,
  PipelineExecutionResult,
  ABTestResult,
  ModelMonitoringAlert
} from '../types';
import { buildConfig, validateConfig } from '../config';
import {
  createTrainingPipelineClient,
  createTrainingTriggerManager,
  createDataDriftDetector,
  createPerformanceMonitor,
  createRetrainingOrchestrator,
  TrainingPipelineClient,
  TrainingTriggerManager,
  RetrainingOrchestrator,
  DataDriftDetector,
  PerformanceMonitor
} from '../pipelines';
import {
  createFeatureStoreClient,
  FeatureStoreClient,
  FeatureEngineer
} from '../feature-store';
import {
  createModelRegistry,
  createModelDeploymentClient,
  createBlueGreenDeploymentOrchestrator,
  createCanaryDeploymentOrchestrator,
  ModelRegistry,
  ModelDeploymentClient,
  BlueGreenDeploymentOrchestrator,
  CanaryDeploymentOrchestrator
} from '../deployment';
import {
  createABTestManager,
  ABTestManager,
  ABTestExperiment
} from '../ab-testing';
import {
  createModelMonitoringService,
  createEmailAlertHandler,
  createPubSubAlertHandler,
  createCloudMonitoringAlertHandler,
  createCompositeAlertHandler,
  ModelMonitoringService,
  AlertHandler
} from '../monitoring';
import { getLogger } from '../../bot/utils/logger';
const _logger = getLogger();

/**
 * Logger interface
 */
export interface MLServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

/**
 * ML Service configuration
 */
export interface MLServiceConfig {
  /** Vertex AI configuration */
  vertexAIConfig?: VertexAIConfig;
  /** Enable auto-retraining */
  enableAutoRetraining: boolean;
  /** Enable A/B testing */
  enableABTesting: boolean;
  /** Enable monitoring */
  enableMonitoring: boolean;
  /** Alert notification emails */
  alertEmails?: string[];
  /** Pub/Sub topic for alerts */
  alertPubSubTopic?: string;
  /** Logger instance */
  logger?: MLServiceLogger;
}

/**
 * Main ML Service that orchestrates all ML components
 */
export class MLService {
  private config: MLServiceConfig;
  private vertexConfig: VertexAIConfig;
  private logger: MLServiceLogger;
  
  // Core components
  private pipelineClient: TrainingPipelineClient | null = null;
  private triggerManager: TrainingTriggerManager | null = null;
  private driftDetector: DataDriftDetector | null = null;
  private performanceMonitor: PerformanceMonitor | null = null;
  private retrainingOrchestrator: RetrainingOrchestrator | null = null;
  private featureStore: FeatureStoreClient | null = null;
  private modelRegistry: ModelRegistry | null = null;
  private deploymentClient: ModelDeploymentClient | null = null;
  private blueGreenOrchestrator: BlueGreenDeploymentOrchestrator | null = null;
  private canaryOrchestrator: CanaryDeploymentOrchestrator | null = null;
  private abTestManager: ABTestManager | null = null;
  private monitoringService: ModelMonitoringService | null = null;
  
  private initialized = false;

  constructor(config: MLServiceConfig) {
    this.config = config;
    this.vertexConfig = config.vertexAIConfig || buildConfig();
    this.logger = config.logger || this.createDefaultLogger();

    // Validate configuration
    const errors = validateConfig(this.vertexConfig);
    if (errors.length > 0) {
      throw new Error(`Invalid ML configuration: ${errors.join(', ')}`);
    }
  }

  /**
   * Initialize all ML components
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      this.logger.warn('ML Service already initialized');
      return;
    }

    this.logger.info('Initializing ML Service');

    try {
      // Initialize feature store
      this.featureStore = createFeatureStoreClient({
        projectId: this.vertexConfig.projectId,
        region: this.vertexConfig.region,
        featureStoreId: this.vertexConfig.featureStoreId || 'casper-feature-store',
        onlineServingNodeCount: 1,
        onlineServingNodeType: 'read-node-count'
      });
      await this.featureStore.initialize();

      // Initialize drift detector
      this.driftDetector = createDataDriftDetector(this.vertexConfig, this.logger);
      await this.driftDetector.initialize();

      // Initialize performance monitor
      this.performanceMonitor = createPerformanceMonitor(this.vertexConfig, this.logger);
      await this.performanceMonitor.initialize();

      // Initialize pipeline client
      this.pipelineClient = createTrainingPipelineClient(this.vertexConfig, this.logger);
      await this.pipelineClient.initialize();

      // Initialize trigger manager
      this.triggerManager = createTrainingTriggerManager(
        this.vertexConfig,
        this.pipelineClient,
        this.driftDetector,
        this.performanceMonitor,
        this.logger
      );
      await this.triggerManager.initialize();

      // Initialize model registry
      this.modelRegistry = createModelRegistry(this.vertexConfig, this.logger);
      await this.modelRegistry.initialize();

      // Initialize deployment client
      this.deploymentClient = createModelDeploymentClient(
        this.vertexConfig,
        this.modelRegistry,
        this.logger
      );
      await this.deploymentClient.initialize();

      // Initialize deployment orchestrators
      this.blueGreenOrchestrator = createBlueGreenDeploymentOrchestrator(
        this.vertexConfig,
        this.deploymentClient,
        this.modelRegistry,
        this.logger
      );
      await this.blueGreenOrchestrator.initialize();

      this.canaryOrchestrator = createCanaryDeploymentOrchestrator(
        this.vertexConfig,
        this.deploymentClient,
        this.modelRegistry,
        this.logger
      );
      await this.canaryOrchestrator.initialize();

      // Initialize A/B testing
      if (this.config.enableABTesting) {
        this.abTestManager = createABTestManager(this.vertexConfig, this.logger);
        await this.abTestManager.initialize();
      }

      // Initialize monitoring
      if (this.config.enableMonitoring) {
        const alertHandler = this.createAlertHandler();
        this.monitoringService = createModelMonitoringService(
          this.vertexConfig,
          this.driftDetector,
          this.performanceMonitor,
          alertHandler,
          this.logger
        );
        await this.monitoringService.initialize();
      }

      // Initialize retraining orchestrator
      if (this.config.enableAutoRetraining) {
        this.retrainingOrchestrator = createRetrainingOrchestrator(
          this.vertexConfig,
          this.pipelineClient,
          this.triggerManager,
          this.logger
        );
        await this.retrainingOrchestrator.initialize();
      }

      this.initialized = true;
      this.logger.info('ML Service initialized successfully');
    } catch (error) {
      this.logger.error('Failed to initialize ML Service', { error });
      throw error;
    }
  }

  /**
   * Train a model
   */
  async trainModel(modelType: ModelType): Promise<PipelineExecutionResult> {
    this.ensureInitialized();
    
    if (!this.pipelineClient) {
      throw new Error('Pipeline client not available');
    }

    this.logger.info('Starting model training', { modelType });
    return this.pipelineClient.submitTrainingJob(modelType);
  }

  /**
   * Deploy a model version
   */
  async deployModel(
    modelVersion: ModelVersion,
    endpointId?: string
  ): Promise<{ deploymentId: string; endpointId: string }> {
    this.ensureInitialized();

    if (!this.deploymentClient) {
      throw new Error('Deployment client not available');
    }

    // Register model first
    if (this.modelRegistry) {
      await this.modelRegistry.registerModel(modelVersion);
    }

    // Create or get endpoint
    let targetEndpointId = endpointId;
    if (!targetEndpointId) {
      const endpoint = await this.deploymentClient.createEndpoint(modelVersion.modelType);
      targetEndpointId = endpoint.id;
    }

    const result = await this.deploymentClient.deployModel(
      targetEndpointId,
      modelVersion
    );

    return {
      deploymentId: result.deploymentId,
      endpointId: targetEndpointId
    };
  }

  /**
   * Make predictions using a deployed model
   */
  async predict(request: PredictionRequest): Promise<PredictionResponse> {
    this.ensureInitialized();

    if (!this.deploymentClient) {
      throw new Error('Deployment client not available');
    }

    return this.deploymentClient.predict(request);
  }

  /**
   * Create an A/B test experiment
   */
  async createABTestExperiment(
    config: import('../types').ABTestConfig
  ): Promise<ABTestExperiment> {
    this.ensureInitialized();

    if (!this.abTestManager) {
      throw new Error('A/B testing is not enabled');
    }

    return this.abTestManager.createExperiment(config);
  }

  /**
   * Start an A/B test experiment
   */
  async startABTestExperiment(experimentId: string): Promise<void> {
    this.ensureInitialized();

    if (!this.abTestManager) {
      throw new Error('A/B testing is not enabled');
    }

    return this.abTestManager.startExperiment(experimentId);
  }

  /**
   * Get A/B test results
   */
  async getABTestResults(experimentId: string): Promise<ABTestResult | null> {
    this.ensureInitialized();

    if (!this.abTestManager) {
      throw new Error('A/B testing is not enabled');
    }

    const experiment = await this.abTestManager.getExperiment(experimentId);
    if (!experiment) {
      return null;
    }

    return this.abTestManager.analyzeResults(experimentId);
  }

  /**
   * Get monitoring alerts
   */
  async getAlerts(modelType?: ModelType, limit?: number): Promise<ModelMonitoringAlert[]> {
    this.ensureInitialized();

    if (!this.monitoringService) {
      throw new Error('Monitoring is not enabled');
    }

    return this.monitoringService.getAlerts(modelType, limit);
  }

  /**
   * Acknowledge an alert
   */
  async acknowledgeAlert(alertId: string, acknowledgedBy: string): Promise<void> {
    this.ensureInitialized();

    if (!this.monitoringService) {
      throw new Error('Monitoring is not enabled');
    }

    return this.monitoringService.acknowledgeAlert(alertId, acknowledgedBy);
  }

  /**
   * Get model version by type
   */
  async getModelVersion(modelType: ModelType): Promise<ModelVersion | null> {
    this.ensureInitialized();

    if (!this.modelRegistry) {
      throw new Error('Model registry not available');
    }

    return this.modelRegistry.getLatestModelVersion(modelType);
  }

  /**
   * Update model metrics
   */
  async updateModelMetrics(
    modelId: string,
    version: string,
    metrics: TrainingMetrics
  ): Promise<void> {
    this.ensureInitialized();

    if (!this.modelRegistry) {
      throw new Error('Model registry not available');
    }

    return this.modelRegistry.updateModelMetrics(modelId, version, metrics);
  }

  /**
   * Start monitoring
   */
  async startMonitoring(): Promise<void> {
    this.ensureInitialized();

    if (!this.monitoringService) {
      throw new Error('Monitoring is not enabled');
    }

    return this.monitoringService.startMonitoring();
  }

  /**
   * Stop monitoring
   */
  async stopMonitoring(): Promise<void> {
    if (this.monitoringService) {
      return this.monitoringService.stopMonitoring();
    }
  }

  /**
   * Start automated retraining
   */
  async startAutoRetraining(): Promise<void> {
    this.ensureInitialized();

    if (!this.retrainingOrchestrator) {
      throw new Error('Auto-retraining is not enabled');
    }

    return this.retrainingOrchestrator.runEvaluationLoop();
  }

  /**
   * Stop automated retraining
   */
  async stopAutoRetraining(): Promise<void> {
    if (this.retrainingOrchestrator) {
      return this.retrainingOrchestrator.stopEvaluationLoop();
    }
  }

  /**
   * Shutdown all components
   */
  async shutdown(): Promise<void> {
    this.logger.info('Shutting down ML Service');

    await this.stopAutoRetraining();
    await this.stopMonitoring();

    if (this.retrainingOrchestrator) {
      await this.retrainingOrchestrator.close();
    }

    if (this.monitoringService) {
      await this.monitoringService.close();
    }

    if (this.abTestManager) {
      await this.abTestManager.close();
    }

    if (this.canaryOrchestrator) {
      await this.canaryOrchestrator.close();
    }

    if (this.blueGreenOrchestrator) {
      await this.blueGreenOrchestrator.close();
    }

    if (this.deploymentClient) {
      await this.deploymentClient.close();
    }

    if (this.modelRegistry) {
      await this.modelRegistry.close();
    }

    if (this.triggerManager) {
      await this.triggerManager.close();
    }

    if (this.pipelineClient) {
      await this.pipelineClient.close();
    }

    if (this.performanceMonitor) {
      await this.performanceMonitor.close();
    }

    if (this.driftDetector) {
      await this.driftDetector.close();
    }

    if (this.featureStore) {
      await this.featureStore.close();
    }

    this.initialized = false;
    this.logger.info('ML Service shut down');
  }

  /**
   * Ensure service is initialized
   */
  private ensureInitialized(): void {
    if (!this.initialized) {
      throw new Error('ML Service not initialized. Call initialize() first.');
    }
  }

  /**
   * Create alert handler based on configuration
   */
  private createAlertHandler(): AlertHandler {
    const handlers: AlertHandler[] = [];

    // Always add Cloud Monitoring handler
    handlers.push(
      createCloudMonitoringAlertHandler(this.vertexConfig.projectId, this.logger)
    );

    // Add email handler if configured
    if (this.config.alertEmails && this.config.alertEmails.length > 0) {
      handlers.push(
        createEmailAlertHandler(this.config.alertEmails, this.logger)
      );
    }

    // Add Pub/Sub handler if configured
    if (this.config.alertPubSubTopic) {
      handlers.push(
        createPubSubAlertHandler(
          this.config.alertPubSubTopic,
          this.vertexConfig.projectId,
          this.logger
        )
      );
    }

    if (handlers.length === 1) {
      return handlers[0];
    }

    return createCompositeAlertHandler(handlers, this.logger);
  }

  /**
   * Create default logger
   */
  private createDefaultLogger(): MLServiceLogger {
    return {
      info: (message: string, metadata?: Record<string, unknown>) => {
        _logger.info(`[MLService INFO] ${message}`, metadata || '');
      },
      warn: (message: string, metadata?: Record<string, unknown>) => {
        _logger.warn(`[MLService WARN] ${message}`, metadata || '');
      },
      error: (message: string, metadata?: Record<string, unknown>) => {
        _logger.error(`[MLService ERROR] ${message}`, metadata || '');
      },
      debug: (message: string, metadata?: Record<string, unknown>) => {
        _logger.debug(`[MLService DEBUG] ${message}`, metadata || '');
      }
    };
  }
}

/**
 * Create ML Service instance
 */
export function createMLService(config: MLServiceConfig): MLService {
  return new MLService(config);
}
