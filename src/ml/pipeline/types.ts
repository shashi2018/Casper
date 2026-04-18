/**
 * Casper Enhanced ML Pipeline - Type Definitions
 * 
 * Type definitions for the ML pipeline integration system including
 * model orchestration, registry, and inference engine.
 * 
 * @module @casper/ml/pipeline/types
 */

import { DataDomain } from '../../pipeline/types';

/**
 * ML Model status
 */
export enum ModelStatus {
  /** Model is being trained */
  TRAINING = 'training',
  /** Model is ready for inference */
  READY = 'ready',
  /** Model is being deployed */
  DEPLOYING = 'deploying',
  /** Model is active and serving */
  ACTIVE = 'active',
  /** Model is deprecated */
  DEPRECATED = 'deprecated',
  /** Model has an error */
  ERROR = 'error'
}

/**
 * ML Model type
 */
export enum MLModelType {
  /** Health-aware time management model */
  HEALTH_AWARE_TIME = 'health_aware_time',
  /** Cross-domain recommendation model */
  CROSS_DOMAIN_RECOMMENDATION = 'cross_domain_recommendation',
  /** Predictive analytics model */
  PREDICTIVE_ANALYTICS = 'predictive_analytics',
  /** Real-time intelligence model */
  REAL_TIME_INTELLIGENCE = 'real_time_intelligence',
  /** NLP model */
  NLP = 'nlp',
  /** Investment model */
  INVESTMENT = 'investment',
  /** Spending model */
  SPENDING = 'spending',
  /** Time management model */
  TIME_MANAGEMENT = 'time_management'
}

/**
 * Inference request
 */
export interface InferenceRequest {
  /** Request ID */
  id: string;
  /** User ID */
  userId: string;
  /** Model type */
  modelType: MLModelType;
  /** Model version (optional, uses latest if not specified) */
  modelVersion?: string;
  /** Input data */
  inputData: Record<string, unknown>;
  /** Request metadata */
  metadata?: Record<string, unknown>;
  /** Request timestamp */
  timestamp: Date;
  /** Priority */
  priority: 'low' | 'medium' | 'high' | 'critical';
}

/**
 * Inference response
 */
export interface InferenceResponse {
  /** Response ID */
  id: string;
  /** Request ID */
  requestId: string;
  /** User ID */
  userId: string;
  /** Model type */
  modelType: MLModelType;
  /** Model version */
  modelVersion: string;
  /** Output data */
  outputData: Record<string, unknown>;
  /** Confidence score (0-1) */
  confidence: number;
  /** Processing time (ms) */
  processingTimeMs: number;
  /** Response timestamp */
  timestamp: Date;
  /** Errors (if any) */
  errors?: InferenceError[];
}

/**
 * Inference error
 */
export interface InferenceError {
  /** Error code */
  code: string;
  /** Error message */
  message: string;
  /** Error details */
  details?: Record<string, unknown>;
}

/**
 * ML Model metadata
 */
export interface ModelMetadata {
  /** Model ID */
  id: string;
  /** Model name */
  name: string;
  /** Model type */
  modelType: MLModelType;
  /** Model version */
  version: string;
  /** Model status */
  status: ModelStatus;
  /** Supported domains */
  supportedDomains: DataDomain[];
  /** Training data size */
  trainingDataSize?: number;
  /** Training completed at */
  trainingCompletedAt?: Date;
  /** Deployed at */
  deployedAt?: Date;
  /** Model accuracy */
  accuracy?: number;
  /** Model description */
  description?: string;
  /** Model tags */
  tags?: string[];
  /** Created at */
  createdAt: Date;
  /** Updated at */
  updatedAt: Date;
}

/**
 * Model registry entry
 */
export interface ModelRegistryEntry {
  /** Model metadata */
  metadata: ModelMetadata;
  /** Model artifact path */
  artifactPath: string;
  /** Model configuration */
  config: Record<string, unknown>;
  /** Performance metrics */
  performanceMetrics: ModelPerformanceMetrics;
  /** A/B test group (if applicable) */
  abTestGroup?: string;
  /** Traffic weight (0-1) */
  trafficWeight: number;
}

/**
 * Model performance metrics
 */
export interface ModelPerformanceMetrics {
  /** Total predictions */
  totalPredictions: number;
  /** Average latency (ms) */
  averageLatencyMs: number;
  /** P95 latency (ms) */
  p95LatencyMs: number;
  /** P99 latency (ms) */
  p99LatencyMs: number;
  /** Error rate (0-1) */
  errorRate: number;
  /** Last prediction timestamp */
  lastPredictionAt?: Date;
  /** Accuracy score */
  accuracyScore?: number;
}

/**
 * Pipeline orchestration request
 */
export interface PipelineOrchestrationRequest {
  /** Request ID */
  id: string;
  /** User ID */
  userId: string;
  /** Models to run */
  modelTypes: MLModelType[];
  /** Input data */
  inputData: Record<string, unknown>;
  /** Run in parallel */
  parallel: boolean;
  /** Timeout (ms) */
  timeoutMs: number;
  /** Priority */
  priority: 'low' | 'medium' | 'high' | 'critical';
}

/**
 * Pipeline orchestration result
 */
export interface PipelineOrchestrationResult {
  /** Request ID */
  requestId: string;
  /** User ID */
  userId: string;
  /** Individual model results */
  modelResults: Record<string, InferenceResponse>;
  /** Combined insights */
  combinedInsights: CombinedInsight[];
  /** Total processing time (ms) */
  totalProcessingTimeMs: number;
  /** Status */
  status: 'success' | 'partial' | 'failed';
  /** Errors */
  errors: InferenceError[];
  /** Completed at */
  completedAt: Date;
}

/**
 * Combined insight from multiple models
 */
export interface CombinedInsight {
  /** Insight ID */
  id: string;
  /** Insight title */
  title: string;
  /** Insight description */
  description: string;
  /** Source models */
  sourceModels: MLModelType[];
  /** Confidence (0-1) */
  confidence: number;
  /** Priority */
  priority: 'low' | 'medium' | 'high' | 'critical';
  /** Recommended actions */
  actions: string[];
}

/**
 * ML Pipeline configuration
 */
export interface MLPipelineConfig {
  /** Pipeline enabled */
  enabled: boolean;
  /** Model registry configuration */
  modelRegistry: {
    /** Enable model registry */
    enabled: boolean;
    /** Maximum models per type */
    maxModelsPerType: number;
    /** Auto-deploy best model */
    autoDeployBestModel: boolean;
    /** Model retention days */
    modelRetentionDays: number;
  };
  /** Inference engine configuration */
  inferenceEngine: {
    /** Enable inference engine */
    enabled: boolean;
    /** Maximum concurrent inferences */
    maxConcurrentInferences: number;
    /** Default timeout (ms) */
    defaultTimeoutMs: number;
    /** Enable caching */
    enableCaching: boolean;
    /** Cache TTL (seconds) */
    cacheTtlSeconds: number;
  };
  /** Orchestration configuration */
  orchestration: {
    /** Enable orchestration */
    enabled: boolean;
    /** Default parallel execution */
    defaultParallel: boolean;
    /** Maximum models per request */
    maxModelsPerRequest: number;
  };
}

/**
 * Default ML Pipeline configuration
 */
export const DEFAULT_ML_PIPELINE_CONFIG: MLPipelineConfig = {
  enabled: true,
  modelRegistry: {
    enabled: true,
    maxModelsPerType: 10,
    autoDeployBestModel: true,
    modelRetentionDays: 90
  },
  inferenceEngine: {
    enabled: true,
    maxConcurrentInferences: 100,
    defaultTimeoutMs: 30000,
    enableCaching: true,
    cacheTtlSeconds: 300
  },
  orchestration: {
    enabled: true,
    defaultParallel: true,
    maxModelsPerRequest: 5
  }
};
