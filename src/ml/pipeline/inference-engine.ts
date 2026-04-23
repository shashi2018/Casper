/**
 * Casper Enhanced ML Pipeline - Inference Engine
 * 
 * Unified inference engine that routes requests to appropriate ML models
 * and manages inference caching and performance tracking.
 * 
 * @module @casper/ml/pipeline/inference-engine
 */

import {
  InferenceRequest,
  InferenceResponse,
  InferenceError,
  MLModelType,
  MLPipelineConfig,
  DEFAULT_ML_PIPELINE_CONFIG
} from './types';

import { buildMLPipelineConfig } from './config';
import { ModelRegistry, createModelRegistry } from './model-registry';
import { getLogger } from '../../bot/utils/logger';

/**
 * Logger interface
 */
interface ServiceLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

const defaultLogger: ServiceLogger = {
  info: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.info(msg, meta ?? {}); },
  warn: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.warn(msg, meta ?? {}); },
  error: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.error(msg, meta ?? {}); },
  debug: (msg: string, meta?: Record<string, unknown>) => { const _wl = getLogger(); _wl.debug(msg, meta ?? {}); }
};

/**
 * Model handler interface
 */
interface ModelHandler {
  /** Model type this handler supports */
  modelType: MLModelType;
  /** Run inference */
  predict(inputData: Record<string, unknown>): Promise<Record<string, unknown>>;
  /** Get model version */
  getVersion(): string;
}

/**
 * Cache entry
 */
interface CacheEntry {
  /** Cached result */
  result: Record<string, unknown>;
  /** Confidence */
  confidence: number;
  /** Expiration timestamp */
  expiresAt: Date;
}

/**
 * Unified Inference Engine
 * 
 * Routes inference requests to appropriate model handlers,
 * manages caching, and tracks performance metrics.
 */
export class InferenceEngine {
  private readonly config: MLPipelineConfig;
  private readonly logger: ServiceLogger;
  private readonly modelRegistry: ModelRegistry;
  private readonly modelHandlers: Map<MLModelType, ModelHandler> = new Map();
  private readonly cache: Map<string, CacheEntry> = new Map();
  private activeInferences = 0;

  /**
   * Create a new inference engine
   * 
   * @param config - Pipeline configuration
   * @param logger - Optional logger
   */
  constructor(
    config?: Partial<MLPipelineConfig>,
    logger?: ServiceLogger
  ) {
    this.config = buildMLPipelineConfig(config);
    this.logger = logger || defaultLogger;
    this.modelRegistry = createModelRegistry(config, logger);
  }

  /**
   * Register a model handler
   * 
   * @param handler - Model handler to register
   */
  registerModelHandler(handler: ModelHandler): void {
    this.modelHandlers.set(handler.modelType, handler);
    this.logger.info('Model handler registered', { modelType: handler.modelType });
  }

  /**
   * Run inference
   * 
   * @param request - Inference request
   * @returns Inference response
   */
  async runInference(request: InferenceRequest): Promise<InferenceResponse> {
    if (!this.config.inferenceEngine.enabled) {
      throw new Error('Inference engine is disabled');
    }

    // Check concurrent inference limit
    if (this.activeInferences >= this.config.inferenceEngine.maxConcurrentInferences) {
      throw new Error('Maximum concurrent inferences reached');
    }

    const startTime = Date.now();
    this.activeInferences++;

    try {
      // Check cache
      if (this.config.inferenceEngine.enableCaching) {
        const cachedResult = this.checkCache(request);
        if (cachedResult) {
          return {
            id: `resp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            requestId: request.id,
            userId: request.userId,
            modelType: request.modelType,
            modelVersion: 'cached',
            outputData: cachedResult.result,
            confidence: cachedResult.confidence,
            processingTimeMs: 0,
            timestamp: new Date()
          };
        }
      }

      // Get model handler
      const handler = this.modelHandlers.get(request.modelType);
      if (!handler) {
        throw new Error(`No handler registered for model type: ${request.modelType}`);
      }

      // Run prediction with timeout
      const timeout = request.metadata?.timeoutMs as number || this.config.inferenceEngine.defaultTimeoutMs;
      const result = await this.runWithTimeout(
        () => handler.predict(request.inputData),
        timeout
      );

      const processingTimeMs = Date.now() - startTime;

      // Build response
      const response: InferenceResponse = {
        id: `resp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        requestId: request.id,
        userId: request.userId,
        modelType: request.modelType,
        modelVersion: handler.getVersion(),
        outputData: result,
        confidence: (result.confidence as number) || 0.5,
        processingTimeMs,
        timestamp: new Date()
      };

      // Cache result
      if (this.config.inferenceEngine.enableCaching) {
        this.storeCache(request, response);
      }

      // Update model performance metrics
      this.modelRegistry.updatePerformanceMetrics(request.modelType.toString(), {
        totalPredictions: (this.modelRegistry.getModel(request.modelType.toString())?.performanceMetrics.totalPredictions || 0) + 1,
        averageLatencyMs: processingTimeMs
      });

      return response;
    } catch (error) {
      const processingTimeMs = Date.now() - startTime;

      const errorResponse: InferenceResponse = {
        id: `resp-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        requestId: request.id,
        userId: request.userId,
        modelType: request.modelType,
        modelVersion: 'unknown',
        outputData: {},
        confidence: 0,
        processingTimeMs,
        timestamp: new Date(),
        errors: [{
          code: 'INFERENCE_ERROR',
          message: (error as Error).message
        }]
      };

      this.logger.error('Inference failed', {
        requestId: request.id,
        modelType: request.modelType,
        error: (error as Error).message
      });

      return errorResponse;
    } finally {
      this.activeInferences--;
    }
  }

  /**
   * Get model registry
   */
  getModelRegistry(): ModelRegistry {
    return this.modelRegistry;
  }

  /**
   * Check cache for request
   */
  private checkCache(request: InferenceRequest): CacheEntry | null {
    const cacheKey = this.buildCacheKey(request);
    const entry = this.cache.get(cacheKey);

    if (entry && entry.expiresAt > new Date()) {
      this.logger.debug('Cache hit', { cacheKey });
      return entry;
    }

    if (entry) {
      this.cache.delete(cacheKey);
    }

    return null;
  }

  /**
   * Store result in cache
   */
  private storeCache(request: InferenceRequest, response: InferenceResponse): void {
    const cacheKey = this.buildCacheKey(request);
    this.cache.set(cacheKey, {
      result: response.outputData,
      confidence: response.confidence,
      expiresAt: new Date(Date.now() + this.config.inferenceEngine.cacheTtlSeconds * 1000)
    });
  }

  /**
   * Build cache key from request
   */
  private buildCacheKey(request: InferenceRequest): string {
    const inputHash = JSON.stringify(request.inputData);
    return `${request.modelType}:${request.userId}:${inputHash}`;
  }

  /**
   * Run function with timeout
   */
  private runWithTimeout<T>(fn: () => Promise<T>, timeoutMs: number): Promise<T> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error(`Inference timeout after ${timeoutMs}ms`));
      }, timeoutMs);

      fn()
        .then((result) => {
          clearTimeout(timeout);
          resolve(result);
        })
        .catch((error) => {
          clearTimeout(timeout);
          reject(error);
        });
    });
  }

  /**
   * Get engine statistics
   */
  getStats(): Record<string, unknown> {
    return {
      enabled: this.config.inferenceEngine.enabled,
      activeInferences: this.activeInferences,
      maxConcurrentInferences: this.config.inferenceEngine.maxConcurrentInferences,
      cacheSize: this.cache.size,
      registeredHandlers: Array.from(this.modelHandlers.keys()),
      modelRegistry: this.modelRegistry.getStats()
    };
  }
}

/**
 * Factory function to create inference engine
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns InferenceEngine instance
 */
export function createInferenceEngine(
  config?: Partial<MLPipelineConfig>,
  logger?: ServiceLogger
): InferenceEngine {
  return new InferenceEngine(config, logger);
}
