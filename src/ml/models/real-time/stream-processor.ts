/**
 * Casper Real-Time Intelligence System - Stream Processor
 * 
 * Processes real-time data streams for proactive insights,
 * pattern detection, and alert generation.
 * 
 * @module @casper/ml/models/real-time/stream-processor
 */

import {
  RealTimeEvent,
  StreamProcessingResult,
  StreamStatus,
  StreamError,
  DetectedPattern,
  ProactiveAlert,
  RealTimeModelConfig,
  DEFAULT_REAL_TIME_CONFIG
} from './types';

import { DataDomain } from '../../../pipeline/types';
import { getLogger } from '../../../bot/utils/logger';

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
 * Event handler callback
 */
type EventHandler = (event: RealTimeEvent) => Promise<void>;

/**
 * Stream Processor
 * 
 * Processes real-time event streams with windowing, filtering,
 * and event distribution to pattern detectors and alert generators.
 */
export class StreamProcessor {
  private readonly config: RealTimeModelConfig;
  private readonly logger: ServiceLogger;
  private readonly eventBuffer: RealTimeEvent[] = [];
  private readonly eventHandlers: Map<string, EventHandler> = new Map();
  private status: StreamStatus = StreamStatus.STOPPED;
  private processingInterval: NodeJS.Timeout | null = null;
  private processedCount = 0;
  private errorCount = 0;

  /**
   * Create a new stream processor
   * 
   * @param config - Model configuration
   * @param logger - Optional logger
   */
  constructor(
    config?: Partial<RealTimeModelConfig>,
    logger?: ServiceLogger
  ) {
    this.config = { ...DEFAULT_REAL_TIME_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Start the stream processor
   */
  async start(): Promise<void> {
    if (this.status === StreamStatus.ACTIVE) {
      this.logger.warn('Stream processor is already active');
      return;
    }

    if (!this.config.streamProcessor.enabled) {
      this.logger.info('Stream processing is disabled');
      return;
    }

    this.status = StreamStatus.ACTIVE;
    this.processedCount = 0;
    this.errorCount = 0;

    // Start processing interval
    this.processingInterval = setInterval(
      () => this.processWindow(),
      this.config.streamProcessor.windowSlideMs
    );

    this.logger.info('Stream processor started', {
      windowSizeMs: this.config.streamProcessor.windowSizeMs,
      windowSlideMs: this.config.streamProcessor.windowSlideMs
    });
  }

  /**
   * Stop the stream processor
   */
  async stop(): Promise<void> {
    this.status = StreamStatus.STOPPED;

    if (this.processingInterval) {
      clearInterval(this.processingInterval);
      this.processingInterval = null;
    }

    this.logger.info('Stream processor stopped');
  }

  /**
   * Ingest an event into the stream
   * 
   * @param event - Event to ingest
   */
  async ingestEvent(event: RealTimeEvent): Promise<void> {
    if (this.status !== StreamStatus.ACTIVE) {
      this.logger.warn('Stream processor is not active, event dropped', { eventId: event.id });
      return;
    }

    // Check buffer size
    if (this.eventBuffer.length >= this.config.streamProcessor.bufferSize) {
      this.logger.warn('Event buffer full, oldest event dropped', {
        bufferSize: this.eventBuffer.length
      });
      this.eventBuffer.shift();
    }

    this.eventBuffer.push(event);
  }

  /**
   * Register an event handler
   * 
   * @param handlerId - Handler identifier
   * @param handler - Event handler callback
   */
  registerHandler(handlerId: string, handler: EventHandler): void {
    this.eventHandlers.set(handlerId, handler);
    this.logger.debug('Event handler registered', { handlerId });
  }

  /**
   * Unregister an event handler
   * 
   * @param handlerId - Handler identifier
   */
  unregisterHandler(handlerId: string): void {
    this.eventHandlers.delete(handlerId);
    this.logger.debug('Event handler unregistered', { handlerId });
  }

  /**
   * Get processor status
   */
  getStatus(): {
    status: StreamStatus;
    bufferSize: number;
    processedCount: number;
    errorCount: number;
  } {
    return {
      status: this.status,
      bufferSize: this.eventBuffer.length,
      processedCount: this.processedCount,
      errorCount: this.errorCount
    };
  }

  /**
   * Process a window of events
   */
  private async processWindow(): Promise<void> {
    if (this.eventBuffer.length === 0) return;

    const startTime = Date.now();
    const windowEvents = this.eventBuffer.splice(0, this.config.streamProcessor.maxEventsPerSecond);
    let processedCount = 0;
    let errorCount = 0;
    const errors: StreamError[] = [];

    for (const event of windowEvents) {
      try {
        // Distribute to handlers
        for (const [handlerId, handler] of this.eventHandlers) {
          await handler(event);
        }
        processedCount++;
      } catch (error) {
        errorCount++;
        errors.push({
          code: 'PROCESSING_ERROR',
          message: (error as Error).message,
          timestamp: new Date(),
          eventId: event.id
        });
      }
    }

    this.processedCount += processedCount;
    this.errorCount += errorCount;

    const latency = Date.now() - startTime;
    this.logger.debug('Window processed', {
      processedCount,
      errorCount,
      latencyMs: latency
    });
  }
}

/**
 * Factory function to create stream processor
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns StreamProcessor instance
 */
export function createStreamProcessor(
  config?: Partial<RealTimeModelConfig>,
  logger?: ServiceLogger
): StreamProcessor {
  return new StreamProcessor(config, logger);
}
