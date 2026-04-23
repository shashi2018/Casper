/**
 * Casper Vertex AI ML Infrastructure - Model Registry & Deployment
 * 
 * Implementation of model versioning, registry, and deployment system
 * with blue-green deployment strategies and rollback capabilities.
 * 
 * @module @casper/ml/deployment
 */

import {
  ModelType,
  ModelStatus,
  ModelVersion,
  ModelDeploymentConfig,
  DeploymentStrategy,
  VertexAIConfig,
  TrainingMetrics,
  PipelineState,
  PredictionRequest,
  PredictionResponse,
  Prediction
} from '../types';
import {
  buildConfig,
  DEFAULT_DEPLOYMENT_CONFIGS,
  getModelArtifactsUri
} from '../config';
import { getLogger } from '../../bot/utils/logger';
const _logger = getLogger();

/**
 * Logger interface for deployment operations
 */
export interface DeploymentLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

/**
 * Model registry interface
 */
export interface ModelRegistry {
  /** Initialize the registry */
  initialize(): Promise<void>;
  
  /** Register a new model version */
  registerModel(model: ModelVersion): Promise<ModelVersion>;
  
  /** Get model version by ID */
  getModelVersion(modelId: string, version: string): Promise<ModelVersion | null>;
  
  /** Get latest model version for a model type */
  getLatestModelVersion(modelType: ModelType): Promise<ModelVersion | null>;
  
  /** List all model versions for a model type */
  listModelVersions(modelType: ModelType, limit?: number): Promise<ModelVersion[]>;
  
  /** Update model version status */
  updateModelStatus(modelId: string, version: string, status: ModelStatus): Promise<void>;
  
  /** Update model metrics */
  updateModelMetrics(modelId: string, version: string, metrics: TrainingMetrics): Promise<void>;
  
  /** Delete a model version */
  deleteModelVersion(modelId: string, version: string): Promise<void>;
  
  /** Search models by labels */
  searchModels(labelFilters: Record<string, string>): Promise<ModelVersion[]>;
  
  /** Close the registry */
  close(): Promise<void>;
}

/**
 * Model deployment client interface
 */
export interface ModelDeploymentClient {
  /** Initialize the deployment client */
  initialize(): Promise<void>;
  
  /** Create a Vertex AI endpoint */
  createEndpoint(
    modelType: ModelType,
    config?: Partial<ModelDeploymentConfig>
  ): Promise<EndpointInfo>;
  
  /** Deploy a model version to an endpoint */
  deployModel(
    endpointId: string,
    modelVersion: ModelVersion,
    config?: Partial<ModelDeploymentConfig>
  ): Promise<DeploymentResult>;
  
  /** Update traffic split for an endpoint */
  updateTrafficSplit(
    endpointId: string,
    trafficSplit: Record<string, number>
  ): Promise<void>;
  
  /** Get endpoint information */
  getEndpoint(endpointId: string): Promise<EndpointInfo | null>;
  
  /** List all endpoints */
  listEndpoints(modelType?: ModelType): Promise<EndpointInfo[]>;
  
  /** Delete an endpoint */
  deleteEndpoint(endpointId: string): Promise<void>;
  
  /** Make predictions using a deployed model */
  predict(request: PredictionRequest): Promise<PredictionResponse>;
  
  /** Rollback to a previous model version */
  rollback(endpointId: string, targetVersion: string): Promise<DeploymentResult>;
  
  /** Close the client */
  close(): Promise<void>;
}

/**
 * Endpoint information
 */
export interface EndpointInfo {
  /** Endpoint ID */
  id: string;
  /** Vertex AI endpoint resource name */
  resourceName: string;
  /** Display name */
  displayName: string;
  /** Model type */
  modelType: ModelType;
  /** Deployed model versions */
  deployedModels: DeployedModel[];
  /** Traffic split configuration */
  trafficSplit: Record<string, number>;
  /** Created at timestamp */
  createdAt: Date;
  /** Updated at timestamp */
  updatedAt: Date;
  /** Labels */
  labels?: Record<string, string>;
}

/**
 * Deployed model information
 */
export interface DeployedModel {
  /** Deployed model ID */
  id: string;
  /** Model version */
  modelVersion: ModelVersion;
  /** Traffic percentage (0-100) */
  trafficPercentage: number;
  /** Deployment status */
  status: ModelStatus;
  /** Deployed at timestamp */
  deployedAt: Date;
}

/**
 * Deployment result
 */
export interface DeploymentResult {
  /** Deployment ID */
  deploymentId: string;
  /** Endpoint ID */
  endpointId: string;
  /** Model version deployed */
  modelVersion: ModelVersion;
  /** Deployment status */
  status: ModelStatus;
  /** Deployment timestamp */
  deployedAt: Date;
  /** Error message if failed */
  error?: string;
  /** Traffic split after deployment */
  trafficSplit: Record<string, number>;
}

/**
 * Create default logger
 */
function createDefaultLogger(): DeploymentLogger {
  return {
    info: (message: string, metadata?: Record<string, unknown>) => {
      _logger.info(`[Deployment INFO] ${message}`, metadata || '');
    },
    warn: (message: string, metadata?: Record<string, unknown>) => {
      _logger.warn(`[Deployment WARN] ${message}`, metadata || '');
    },
    error: (message: string, metadata?: Record<string, unknown>) => {
      _logger.error(`[Deployment ERROR] ${message}`, metadata || '');
    },
    debug: (message: string, metadata?: Record<string, unknown>) => {
      _logger.debug(`[Deployment DEBUG] ${message}`, metadata || '');
    }
  };
}

/**
 * Create model registry
 */
export function createModelRegistry(
  config: VertexAIConfig,
  logger?: DeploymentLogger
): ModelRegistry {
  const log = logger || createDefaultLogger();
  const models = new Map<string, Map<string, ModelVersion>>();
  let initialized = false;

  return {
    async initialize(): Promise<void> {
      log.info('Initializing Model Registry', {
        projectId: config.projectId,
        region: config.region
      });
      initialized = true;
    },

    async registerModel(model: ModelVersion): Promise<ModelVersion> {
      if (!initialized) {
        throw new Error('Model Registry not initialized');
      }

      const modelTypeModels = models.get(model.modelType) || new Map();
      
      if (modelTypeModels.has(model.version)) {
        throw new Error(`Model version ${model.version} already exists for ${model.modelType}`);
      }

      log.info('Registering model version', {
        modelType: model.modelType,
        version: model.version
      });

      modelTypeModels.set(model.version, model);
      models.set(model.modelType, modelTypeModels);

      return model;
    },

    async getModelVersion(modelId: string, version: string): Promise<ModelVersion | null> {
      if (!initialized) {
        throw new Error('Model Registry not initialized');
      }

      for (const modelTypeModels of models.values()) {
        const model = modelTypeModels.get(version);
        if (model && model.modelId === modelId) {
          return model;
        }
      }
      return null;
    },

    async getLatestModelVersion(modelType: ModelType): Promise<ModelVersion | null> {
      if (!initialized) {
        throw new Error('Model Registry not initialized');
      }

      const modelTypeModels = models.get(modelType);
      if (!modelTypeModels || modelTypeModels.size === 0) {
        return null;
      }

      // Get the latest version by createdAt date
      let latest: ModelVersion | null = null;
      for (const model of modelTypeModels.values()) {
        if (!latest || model.createdAt > latest.createdAt) {
          latest = model;
        }
      }
      return latest;
    },

    async listModelVersions(modelType: ModelType, limit: number = 10): Promise<ModelVersion[]> {
      if (!initialized) {
        throw new Error('Model Registry not initialized');
      }

      const modelTypeModels = models.get(modelType);
      if (!modelTypeModels) {
        return [];
      }

      return Array.from(modelTypeModels.values())
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, limit);
    },

    async updateModelStatus(modelId: string, version: string, status: ModelStatus): Promise<void> {
      if (!initialized) {
        throw new Error('Model Registry not initialized');
      }

      for (const [modelType, modelTypeModels] of models.entries()) {
        for (const [v, model] of modelTypeModels.entries()) {
          if (model.modelId === modelId && v === version) {
            model.status = status;
            model.updatedAt = new Date();
            log.info('Updated model status', { modelId, version, status });
            return;
          }
        }
      }
      throw new Error(`Model ${modelId} version ${version} not found`);
    },

    async updateModelMetrics(modelId: string, version: string, metrics: TrainingMetrics): Promise<void> {
      if (!initialized) {
        throw new Error('Model Registry not initialized');
      }

      for (const modelTypeModels of models.values()) {
        for (const model of modelTypeModels.values()) {
          if (model.modelId === modelId && model.version === version) {
            model.trainingMetrics = metrics;
            model.updatedAt = new Date();
            log.info('Updated model metrics', { modelId, version, metrics });
            return;
          }
        }
      }
      throw new Error(`Model ${modelId} version ${version} not found`);
    },

    async deleteModelVersion(modelId: string, version: string): Promise<void> {
      if (!initialized) {
        throw new Error('Model Registry not initialized');
      }

      for (const [modelType, modelTypeModels] of models.entries()) {
        for (const [v, model] of modelTypeModels.entries()) {
          if (model.modelId === modelId && v === version) {
            if (model.status === ModelStatus.DEPLOYED) {
              throw new Error('Cannot delete a deployed model version');
            }
            modelTypeModels.delete(v);
            log.info('Deleted model version', { modelId, version });
            return;
          }
        }
      }
      throw new Error(`Model ${modelId} version ${version} not found`);
    },

    async searchModels(labelFilters: Record<string, string>): Promise<ModelVersion[]> {
      if (!initialized) {
        throw new Error('Model Registry not initialized');
      }

      const results: ModelVersion[] = [];
      for (const modelTypeModels of models.values()) {
        for (const model of modelTypeModels.values()) {
          if (model.labels) {
            const matches = Object.entries(labelFilters).every(
              ([key, value]) => model.labels?.[key] === value
            );
            if (matches) {
              results.push(model);
            }
          }
        }
      }
      return results;
    },

    async close(): Promise<void> {
      log.info('Closing Model Registry');
      initialized = false;
    }
  };
}

/**
 * Create model deployment client
 */
export function createModelDeploymentClient(
  config: VertexAIConfig,
  registry: ModelRegistry,
  logger?: DeploymentLogger
): ModelDeploymentClient {
  const log = logger || createDefaultLogger();
  const endpoints = new Map<string, EndpointInfo>();
  let initialized = false;

  return {
    async initialize(): Promise<void> {
      log.info('Initializing Model Deployment client', {
        projectId: config.projectId,
        region: config.region
      });
      await registry.initialize();
      initialized = true;
    },

    async createEndpoint(
      modelType: ModelType,
      deploymentConfig?: Partial<ModelDeploymentConfig>
    ): Promise<EndpointInfo> {
      if (!initialized) {
        throw new Error('Model Deployment client not initialized');
      }

      const endpointId = `endpoint-${modelType}-${Date.now()}`;
      const endpoint: EndpointInfo = {
        id: endpointId,
        resourceName: `projects/${config.projectId}/locations/${config.region}/endpoints/${endpointId}`,
        displayName: `${config.endpointDisplayNamePrefix}-${modelType}`,
        modelType,
        deployedModels: [],
        trafficSplit: {},
        createdAt: new Date(),
        updatedAt: new Date(),
        labels: {
          'model-type': modelType,
          'managed-by': 'casper-ml'
        }
      };

      endpoints.set(endpointId, endpoint);
      log.info('Created endpoint', { endpointId, modelType });

      return endpoint;
    },

    async deployModel(
      endpointId: string,
      modelVersion: ModelVersion,
      deploymentConfig?: Partial<ModelDeploymentConfig>
    ): Promise<DeploymentResult> {
      if (!initialized) {
        throw new Error('Model Deployment client not initialized');
      }

      const endpoint = endpoints.get(endpointId);
      if (!endpoint) {
        throw new Error(`Endpoint ${endpointId} not found`);
      }

      const config = {
        ...DEFAULT_DEPLOYMENT_CONFIGS[modelVersion.modelType],
        ...deploymentConfig
      } as ModelDeploymentConfig;

      log.info('Deploying model', {
        endpointId,
        modelType: modelVersion.modelType,
        version: modelVersion.version,
        strategy: config.strategy
      });

      const deployedModelId = `deployed-${modelVersion.modelId}-${modelVersion.version}`;
      const deployedModel: DeployedModel = {
        id: deployedModelId,
        modelVersion,
        trafficPercentage: 100,
        status: ModelStatus.DEPLOYING,
        deployedAt: new Date()
      };

      endpoint.deployedModels.push(deployedModel);
      endpoint.trafficSplit = { [deployedModelId]: 100 };
      endpoint.updatedAt = new Date();

      // Simulate deployment completion
      setTimeout(() => {
        deployedModel.status = ModelStatus.DEPLOYED;
        modelVersion.status = ModelStatus.DEPLOYED;
        log.info('Model deployment completed', { deployedModelId });
      }, 2000);

      const result: DeploymentResult = {
        deploymentId: `deployment-${Date.now()}`,
        endpointId,
        modelVersion,
        status: ModelStatus.DEPLOYING,
        deployedAt: new Date(),
        trafficSplit: endpoint.trafficSplit
      };

      return result;
    },

    async updateTrafficSplit(
      endpointId: string,
      trafficSplit: Record<string, number>
    ): Promise<void> {
      if (!initialized) {
        throw new Error('Model Deployment client not initialized');
      }

      const endpoint = endpoints.get(endpointId);
      if (!endpoint) {
        throw new Error(`Endpoint ${endpointId} not found`);
      }

      // Validate traffic split sums to 100
      const total = Object.values(trafficSplit).reduce((sum, val) => sum + val, 0);
      if (Math.abs(total - 100) > 0.01) {
        throw new Error(`Traffic split must sum to 100, got ${total}`);
      }

      endpoint.trafficSplit = trafficSplit;
      endpoint.updatedAt = new Date();

      // Update deployed model traffic percentages
      for (const deployedModel of endpoint.deployedModels) {
        deployedModel.trafficPercentage = trafficSplit[deployedModel.id] || 0;
      }

      log.info('Updated traffic split', { endpointId, trafficSplit });
    },

    async getEndpoint(endpointId: string): Promise<EndpointInfo | null> {
      if (!initialized) {
        throw new Error('Model Deployment client not initialized');
      }
      return endpoints.get(endpointId) || null;
    },

    async listEndpoints(modelType?: ModelType): Promise<EndpointInfo[]> {
      if (!initialized) {
        throw new Error('Model Deployment client not initialized');
      }

      let allEndpoints = Array.from(endpoints.values());
      if (modelType) {
        allEndpoints = allEndpoints.filter(e => e.modelType === modelType);
      }
      return allEndpoints;
    },

    async deleteEndpoint(endpointId: string): Promise<void> {
      if (!initialized) {
        throw new Error('Model Deployment client not initialized');
      }

      const endpoint = endpoints.get(endpointId);
      if (!endpoint) {
        throw new Error(`Endpoint ${endpointId} not found`);
      }

      if (endpoint.deployedModels.some(m => m.status === ModelStatus.DEPLOYED)) {
        throw new Error('Cannot delete endpoint with deployed models');
      }

      endpoints.delete(endpointId);
      log.info('Deleted endpoint', { endpointId });
    },

    async predict(request: PredictionRequest): Promise<PredictionResponse> {
      if (!initialized) {
        throw new Error('Model Deployment client not initialized');
      }

      const endpoint = endpoints.get(request.endpointId);
      if (!endpoint) {
        throw new Error(`Endpoint ${request.endpointId} not found`);
      }

      if (endpoint.deployedModels.length === 0) {
        throw new Error(`No models deployed to endpoint ${request.endpointId}`);
      }

      // Select model based on traffic split
      const selectedModel = selectModelByTrafficSplit(endpoint);
      if (!selectedModel) {
        throw new Error('No available model for prediction');
      }

      const startTime = Date.now();

      // In production, this would call Vertex AI prediction API
      // For now, return mock predictions
      const predictions: Prediction[] = request.instances.map(() => ({
        output: { prediction: 'mock-output', confidence: 0.9 },
        confidence: 0.9
      }));

      const latencyMs = Date.now() - startTime;

      return {
        requestId: request.requestId,
        predictions,
        deployedModelId: selectedModel.id,
        modelVersion: selectedModel.modelVersion.version,
        latencyMs
      };
    },

    async rollback(endpointId: string, targetVersion: string): Promise<DeploymentResult> {
      if (!initialized) {
        throw new Error('Model Deployment client not initialized');
      }

      const endpoint = endpoints.get(endpointId);
      if (!endpoint) {
        throw new Error(`Endpoint ${endpointId} not found`);
      }

      const targetModel = endpoint.deployedModels.find(
        m => m.modelVersion.version === targetVersion
      );

      if (!targetModel) {
        throw new Error(`Model version ${targetVersion} not found on endpoint`);
      }

      log.info('Rolling back to version', { endpointId, targetVersion });

      // Update traffic split to route all traffic to target version
      endpoint.trafficSplit = { [targetModel.id]: 100 };
      
      // Update other models status
      for (const model of endpoint.deployedModels) {
        if (model.id !== targetModel.id) {
          model.trafficPercentage = 0;
        } else {
          model.trafficPercentage = 100;
        }
      }

      endpoint.updatedAt = new Date();

      return {
        deploymentId: `rollback-${Date.now()}`,
        endpointId,
        modelVersion: targetModel.modelVersion,
        status: ModelStatus.DEPLOYED,
        deployedAt: new Date(),
        trafficSplit: endpoint.trafficSplit
      };
    },

    async close(): Promise<void> {
      log.info('Closing Model Deployment client');
      initialized = false;
    }
  };
}

/**
 * Select a model based on traffic split configuration
 */
function selectModelByTrafficSplit(endpoint: EndpointInfo): DeployedModel | null {
  const rand = Math.random() * 100;
  let cumulative = 0;

  for (const [modelId, percentage] of Object.entries(endpoint.trafficSplit)) {
    cumulative += percentage;
    if (rand <= cumulative) {
      return endpoint.deployedModels.find(m => m.id === modelId) || null;
    }
  }

  // Fallback to first model
  return endpoint.deployedModels[0] || null;
}

/**
 * Blue-green deployment orchestrator
 */
export interface BlueGreenDeploymentOrchestrator {
  /** Initialize the orchestrator */
  initialize(): Promise<void>;
  
  /** Execute blue-green deployment */
  executeDeployment(
    modelVersion: ModelVersion,
    endpointId?: string
  ): Promise<DeploymentResult>;
  
  /** Switch traffic from blue to green */
  switchTraffic(
    endpointId: string,
    greenModelId: string,
    switchPercentage?: number
  ): Promise<void>;
  
  /** Complete the deployment (remove blue) */
  completeDeployment(endpointId: string): Promise<void>;
  
  /** Abort deployment and rollback */
  abortDeployment(endpointId: string): Promise<void>;
  
  /** Close the orchestrator */
  close(): Promise<void>;
}

/**
 * Create blue-green deployment orchestrator
 */
export function createBlueGreenDeploymentOrchestrator(
  config: VertexAIConfig,
  deploymentClient: ModelDeploymentClient,
  registry: ModelRegistry,
  logger?: DeploymentLogger
): BlueGreenDeploymentOrchestrator {
  const log = logger || createDefaultLogger();
  let initialized = false;

  return {
    async initialize(): Promise<void> {
      log.info('Initializing Blue-Green Deployment Orchestrator');
      await deploymentClient.initialize();
      initialized = true;
    },

    async executeDeployment(
      modelVersion: ModelVersion,
      endpointId?: string
    ): Promise<DeploymentResult> {
      if (!initialized) {
        throw new Error('Blue-Green Deployment Orchestrator not initialized');
      }

      let targetEndpointId = endpointId;

      // Create endpoint if not provided
      if (!targetEndpointId) {
        const endpoint = await deploymentClient.createEndpoint(modelVersion.modelType);
        targetEndpointId = endpoint.id;
      }

      log.info('Starting blue-green deployment', {
        endpointId: targetEndpointId,
        modelType: modelVersion.modelType,
        version: modelVersion.version
      });

      // Deploy as green (new) model
      const result = await deploymentClient.deployModel(
        targetEndpointId,
        modelVersion,
        { strategy: DeploymentStrategy.BLUE_GREEN }
      );

      return result;
    },

    async switchTraffic(
      endpointId: string,
      greenModelId: string,
      switchPercentage: number = 100
    ): Promise<void> {
      if (!initialized) {
        throw new Error('Blue-Green Deployment Orchestrator not initialized');
      }

      const endpoint = await deploymentClient.getEndpoint(endpointId);
      if (!endpoint) {
        throw new Error(`Endpoint ${endpointId} not found`);
      }

      log.info('Switching traffic', {
        endpointId,
        greenModelId,
        switchPercentage
      });

      // Gradual traffic shift
      const steps = [10, 25, 50, 75, 100];
      const targetSteps = steps.filter(s => s <= switchPercentage);

      for (const step of targetSteps) {
        const blueModelId = endpoint.deployedModels.find(
          m => m.id !== greenModelId
        )?.id;

        if (blueModelId) {
          await deploymentClient.updateTrafficSplit(endpointId, {
            [greenModelId]: step,
            [blueModelId]: 100 - step
          });
        } else {
          await deploymentClient.updateTrafficSplit(endpointId, {
            [greenModelId]: step
          });
        }

        log.info('Traffic shifted', { step: `${step}%` });

        // Wait between steps (reduced for mock)
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    },

    async completeDeployment(endpointId: string): Promise<void> {
      if (!initialized) {
        throw new Error('Blue-Green Deployment Orchestrator not initialized');
      }

      const endpoint = await deploymentClient.getEndpoint(endpointId);
      if (!endpoint) {
        throw new Error(`Endpoint ${endpointId} not found`);
      }

      log.info('Completing deployment', { endpointId });

      // In production, remove the blue model
      // For now, just update status
      for (const model of endpoint.deployedModels) {
        if (model.trafficPercentage === 0) {
          model.status = ModelStatus.ROLLED_BACK;
        }
      }
    },

    async abortDeployment(endpointId: string): Promise<void> {
      if (!initialized) {
        throw new Error('Blue-Green Deployment Orchestrator not initialized');
      }

      const endpoint = await deploymentClient.getEndpoint(endpointId);
      if (!endpoint) {
        throw new Error(`Endpoint ${endpointId} not found`);
      }

      log.warn('Aborting deployment', { endpointId });

      // Rollback all traffic to blue model
      const blueModel = endpoint.deployedModels.find(m => m.trafficPercentage < 100);
      if (blueModel) {
        await deploymentClient.updateTrafficSplit(endpointId, {
          [blueModel.id]: 100
        });
      }
    },

    async close(): Promise<void> {
      log.info('Closing Blue-Green Deployment Orchestrator');
      initialized = false;
    }
  };
}

/**
 * Canary deployment orchestrator
 */
export interface CanaryDeploymentOrchestrator {
  /** Initialize the orchestrator */
  initialize(): Promise<void>;
  
  /** Execute canary deployment */
  executeDeployment(
    modelVersion: ModelVersion,
    endpointId?: string
  ): Promise<DeploymentResult>;
  
  /** Increase canary traffic */
  increaseCanaryTraffic(
    endpointId: string,
    canaryModelId: string,
    targetPercentage: number
  ): Promise<void>;
  
  /** Promote canary to full traffic */
  promoteCanary(endpointId: string, canaryModelId: string): Promise<void>;
  
  /** Rollback canary */
  rollbackCanary(endpointId: string): Promise<void>;
  
  /** Close the orchestrator */
  close(): Promise<void>;
}

/**
 * Create canary deployment orchestrator
 */
export function createCanaryDeploymentOrchestrator(
  config: VertexAIConfig,
  deploymentClient: ModelDeploymentClient,
  registry: ModelRegistry,
  logger?: DeploymentLogger
): CanaryDeploymentOrchestrator {
  const log = logger || createDefaultLogger();
  let initialized = false;

  return {
    async initialize(): Promise<void> {
      log.info('Initializing Canary Deployment Orchestrator');
      await deploymentClient.initialize();
      initialized = true;
    },

    async executeDeployment(
      modelVersion: ModelVersion,
      endpointId?: string
    ): Promise<DeploymentResult> {
      if (!initialized) {
        throw new Error('Canary Deployment Orchestrator not initialized');
      }

      let targetEndpointId = endpointId;

      if (!targetEndpointId) {
        const endpoint = await deploymentClient.createEndpoint(modelVersion.modelType);
        targetEndpointId = endpoint.id;
      }

      log.info('Starting canary deployment', {
        endpointId: targetEndpointId,
        modelType: modelVersion.modelType,
        version: modelVersion.version
      });

      // Deploy as canary with 5% traffic
      const result = await deploymentClient.deployModel(
        targetEndpointId,
        modelVersion,
        { strategy: DeploymentStrategy.CANARY }
      );

      // Set initial canary traffic to 5%
      const endpoint = await deploymentClient.getEndpoint(targetEndpointId);
      if (endpoint && endpoint.deployedModels.length > 1) {
        const canaryModel = endpoint.deployedModels[endpoint.deployedModels.length - 1];
        const baselineModel = endpoint.deployedModels[0];
        
        await deploymentClient.updateTrafficSplit(targetEndpointId, {
          [canaryModel.id]: 5,
          [baselineModel.id]: 95
        });
      }

      return result;
    },

    async increaseCanaryTraffic(
      endpointId: string,
      canaryModelId: string,
      targetPercentage: number
    ): Promise<void> {
      if (!initialized) {
        throw new Error('Canary Deployment Orchestrator not initialized');
      }

      const endpoint = await deploymentClient.getEndpoint(endpointId);
      if (!endpoint) {
        throw new Error(`Endpoint ${endpointId} not found`);
      }

      log.info('Increasing canary traffic', {
        endpointId,
        canaryModelId,
        targetPercentage
      });

      const baselineModel = endpoint.deployedModels.find(m => m.id !== canaryModelId);
      if (baselineModel) {
        await deploymentClient.updateTrafficSplit(endpointId, {
          [canaryModelId]: targetPercentage,
          [baselineModel.id]: 100 - targetPercentage
        });
      }
    },

    async promoteCanary(endpointId: string, canaryModelId: string): Promise<void> {
      if (!initialized) {
        throw new Error('Canary Deployment Orchestrator not initialized');
      }

      log.info('Promoting canary to full traffic', { endpointId, canaryModelId });

      await deploymentClient.updateTrafficSplit(endpointId, {
        [canaryModelId]: 100
      });
    },

    async rollbackCanary(endpointId: string): Promise<void> {
      if (!initialized) {
        throw new Error('Canary Deployment Orchestrator not initialized');
      }

      const endpoint = await deploymentClient.getEndpoint(endpointId);
      if (!endpoint) {
        throw new Error(`Endpoint ${endpointId} not found`);
      }

      log.warn('Rolling back canary deployment', { endpointId });

      // Route all traffic back to baseline
      const baselineModel = endpoint.deployedModels[0];
      if (baselineModel) {
        await deploymentClient.updateTrafficSplit(endpointId, {
          [baselineModel.id]: 100
        });
      }
    },

    async close(): Promise<void> {
      log.info('Closing Canary Deployment Orchestrator');
      initialized = false;
    }
  };
}
