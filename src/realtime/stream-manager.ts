/**
 * Casper Real-Time Processing System - Stream Manager
 * 
 * Manages real-time data streams with routing, load balancing,
 * backpressure handling, and stream lifecycle management.
 * 
 * @module @casper/realtime/stream-manager
 */

import {
  StreamConfig,
  StreamState,
  StreamStatus,
  StreamRoutingStrategy,
  StreamManagerStats,
  CircuitBreakerState,
  CircuitBreakerStatus,
  RealTimeMetrics,
  DEFAULT_STREAM_RETRY_CONFIG
} from './types';
import { DataDomain, UnifiedDataPoint, EventPriority } from '../pipeline/types';
import { RealTimeEvent } from '../ml/models/real-time/types';
import { getLogger } from '../bot/utils/logger';

/**
 * Stream processing result (local type to avoid import conflict)
 */
interface StreamProcessingResult {
  id: string;
  streamId: string;
  processedCount: number;
  filteredCount: number;
  patternsDetected: number;
  alertsGenerated: number;
  processingLatencyMs: number;
  processedAt: Date;
  status: StreamStatus;
  errors: Array<{ code: string; message: string; timestamp: Date }>;
}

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
 * Circuit breaker implementation
 */
class CircuitBreaker {
  private state: CircuitBreakerState = CircuitBreakerState.CLOSED;
  private failureCount: number = 0;
  private lastFailureAt?: Date;
  private lastSuccessAt?: Date;
  private stateChangedAt: Date = new Date();
  private readonly failureThreshold: number;
  private readonly recoveryTimeoutMs: number;
  private readonly logger: ServiceLogger;

  constructor(failureThreshold: number, recoveryTimeoutMs: number, logger: ServiceLogger) {
    this.failureThreshold = failureThreshold;
    this.recoveryTimeoutMs = recoveryTimeoutMs;
    this.logger = logger;
  }

  /**
   * Check if request is allowed
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === CircuitBreakerState.OPEN) {
      if (this.shouldAttemptRecovery()) {
        this.state = CircuitBreakerState.HALF_OPEN;
        this.stateChangedAt = new Date();
        this.logger.info('Circuit breaker transitioning to HALF_OPEN');
      } else {
        throw new Error('Circuit breaker is OPEN - requests blocked');
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  /**
   * Get current status
   */
  getStatus(): CircuitBreakerStatus {
    return {
      state: this.state,
      failureCount: this.failureCount,
      lastFailureAt: this.lastFailureAt,
      lastSuccessAt: this.lastSuccessAt,
      stateChangedAt: this.stateChangedAt
    };
  }

  /**
   * Reset circuit breaker
   */
  reset(): void {
    this.state = CircuitBreakerState.CLOSED;
    this.failureCount = 0;
    this.lastFailureAt = undefined;
    this.stateChangedAt = new Date();
    this.logger.info('Circuit breaker reset to CLOSED');
  }

  private onSuccess(): void {
    this.lastSuccessAt = new Date();
    if (this.state === CircuitBreakerState.HALF_OPEN) {
      this.state = CircuitBreakerState.CLOSED;
      this.failureCount = 0;
      this.stateChangedAt = new Date();
      this.logger.info('Circuit breaker recovered - transitioning to CLOSED');
    }
  }

  private onFailure(): void {
    this.failureCount++;
    this.lastFailureAt = new Date();

    if (this.state === CircuitBreakerState.HALF_OPEN) {
      this.state = CircuitBreakerState.OPEN;
      this.stateChangedAt = new Date();
      this.logger.warn('Circuit breaker failed in HALF_OPEN - transitioning to OPEN');
    } else if (this.failureCount >= this.failureThreshold) {
      this.state = CircuitBreakerState.OPEN;
      this.stateChangedAt = new Date();
      this.logger.warn(`Circuit breaker opened after ${this.failureCount} failures`);
    }
  }

  private shouldAttemptRecovery(): boolean {
    if (!this.lastFailureAt) return true;
    const timeSinceLastFailure = Date.now() - this.lastFailureAt.getTime();
    return timeSinceLastFailure >= this.recoveryTimeoutMs;
  }
}

/**
 * Stream class representing a single data stream
 */
class Stream {
  private config: StreamConfig;
  private state: StreamState;
  private eventBuffer: RealTimeEvent[] = [];
  private circuitBreaker: CircuitBreaker;
  private isProcessing: boolean = false;
  private processingInterval: NodeJS.Timeout | null = null;
  private readonly logger: ServiceLogger;
  private readonly onEventProcessed?: (event: RealTimeEvent, result: StreamProcessingResult) => void;
  private readonly onAlert?: (alert: unknown) => void;
  private readonly onPattern?: (pattern: unknown) => void;

  constructor(
    config: StreamConfig,
    logger: ServiceLogger,
    onEventProcessed?: (event: RealTimeEvent, result: StreamProcessingResult) => void,
    onAlert?: (alert: unknown) => void,
    onPattern?: (pattern: unknown) => void
  ) {
    this.config = config;
    this.logger = logger;
    this.onEventProcessed = onEventProcessed;
    this.onAlert = onAlert;
    this.onPattern = onPattern;

    this.circuitBreaker = new CircuitBreaker(
      10, // Default failure threshold
      30000, // Default recovery timeout
      logger
    );

    this.state = {
      config: this.config,
      status: StreamStatus.INITIALIZING,
      eventsProcessed: 0,
      eventsFailed: 0,
      currentErrorRate: 0,
      currentLatencyMs: 0,
      bufferUtilization: 0
    };
  }

  /**
   * Start the stream
   */
  async start(): Promise<void> {
    if (this.state.status === StreamStatus.ACTIVE) {
      this.logger.warn(`Stream ${this.config.id} is already active`);
      return;
    }

    this.logger.info(`Starting stream ${this.config.id}`, {
      domain: this.config.domain,
      maxEventsPerSecond: this.config.maxEventsPerSecond
    });

    this.state.status = StreamStatus.ACTIVE;
    this.state.startedAt = new Date();

    // Start processing loop
    this.startProcessing();
  }

  /**
   * Stop the stream
   */
  async stop(): Promise<void> {
    this.logger.info(`Stopping stream ${this.config.id}`);
    this.state.status = StreamStatus.STOPPED;

    if (this.processingInterval) {
      clearInterval(this.processingInterval);
      this.processingInterval = null;
    }

    this.isProcessing = false;
  }

  /**
   * Pause the stream
   */
  pause(): void {
    if (this.state.status === StreamStatus.ACTIVE) {
      this.state.status = StreamStatus.PAUSED;
      this.logger.info(`Stream ${this.config.id} paused`);
    }
  }

  /**
   * Resume the stream
   */
  resume(): void {
    if (this.state.status === StreamStatus.PAUSED) {
      this.state.status = StreamStatus.ACTIVE;
      this.logger.info(`Stream ${this.config.id} resumed`);
    }
  }

  /**
   * Ingest an event into the stream
   * 
   * @param event - Event to ingest
   */
  async ingest(event: RealTimeEvent): Promise<void> {
    if (this.state.status !== StreamStatus.ACTIVE) {
      this.logger.warn(`Stream ${this.config.id} is not active, event dropped`, {
        status: this.state.status
      });
      return;
    }

    // Check backpressure
    if (this.state.bufferUtilization >= this.config.backpressureThreshold) {
      this.logger.warn(`Stream ${this.config.id} backpressure threshold reached`, {
        utilization: this.state.bufferUtilization
      });
      
      // Apply backpressure - drop low priority events
      if (event.priority === EventPriority.LOW) {
        this.logger.debug(`Dropping low priority event due to backpressure`, { eventId: event.id });
        return;
      }
    }

    // Add to buffer
    this.eventBuffer.push(event);
    this.updateBufferUtilization();
  }

  /**
   * Get stream state
   */
  getState(): StreamState {
    return { ...this.state };
  }

  /**
   * Get stream config
   */
  getConfig(): StreamConfig {
    return { ...this.config };
  }

  /**
   * Update stream config
   */
  updateConfig(config: Partial<StreamConfig>): void {
    this.config = { ...this.config, ...config };
    this.state.config = this.config;
    this.logger.info(`Stream ${this.config.id} config updated`);
  }

  /**
   * Get circuit breaker status
   */
  getCircuitBreakerStatus(): CircuitBreakerStatus {
    return this.circuitBreaker.getStatus();
  }

  /**
   * Start the processing loop
   */
  private startProcessing(): void {
    const processLoop = async () => {
      if (this.isProcessing || this.eventBuffer.length === 0) return;

      this.isProcessing = true;

      try {
        await this.circuitBreaker.execute(async () => {
          await this.processBuffer();
        });
      } catch (error) {
        this.state.eventsFailed++;
        this.state.status = StreamStatus.ERROR;
        this.state.errorMessage = (error as Error).message;
        this.logger.error(`Stream ${this.config.id} processing error`, {
          error: (error as Error).message
        });

        // Attempt recovery
        setTimeout(() => {
          if (this.state.status === StreamStatus.ERROR) {
            this.state.status = StreamStatus.ACTIVE;
            this.state.errorMessage = undefined;
            this.circuitBreaker.reset();
          }
        }, 5000);
      } finally {
        this.isProcessing = false;
      }
    };

    this.processingInterval = setInterval(processLoop, this.config.windowSlideMs);
  }

  /**
   * Process events in the buffer
   */
  private async processBuffer(): Promise<void> {
    const startTime = Date.now();
    const eventsToProcess = this.eventBuffer.splice(0, this.config.maxEventsPerSecond);
    
    if (eventsToProcess.length === 0) return;

    let processedCount = 0;
    let filteredCount = 0;
    const errors: Array<{ code: string; message: string; timestamp: Date }> = [];

    for (const event of eventsToProcess) {
      try {
        // Process event (placeholder for actual processing logic)
        const processingResult: StreamProcessingResult = {
          id: `result-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          streamId: this.config.id,
          processedCount: 1,
          filteredCount: 0,
          patternsDetected: 0,
          alertsGenerated: 0,
          processingLatencyMs: Date.now() - startTime,
          processedAt: new Date(),
          status: StreamStatus.ACTIVE,
          errors: []
        };

        processedCount++;
        this.state.lastEventAt = new Date();

        // Notify callback
        if (this.onEventProcessed) {
          this.onEventProcessed(event, processingResult);
        }
      } catch (error) {
        filteredCount++;
        errors.push({
          code: 'PROCESSING_ERROR',
          message: (error as Error).message,
          timestamp: new Date()
        });
        this.logger.error(`Event processing failed in stream ${this.config.id}`, {
          eventId: event.id,
          error: (error as Error).message
        });
      }
    }

    // Update state
    this.state.eventsProcessed += processedCount;
    this.state.eventsFailed += filteredCount;
    this.state.currentLatencyMs = Date.now() - startTime;
    this.state.currentErrorRate = this.state.eventsProcessed > 0
      ? this.state.eventsFailed / (this.state.eventsProcessed + this.state.eventsFailed)
      : 0;

    this.updateBufferUtilization();
  }

  /**
   * Update buffer utilization
   */
  private updateBufferUtilization(): void {
    this.state.bufferUtilization = this.eventBuffer.length / this.config.bufferSize;
  }
}

/**
 * Stream Manager - Manages multiple real-time data streams
 */
export class StreamManager {
  private readonly streams: Map<string, Stream> = new Map();
  private readonly logger: ServiceLogger;
  private isInitialized: boolean = false;
  private roundRobinIndex: number = 0;

  constructor(logger?: ServiceLogger) {
    this.logger = logger || defaultLogger;
  }

  /**
   * Initialize the stream manager
   * 
   * @param streamConfigs - Array of stream configurations
   */
  async initialize(streamConfigs: StreamConfig[]): Promise<void> {
    if (this.isInitialized) {
      this.logger.warn('Stream manager is already initialized');
      return;
    }

    this.logger.info('Initializing stream manager', {
      streamCount: streamConfigs.length
    });

    for (const config of streamConfigs) {
      await this.createStream(config);
    }

    this.isInitialized = true;
    this.logger.info('Stream manager initialized', {
      activeStreams: this.streams.size
    });
  }

  /**
   * Create a new stream
   * 
   * @param config - Stream configuration
   */
  async createStream(config: StreamConfig): Promise<Stream> {
    if (this.streams.has(config.id)) {
      this.logger.warn(`Stream ${config.id} already exists, updating config`);
      const existingStream = this.streams.get(config.id)!;
      existingStream.updateConfig(config);
      return existingStream;
    }

    const stream = new Stream(
      config,
      this.logger,
      (event, result) => this.onEventProcessed(event, result),
      (alert) => this.onAlertGenerated(alert),
      (pattern) => this.onPatternDetected(pattern)
    );

    this.streams.set(config.id, stream);
    await stream.start();

    this.logger.info(`Stream ${config.id} created and started`);
    return stream;
  }

  /**
   * Remove a stream
   * 
   * @param streamId - Stream ID
   */
  async removeStream(streamId: string): Promise<boolean> {
    const stream = this.streams.get(streamId);
    if (!stream) {
      this.logger.warn(`Stream ${streamId} not found`);
      return false;
    }

    await stream.stop();
    this.streams.delete(streamId);
    this.logger.info(`Stream ${streamId} removed`);
    return true;
  }

  /**
   * Get a stream by ID
   * 
   * @param streamId - Stream ID
   */
  getStream(streamId: string): Stream | undefined {
    return this.streams.get(streamId);
  }

  /**
   * Get all streams
   */
  getAllStreams(): Stream[] {
    return Array.from(this.streams.values());
  }

  /**
   * Get streams by domain
   * 
   * @param domain - Data domain
   */
  getStreamsByDomain(domain: DataDomain): Stream[] {
    return this.getAllStreams().filter(s => s.getConfig().domain === domain);
  }

  /**
   * Ingest an event into appropriate stream(s)
   * 
   * @param event - Event to ingest
   * @param routingStrategy - Routing strategy to use
   */
  async ingestEvent(event: RealTimeEvent, routingStrategy: StreamRoutingStrategy = StreamRoutingStrategy.DOMAIN_BASED): Promise<void> {
    const targetStreams = this.routeEvent(event, routingStrategy);

    for (const stream of targetStreams) {
      await stream.ingest(event);
    }
  }

  /**
   * Route event to appropriate stream(s) based on strategy
   * 
   * @param event - Event to route
   * @param strategy - Routing strategy
   */
  private routeEvent(event: RealTimeEvent, strategy: StreamRoutingStrategy): Stream[] {
    const allStreams = this.getAllStreams().filter(s => s.getState().status === StreamStatus.ACTIVE);

    switch (strategy) {
      case StreamRoutingStrategy.DOMAIN_BASED:
        return allStreams.filter(s => s.getConfig().domain === event.domain);

      case StreamRoutingStrategy.ROUND_ROBIN:
        if (allStreams.length === 0) return [];
        const stream = allStreams[this.roundRobinIndex % allStreams.length];
        this.roundRobinIndex++;
        return [stream];

      case StreamRoutingStrategy.HASH_BASED:
        if (allStreams.length === 0) return [];
        const hash = this.hashString(event.userId || event.id);
        return [allStreams[hash % allStreams.length]];

      case StreamRoutingStrategy.PRIORITY_BASED:
        return allStreams.filter(s => {
          // Route high priority events to all streams
          if (event.priority === EventPriority.CRITICAL || event.priority === EventPriority.HIGH) {
            return true;
          }
          // Route based on domain
          return s.getConfig().domain === event.domain;
        });

      case StreamRoutingStrategy.LOAD_AWARE:
        // Route to stream with lowest buffer utilization
        if (allStreams.length === 0) return [];
        const sortedStreams = [...allStreams].sort((a, b) => 
          a.getState().bufferUtilization - b.getState().bufferUtilization
        );
        return [sortedStreams[0]];

      default:
        return allStreams.filter(s => s.getConfig().domain === event.domain);
    }
  }

  /**
   * Hash a string for routing
   */
  private hashString(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash);
  }

  /**
   * Get stream manager statistics
   */
  getStats(): StreamManagerStats {
    const streams = this.getAllStreams();
    const streamStates: Record<string, StreamState> = {};
    let totalProcessed = 0;
    let totalFailed = 0;
    let totalLatency = 0;

    for (const stream of streams) {
      const state = stream.getState();
      streamStates[stream.getConfig().id] = state;
      totalProcessed += state.eventsProcessed;
      totalFailed += state.eventsFailed;
      totalLatency += state.currentLatencyMs;
    }

    return {
      activeStreams: streams.filter(s => s.getState().status === StreamStatus.ACTIVE).length,
      totalEventsProcessed: totalProcessed,
      totalEventsFailed: totalFailed,
      avgLatencyMs: streams.length > 0 ? totalLatency / streams.length : 0,
      currentThroughput: 0, // Would need time-based calculation
      streamStates
    };
  }

  /**
   * Get real-time metrics
   */
  getMetrics(): RealTimeMetrics {
    const stats = this.getStats();
    return {
      eventsPerSecond: stats.currentThroughput,
      avgProcessingLatencyMs: stats.avgLatencyMs,
      p95LatencyMs: stats.avgLatencyMs * 1.5, // Approximation
      p99LatencyMs: stats.avgLatencyMs * 2, // Approximation
      totalEventsProcessed: stats.totalEventsProcessed,
      totalEventsFailed: stats.totalEventsFailed,
      currentBufferSize: Object.values(stats.streamStates).reduce((sum, s) => sum + s.bufferUtilization, 0),
      activeStreamCount: stats.activeStreams,
      errorRate: stats.totalEventsProcessed + stats.totalEventsFailed > 0
        ? stats.totalEventsFailed / (stats.totalEventsProcessed + stats.totalEventsFailed)
        : 0,
      throughputBps: 0,
      lastUpdated: new Date()
    };
  }

  /**
   * Shutdown all streams
   */
  async shutdown(): Promise<void> {
    this.logger.info('Shutting down stream manager');

    for (const stream of this.streams.values()) {
      await stream.stop();
    }

    this.streams.clear();
    this.isInitialized = false;
    this.logger.info('Stream manager shut down');
  }

  /**
   * Event processed callback (to be overridden or connected to event bus)
   */
  private onEventProcessed(event: RealTimeEvent, result: StreamProcessingResult): void {
    // This would typically publish to the event bus
    this.logger.debug('Event processed', {
      eventId: event.id,
      streamId: result.streamId,
      latency: result.processingLatencyMs
    });
  }

  /**
   * Alert generated callback
   */
  private onAlertGenerated(alert: unknown): void {
    // This would typically publish to the event bus
    this.logger.debug('Alert generated', { alert });
  }

  /**
   * Pattern detected callback
   */
  private onPatternDetected(pattern: unknown): void {
    // This would typically publish to the event bus
    this.logger.debug('Pattern detected', { pattern });
  }
}

/**
 * Factory function to create a stream manager
 * 
 * @param logger - Optional logger
 * @returns Stream manager instance
 */
export function createStreamManager(logger?: ServiceLogger): StreamManager {
  return new StreamManager(logger);
}

export default StreamManager;
