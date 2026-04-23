/**
 * Casper Event System - Event Handlers
 * 
 * Event handlers for cross-domain updates including data ingestion,
 * correlation detection, insight generation, and error handling.
 * 
 * @module @casper/events/handlers
 */

import {
  PipelineEvent,
  EventHandler,
  DataIngestionEvent,
  CorrelationDetectedEvent,
  InsightGeneratedEvent,
  PipelineLifecycleEvent,
  ErrorEvent,
  EventCategory,
  EventPriority
} from './types';

import {
  DataDomain,
  UnifiedDataPoint,
  DomainCorrelation,
  CrossDomainInsight,
  PipelineContext,
  PipelineStatus
} from '../pipeline/types';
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
 * Callback for data ingestion events
 */
export type OnDataIngested = (dataPoints: UnifiedDataPoint[], domain: DataDomain) => Promise<void>;

/**
 * Callback for correlation events
 */
export type OnCorrelationDetected = (correlation: DomainCorrelation) => Promise<void>;

/**
 * Callback for insight events
 */
export type OnInsightGenerated = (insight: CrossDomainInsight) => Promise<void>;

/**
 * Callback for pipeline lifecycle events
 */
export type OnPipelineLifecycle = (context: PipelineContext) => Promise<void>;

/**
 * Callback for error events
 */
export type OnError = (error: Error, event: PipelineEvent) => Promise<void>;

/**
 * Handler configuration
 */
export interface EventHandlersConfig {
  /** Data ingestion callback */
  onDataIngested?: OnDataIngested;
  /** Correlation detected callback */
  onCorrelationDetected?: OnCorrelationDetected;
  /** Insight generated callback */
  onInsightGenerated?: OnInsightGenerated;
  /** Pipeline lifecycle callback */
  onPipelineLifecycle?: OnPipelineLifecycle;
  /** Error callback */
  onError?: OnError;
  /** Logger */
  logger?: ServiceLogger;
}

/**
 * Data Ingestion Event Handler
 */
export class DataIngestionHandler implements EventHandler<DataIngestionEvent> {
  name = 'data-ingestion-handler';
  eventTypes = ['data:ingested', 'data:batch_ingested'];
  priority = 10;
  private readonly onDataIngested?: OnDataIngested;
  private readonly logger: ServiceLogger;

  constructor(config: EventHandlersConfig) {
    this.onDataIngested = config.onDataIngested;
    this.logger = config.logger || defaultLogger;
  }

  async handle(event: DataIngestionEvent): Promise<void> {
    this.logger.info('Processing data ingestion event', {
      eventId: event.id,
      domain: event.domain,
      recordCount: event.recordCount
    });

    if (this.onDataIngested) {
      await this.onDataIngested(event.dataPoints, event.domain);
    }
  }

  canHandle(event: PipelineEvent): boolean {
    return this.eventTypes.includes(event.type);
  }
}

/**
 * Correlation Detection Event Handler
 */
export class CorrelationDetectionHandler implements EventHandler<CorrelationDetectedEvent> {
  name = 'correlation-detection-handler';
  eventTypes = ['correlation:detected'];
  priority = 20;
  private readonly onCorrelationDetected?: OnCorrelationDetected;
  private readonly logger: ServiceLogger;

  constructor(config: EventHandlersConfig) {
    this.onCorrelationDetected = config.onCorrelationDetected;
    this.logger = config.logger || defaultLogger;
  }

  async handle(event: CorrelationDetectedEvent): Promise<void> {
    this.logger.info('Processing correlation detection event', {
      eventId: event.id,
      domainA: event.correlation.domainA,
      domainB: event.correlation.domainB,
      coefficient: event.correlation.coefficient
    });

    if (this.onCorrelationDetected) {
      await this.onCorrelationDetected(event.correlation);
    }
  }

  canHandle(event: PipelineEvent): boolean {
    return this.eventTypes.includes(event.type);
  }
}

/**
 * Insight Generation Event Handler
 */
export class InsightGenerationHandler implements EventHandler<InsightGeneratedEvent> {
  name = 'insight-generation-handler';
  eventTypes = ['insight:generated'];
  priority = 30;
  private readonly onInsightGenerated?: OnInsightGenerated;
  private readonly logger: ServiceLogger;

  constructor(config: EventHandlersConfig) {
    this.onInsightGenerated = config.onInsightGenerated;
    this.logger = config.logger || defaultLogger;
  }

  async handle(event: InsightGeneratedEvent): Promise<void> {
    this.logger.info('Processing insight generation event', {
      eventId: event.id,
      insightId: event.insight.id,
      category: event.insight.category,
      priority: event.insight.priority
    });

    if (this.onInsightGenerated) {
      await this.onInsightGenerated(event.insight);
    }
  }

  canHandle(event: PipelineEvent): boolean {
    return this.eventTypes.includes(event.type);
  }
}

/**
 * Pipeline Lifecycle Event Handler
 */
export class PipelineLifecycleHandler implements EventHandler<PipelineLifecycleEvent> {
  name = 'pipeline-lifecycle-handler';
  eventTypes = ['pipeline:started', 'pipeline:completed', 'pipeline:failed', 'pipeline:cancelled'];
  priority = 5;
  private readonly onPipelineLifecycle?: OnPipelineLifecycle;
  private readonly logger: ServiceLogger;

  constructor(config: EventHandlersConfig) {
    this.onPipelineLifecycle = config.onPipelineLifecycle;
    this.logger = config.logger || defaultLogger;
  }

  async handle(event: PipelineLifecycleEvent): Promise<void> {
    this.logger.info('Processing pipeline lifecycle event', {
      eventId: event.id,
      pipelineName: event.pipelineName,
      status: event.status
    });

    if (this.onPipelineLifecycle) {
      const context: PipelineContext = {
        executionId: event.executionId,
        pipelineName: event.pipelineName,
        status: event.status as PipelineStatus,
        startedAt: event.timestamp,
        processedCount: event.stats?.processedCount ?? 0,
        failedCount: event.stats?.failedCount ?? 0,
        errors: event.error ? [event.error] : [],
        metadata: event.metadata || {}
      };
      await this.onPipelineLifecycle(context);
    }
  }

  canHandle(event: PipelineEvent): boolean {
    return this.eventTypes.includes(event.type);
  }
}

/**
 * Error Event Handler
 */
export class ErrorHandler implements EventHandler<ErrorEvent> {
  name = 'error-handler';
  eventTypes = ['error:occurred'];
  priority = 1;
  private readonly onError?: OnError;
  private readonly logger: ServiceLogger;

  constructor(config: EventHandlersConfig) {
    this.onError = config.onError;
    this.logger = config.logger || defaultLogger;
  }

  async handle(event: ErrorEvent): Promise<void> {
    this.logger.error('Processing error event', {
      eventId: event.id,
      errorCategory: event.errorCategory,
      errorCode: event.error.code,
      errorMessage: event.error.message
    });

    if (this.onError) {
      const error = new Error(event.error.message);
      error.stack = event.error.stack;
      await this.onError(error, event);
    }
  }

  canHandle(event: PipelineEvent): boolean {
    return this.eventTypes.includes(event.type);
  }
}

/**
 * Logging Event Handler - logs all events for debugging
 */
export class LoggingHandler implements EventHandler {
  name = 'logging-handler';
  eventTypes = ['*'];
  priority = 100;
  private readonly logger: ServiceLogger;

  constructor(logger?: ServiceLogger) {
    this.logger = logger || defaultLogger;
  }

  async handle(event: PipelineEvent): Promise<void> {
    this.logger.debug('Event received', {
      eventId: event.id,
      type: event.type,
      category: event.category,
      priority: event.priority,
      timestamp: event.timestamp
    });
  }

  canHandle(event: PipelineEvent): boolean {
    return true; // Handles all events
  }
}

/**
 * Create all standard event handlers
 * 
 * @param config - Handler configuration
 * @returns Array of event handlers
 */
export function createEventHandlers(config: EventHandlersConfig): EventHandler[] {
  return [
    new DataIngestionHandler(config),
    new CorrelationDetectionHandler(config),
    new InsightGenerationHandler(config),
    new PipelineLifecycleHandler(config),
    new ErrorHandler(config)
  ];
}

/**
 * Create a logging handler for debugging
 * 
 * @param logger - Optional logger
 * @returns Logging handler
 */
export function createLoggingHandler(logger?: ServiceLogger): LoggingHandler {
  return new LoggingHandler(logger);
}

export default {
  DataIngestionHandler,
  CorrelationDetectionHandler,
  InsightGenerationHandler,
  PipelineLifecycleHandler,
  ErrorHandler,
  LoggingHandler,
  createEventHandlers,
  createLoggingHandler
};
