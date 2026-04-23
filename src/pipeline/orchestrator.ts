/**
 * Casper Unified Data Pipeline - Orchestrator
 * 
 * Main data orchestration engine that manages the unified data pipeline,
 * coordinates domain sources, processes data, and manages lifecycle.
 * 
 * @module @casper/pipeline/orchestrator
 */

import {
  PipelineConfig,
  PipelineContext,
  PipelineStatus,
  PipelineError,
  PipelineHooks,
  DataDomain,
  UnifiedDataPoint,
  DataProcessor,
  DataTransformer,
  ProcessingResult,
  PipelineSourceConfig
} from './types';

import {
  DomainCorrelation,
  CrossDomainInsight
} from './types';

import { buildPipelineConfig, getEnabledSources, getConfigSummary } from './config';
import { getLogger } from '../bot/utils/logger';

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
 * Generate unique execution ID
 */
function generateExecutionId(): string {
  return `exec-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Pipeline Orchestrator - Main data orchestration engine
 * 
 * Manages the unified data pipeline lifecycle including:
 * - Source coordination and data ingestion
 * - Data transformation and processing
 * - Pipeline lifecycle management
 * - Error handling and recovery
 */
export class PipelineOrchestrator {
  private readonly config: PipelineConfig;
  private readonly logger: ServiceLogger;
  private readonly transformers: Map<DataDomain, DataTransformer> = new Map();
  private readonly processors: Map<string, DataProcessor> = new Map();
  private hooks: PipelineHooks = {};
  private isRunning: boolean = false;
  private currentContext: PipelineContext | null = null;
  private pollingIntervals: Map<DataDomain, NodeJS.Timeout> = new Map();

  /**
   * Create a new pipeline orchestrator
   * 
   * @param config - Pipeline configuration (or partial for auto-build)
   * @param logger - Optional logger
   */
  constructor(config?: Partial<PipelineConfig>, logger?: ServiceLogger) {
    this.config = config ? buildPipelineConfig(config) : buildPipelineConfig();
    this.logger = logger || defaultLogger;
  }

  /**
   * Initialize the orchestrator
   */
  async initialize(): Promise<void> {
    this.logger.info('Initializing pipeline orchestrator', getConfigSummary(this.config));

    // Initialize all processors
    for (const processor of this.processors.values()) {
      try {
        await processor.initialize();
        this.logger.debug(`Processor initialized: ${processor.getName()}`);
      } catch (error) {
        this.logger.error(`Failed to initialize processor: ${processor.getName()}`, {
          error: (error as Error).message
        });
      }
    }

    this.logger.info('Pipeline orchestrator initialized');
  }

  /**
   * Register a data transformer for a domain
   * 
   * @param transformer - Data transformer instance
   */
  registerTransformer(transformer: DataTransformer): void {
    const domain = transformer.getSupportedDomain();
    this.transformers.set(domain, transformer);
    this.logger.debug(`Transformer registered for domain: ${domain}`);
  }

  /**
   * Register a data processor
   * 
   * @param processor - Data processor instance
   */
  registerProcessor(processor: DataProcessor): void {
    this.processors.set(processor.getName(), processor);
    this.logger.debug(`Processor registered: ${processor.getName()}`);
  }

  /**
   * Set pipeline lifecycle hooks
   * 
   * @param hooks - Pipeline hooks
   */
  setHooks(hooks: PipelineHooks): void {
    this.hooks = { ...this.hooks, ...hooks };
  }

  /**
   * Start the pipeline
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      this.logger.warn('Pipeline is already running');
      return;
    }

    if (!this.config.enabled) {
      this.logger.info('Pipeline is disabled, not starting');
      return;
    }

    this.isRunning = true;
    const executionId = generateExecutionId();

    this.currentContext = {
      executionId,
      pipelineName: this.config.name,
      status: PipelineStatus.RUNNING,
      startedAt: new Date(),
      processedCount: 0,
      failedCount: 0,
      errors: [],
      metadata: {}
    };

    this.logger.info('Starting pipeline', {
      executionId,
      pipelineName: this.config.name
    });

    // Call before start hook
    if (this.hooks.onBeforeStart) {
      await this.hooks.onBeforeStart(this.currentContext);
    }

    // Start polling for enabled sources
    const enabledSources = getEnabledSources(this.config);
    for (const source of enabledSources) {
      this.startSourcePolling(source);
    }

    this.logger.info('Pipeline started', {
      enabledSourceCount: enabledSources.length
    });
  }

  /**
   * Start polling for a data source
   */
  private startSourcePolling(sourceConfig: PipelineSourceConfig): void {
    const interval = setInterval(async () => {
      if (!this.isRunning) return;

      try {
        await this.pollSource(sourceConfig);
      } catch (error) {
        this.logger.error(`Error polling source: ${sourceConfig.domain}`, {
          error: (error as Error).message
        });

        if (this.currentContext) {
          this.currentContext.failedCount++;
          this.currentContext.errors.push({
            code: 'POLL_ERROR',
            message: (error as Error).message,
            severity: 'error',
            domain: sourceConfig.domain,
            timestamp: new Date()
          });
        }
      }
    }, sourceConfig.pollingIntervalMs);

    this.pollingIntervals.set(sourceConfig.domain, interval);
    this.logger.debug(`Started polling for source: ${sourceConfig.domain}`, {
      intervalMs: sourceConfig.pollingIntervalMs
    });
  }

  /**
   * Poll a data source for new data
   */
  private async pollSource(sourceConfig: PipelineSourceConfig): Promise<void> {
    // This would typically call the integration layer to fetch data
    // For now, this is a placeholder for the integration point
    this.logger.debug(`Polling source: ${sourceConfig.domain}`);
  }

  /**
   * Ingest data into the pipeline
   * 
   * @param data - Raw data to ingest
   * @param domain - Data domain
   * @param userId - User ID
   * @returns Processed unified data points
   */
  async ingestData(data: unknown, domain: DataDomain, userId: string): Promise<UnifiedDataPoint[]> {
    if (!this.isRunning) {
      this.logger.warn('Pipeline is not running, cannot ingest data');
      return [];
    }

    const transformer = this.transformers.get(domain);
    if (!transformer) {
      this.logger.error(`No transformer registered for domain: ${domain}`);
      return [];
    }

    try {
      // Transform data to unified format
      const unifiedDataPoints = await transformer.transform(data, domain);

      if (this.currentContext) {
        this.currentContext.processedCount += unifiedDataPoints.length;
      }

      // Call data ingested hook
      if (this.hooks.onDataIngested) {
        await this.hooks.onDataIngested(unifiedDataPoints);
      }

      // Process the data
      await this.processData(unifiedDataPoints);

      return unifiedDataPoints;
    } catch (error) {
      this.logger.error(`Error ingesting data for domain: ${domain}`, {
        error: (error as Error).message
      });

      if (this.currentContext) {
        this.currentContext.failedCount++;
        this.currentContext.errors.push({
          code: 'INGEST_ERROR',
          message: (error as Error).message,
          severity: 'error',
          domain,
          timestamp: new Date()
        });
      }

      return [];
    }
  }

  /**
   * Process unified data points
   */
  private async processData(dataPoints: UnifiedDataPoint[]): Promise<void> {
    if (dataPoints.length === 0) return;

    const startTime = Date.now();

    for (const processor of this.processors.values()) {
      if (!processor.isReady()) {
        this.logger.warn(`Processor not ready: ${processor.getName()}`);
        continue;
      }

      try {
        const result = await processor.process(dataPoints);

        if (this.currentContext) {
          this.currentContext.processedCount += result.successCount;
          this.currentContext.failedCount += result.failureCount;
          this.currentContext.errors.push(...result.errors);
        }
      } catch (error) {
        this.logger.error(`Processor error: ${processor.getName()}`, {
          error: (error as Error).message
        });
      }
    }
  }

  /**
   * Stop the pipeline
   */
  async stop(): Promise<void> {
    if (!this.isRunning) return;

    this.logger.info('Stopping pipeline');
    this.isRunning = false;

    // Clear all polling intervals
    for (const [domain, interval] of this.pollingIntervals) {
      clearInterval(interval);
      this.logger.debug(`Stopped polling for source: ${domain}`);
    }
    this.pollingIntervals.clear();

    // Shutdown all processors
    for (const processor of this.processors.values()) {
      try {
        await processor.shutdown();
      } catch (error) {
        this.logger.error(`Error shutting down processor: ${processor.getName()}`, {
          error: (error as Error).message
        });
      }
    }

    // Update context
    if (this.currentContext) {
      this.currentContext.status = PipelineStatus.COMPLETED;
      this.currentContext.completedAt = new Date();

      // Call after complete hook
      if (this.hooks.onAfterComplete) {
        await this.hooks.onAfterComplete(this.currentContext);
      }
    }

    this.logger.info('Pipeline stopped');
  }

  /**
   * Get current pipeline context
   */
  getContext(): PipelineContext | null {
    return this.currentContext;
  }

  /**
   * Check if pipeline is running
   */
  getIsRunning(): boolean {
    return this.isRunning;
  }

  /**
   * Get pipeline configuration
   */
  getConfig(): PipelineConfig {
    return { ...this.config };
  }

  /**
   * Get pipeline statistics
   */
  getStats(): Record<string, unknown> {
    return {
      isRunning: this.isRunning,
      pipelineName: this.config.name,
      enabledSources: getEnabledSources(this.config).map(s => s.domain),
      transformerCount: this.transformers.size,
      processorCount: this.processors.size,
      context: this.currentContext ? {
        executionId: this.currentContext.executionId,
        status: this.currentContext.status,
        processedCount: this.currentContext.processedCount,
        failedCount: this.currentContext.failedCount,
        errorCount: this.currentContext.errors.length,
        startedAt: this.currentContext.startedAt,
        completedAt: this.currentContext.completedAt
      } : null
    };
  }

  /**
   * Shutdown the orchestrator
   */
  async shutdown(): Promise<void> {
    await this.stop();
    this.logger.info('Pipeline orchestrator shut down');
  }
}

/**
 * Factory function to create a pipeline orchestrator
 * 
 * @param config - Pipeline configuration
 * @param logger - Optional logger
 * @returns Pipeline orchestrator instance
 */
export function createPipelineOrchestrator(
  config?: Partial<PipelineConfig>,
  logger?: ServiceLogger
): PipelineOrchestrator {
  return new PipelineOrchestrator(config, logger);
}

export default PipelineOrchestrator;
