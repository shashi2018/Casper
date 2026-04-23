/**
 * Casper Real-Time Processing System - Main Processor
 * 
 * Main real-time data processor that orchestrates stream management,
 * WebSocket server, and event dispatching for real-time data processing.
 * 
 * @module @casper/realtime/processor
 */

import { StreamManager, createStreamManager } from './stream-manager';
import { WebSocketServer, createWebSocketServer } from './websocket-server';
import { EventDispatcher, createEventDispatcher } from './event-dispatcher';
import {
  RealTimeProcessorConfig,
  RealTimeMetrics,
  StreamManagerStats,
  WebSocketMessage,
  WebSocketMessageType,
  DEFAULT_REALTIME_PROCESSOR_CONFIG
} from './types';
import { RealTimeEvent } from '../ml/models/real-time/types';
import { DataDomain } from '../pipeline/types';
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
 * Real-Time Processor - Main orchestrator for real-time data processing
 */
export class RealTimeProcessor {
  private readonly config: RealTimeProcessorConfig;
  private readonly logger: ServiceLogger;
  private readonly streamManager: StreamManager;
  private readonly webSocketServer: WebSocketServer;
  private readonly eventDispatcher: EventDispatcher;
  private isRunning: boolean = false;
  private metricsInterval: NodeJS.Timeout | null = null;
  private startTime: Date | null = null;

  /**
   * Callbacks for external integration
   */
  private metricsUpdateCallback?: (metrics: RealTimeMetrics) => void;
  private alertCallback?: (alert: unknown) => void;
  private patternCallback?: (pattern: unknown) => void;

  constructor(config?: Partial<RealTimeProcessorConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_REALTIME_PROCESSOR_CONFIG, ...config };
    this.logger = logger || defaultLogger;

    // Initialize sub-systems
    this.streamManager = createStreamManager(this.logger);
    this.webSocketServer = createWebSocketServer(undefined, this.logger);
    this.eventDispatcher = createEventDispatcher(
      undefined,
      this.logger,
      (message, channel) => this.webSocketServer.broadcast(message, channel)
    );
  }

  /**
   * Initialize the real-time processor
   */
  async initialize(): Promise<void> {
    if (this.isRunning) {
      this.logger.warn('Real-time processor is already running');
      return;
    }

    this.logger.info('Initializing real-time processor', {
      streamCount: this.config.streamConfigs.length,
      dispatchRuleCount: this.config.dispatchRules.length
    });

    // Initialize stream manager
    await this.streamManager.initialize(this.config.streamConfigs);

    // Initialize event dispatcher
    await this.eventDispatcher.initialize(this.config.dispatchRules);

    this.logger.info('Real-time processor initialized');
  }

  /**
   * Start the real-time processor
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      this.logger.warn('Real-time processor is already running');
      return;
    }

    this.logger.info('Starting real-time processor');

    // Start WebSocket server
    await this.webSocketServer.start();

    // Start metrics collection
    if (this.config.enableMetrics) {
      this.startMetricsCollection();
    }

    this.isRunning = true;
    this.startTime = new Date();

    this.logger.info('Real-time processor started');
  }

  /**
   * Stop the real-time processor
   */
  async stop(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    this.logger.info('Stopping real-time processor');

    // Stop metrics collection
    if (this.metricsInterval) {
      clearInterval(this.metricsInterval);
      this.metricsInterval = null;
    }

    // Stop event dispatcher
    await this.eventDispatcher.shutdown();

    // Stop stream manager
    await this.streamManager.shutdown();

    // Stop WebSocket server
    await this.webSocketServer.stop();

    this.isRunning = false;
    this.startTime = null;

    this.logger.info('Real-time processor stopped');
  }

  /**
   * Ingest a real-time event
   * 
   * @param event - Event to ingest
   */
  async ingestEvent(event: RealTimeEvent): Promise<void> {
    if (!this.isRunning) {
      this.logger.warn('Processor is not running, event rejected', { eventId: event.id });
      return;
    }

    try {
      // Ingest into stream manager
      await this.streamManager.ingestEvent(event);

      // Dispatch to WebSocket clients
      await this.eventDispatcher.dispatch(event);
    } catch (error) {
      this.logger.error('Event ingestion failed', {
        eventId: event.id,
        error: (error as Error).message
      });
    }
  }

  /**
   * Ingest multiple events in batch
   * 
   * @param events - Events to ingest
   */
  async ingestEvents(events: RealTimeEvent[]): Promise<void> {
    for (const event of events) {
      await this.ingestEvent(event);
    }
  }

  /**
   * Subscribe a client to a channel
   * 
   * @param clientId - Client ID
   * @param channel - Channel name
   */
  subscribeToChannel(clientId: string, channel: string): boolean {
    return this.webSocketServer.subscribeToChannel(clientId, channel);
  }

  /**
   * Unsubscribe a client from a channel
   * 
   * @param clientId - Client ID
   * @param channel - Channel name
   */
  unsubscribeFromChannel(clientId: string, channel: string): boolean {
    return this.webSocketServer.unsubscribeFromChannel(clientId, channel);
  }

  /**
   * Send a real-time update to a specific user
   * 
   * @param userId - User ID
   * @param type - Message type
   * @param payload - Message payload
   */
  async sendToUser(userId: string, type: WebSocketMessageType, payload: Record<string, unknown>): Promise<number> {
    return this.webSocketServer.sendToUser(userId, {
      type,
      payload,
      timestamp: new Date(),
      id: `msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    });
  }

  /**
   * Broadcast a message to all clients in a channel
   * 
   * @param channel - Channel name
   * @param type - Message type
   * @param payload - Message payload
   */
  async broadcastToChannel(channel: string, type: WebSocketMessageType, payload: Record<string, unknown>): Promise<number> {
    return this.webSocketServer.broadcast({
      type,
      payload,
      timestamp: new Date(),
      id: `msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    }, channel);
  }

  /**
   * Get real-time metrics
   */
  getMetrics(): RealTimeMetrics {
    const streamMetrics = this.streamManager.getMetrics();
    const dispatcherStats = this.eventDispatcher.getStats();

    return {
      ...streamMetrics,
      eventsPerSecond: streamMetrics.eventsPerSecond,
      activeStreamCount: dispatcherStats.activeRules,
      lastUpdated: new Date()
    };
  }

  /**
   * Get stream manager stats
   */
  getStreamStats(): StreamManagerStats {
    return this.streamManager.getStats();
  }

  /**
   * Get WebSocket server stats
   */
  getWebSocketStats(): {
    connectedClients: number;
    activeChannels: number;
    uptime: string;
  } {
    return this.webSocketServer.getStats();
  }

  /**
   * Get event dispatcher stats
   */
  getDispatcherStats(): {
    totalDispatched: number;
    totalFailed: number;
    activeRules: number;
    queueSize: number;
    isRunning: boolean;
  } {
    return this.eventDispatcher.getStats();
  }

  /**
   * Get processor uptime
   */
  getUptime(): number {
    if (!this.startTime) return 0;
    return Date.now() - this.startTime.getTime();
  }

  /**
   * Check if processor is running
   */
  isProcessorRunning(): boolean {
    return this.isRunning;
  }

  /**
   * Set metrics update callback
   *
   * @param callback - Callback function
   */
  setMetricsCallback(callback: (metrics: RealTimeMetrics) => void): void {
    this.metricsUpdateCallback = callback;
  }

  /**
   * Set alert callback
   *
   * @param callback - Callback function
   */
  setAlertCallback(callback: (alert: unknown) => void): void {
    this.alertCallback = callback;
  }

  /**
   * Set pattern callback
   *
   * @param callback - Callback function
   */
  setPatternCallback(callback: (pattern: unknown) => void): void {
    this.patternCallback = callback;
  }

  /**
   * Start metrics collection
   */
  private startMetricsCollection(): void {
    this.metricsInterval = setInterval(() => {
      const metrics = this.getMetrics();
      
      if (this.metricsUpdateCallback) {
        this.metricsUpdateCallback(metrics);
      }

      this.logger.debug('Metrics update', {
        eventsPerSecond: metrics.eventsPerSecond,
        avgLatency: metrics.avgProcessingLatencyMs,
        errorRate: metrics.errorRate
      });
    }, this.config.metricsIntervalMs);
  }
}

/**
 * Factory function to create a real-time processor
 * 
 * @param config - Processor configuration
 * @param logger - Optional logger
 * @returns Real-time processor instance
 */
export function createRealTimeProcessor(config?: Partial<RealTimeProcessorConfig>, logger?: ServiceLogger): RealTimeProcessor {
  return new RealTimeProcessor(config, logger);
}

export default RealTimeProcessor;
