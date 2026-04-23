/**
 * Casper Event System - Event Bus
 * 
 * In-memory event bus implementation with support for subscriptions,
 * middleware, dead letter queue, and event tracing.
 * 
 * @module @casper/events/bus
 */

import {
  PipelineEvent,
  EventHandler,
  EventMiddleware,
  EventSubscription,
  EventBusConfig,
  EventBusStats,
  EventProcessingStatus,
  EventPriority,
  DeadLetterEntry,
  EventTraceContext
} from './types';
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
 * Default event bus configuration
 */
const DEFAULT_EVENT_BUS_CONFIG: EventBusConfig = {
  maxQueueSize: 10000,
  maxConcurrentHandlers: 10,
  defaultEventTtlMs: 30000,
  defaultMaxRetries: 3,
  retryDelayBaseMs: 1000,
  deadLetterQueueEnabled: true,
  deadLetterQueueMaxSize: 1000,
  persistEvents: false,
  persistenceBatchSize: 100,
  tracingEnabled: true
};

/**
 * Event Bus - Manages event publishing and subscription
 */
export class EventBus {
  private readonly config: EventBusConfig;
  private readonly logger: ServiceLogger;
  private readonly subscriptions: Map<string, EventSubscription> = new Map();
  private readonly handlers: Map<string, EventHandler> = new Map();
  private readonly middleware: EventMiddleware[] = [];
  private readonly eventQueue: PipelineEvent[] = [];
  private readonly deadLetterQueue: DeadLetterEntry[] = [];
  private readonly traceContexts: Map<string, EventTraceContext> = new Map();
  private isProcessing: boolean = false;
  private isShuttingDown: boolean = false;
  private stats: EventBusStats = {
    totalPublished: 0,
    totalProcessed: 0,
    totalFailed: 0,
    totalDeadLettered: 0,
    currentQueueSize: 0,
    avgProcessingTimeMs: 0,
    activeHandlersCount: 0,
    activeSubscriptionsCount: 0,
    eventsPerSecond: 0
  };
  private processingTimes: number[] = [];
  private processingInterval: NodeJS.Timeout | null = null;
  private eventsPublishedWindow: number = 0;
  private lastWindowReset: Date = new Date();

  /**
   * Create a new event bus
   * 
   * @param config - Event bus configuration (optional)
   * @param logger - Optional logger
   */
  constructor(config?: Partial<EventBusConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_EVENT_BUS_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Initialize the event bus
   */
  async initialize(): Promise<void> {
    this.logger.info('Initializing event bus', {
      maxQueueSize: this.config.maxQueueSize,
      maxConcurrentHandlers: this.config.maxConcurrentHandlers
    });

    // Start processing loop
    this.startProcessing();

    // Start stats collection
    this.startStatsCollection();

    this.logger.info('Event bus initialized');
  }

  /**
   * Start the event processing loop
   */
  private startProcessing(): void {
    const processLoop = async () => {
      while (!this.isShuttingDown) {
        if (this.eventQueue.length > 0 && !this.isProcessing) {
          await this.processNextEvent();
        } else {
          await new Promise(resolve => setTimeout(resolve, 10));
        }
      }
    };

    processLoop().catch(error => {
      this.logger.error('Event processing loop error', {
        error: (error as Error).message
      });
    });
  }

  /**
   * Start statistics collection
   */
  private startStatsCollection(): void {
    this.processingInterval = setInterval(() => {
      // Reset events per second window
      const now = new Date();
      const windowMs = now.getTime() - this.lastWindowReset.getTime();
      if (windowMs >= 1000) {
        this.stats.eventsPerSecond = this.eventsPublishedWindow / (windowMs / 1000);
        this.eventsPublishedWindow = 0;
        this.lastWindowReset = now;
      }

      this.stats.currentQueueSize = this.eventQueue.length;
      this.stats.activeSubscriptionsCount = Array.from(this.subscriptions.values()).filter(s => s.active).length;
      this.stats.activeHandlersCount = this.handlers.size;
      this.stats.avgProcessingTimeMs = this.processingTimes.length > 0
        ? this.processingTimes.reduce((a, b) => a + b, 0) / this.processingTimes.length
        : 0;
    }, 1000);
  }

  /**
   * Process the next event in the queue
   */
  private async processNextEvent(): Promise<void> {
    if (this.eventQueue.length === 0) return;

    this.isProcessing = true;
    const event = this.eventQueue.shift()!;

    try {
      // Check event TTL
      if (event.expiresAt && new Date() > event.expiresAt) {
        this.logger.debug('Event expired, skipping', { eventId: event.id });
        this.stats.totalFailed++;
        return;
      }

      // Check max retries
      if (event.retryCount >= event.maxRetries) {
        await this.deadLetterEvent(event, new Error('Max retries exceeded'));
        return;
      }

      // Run middleware before
      for (const mw of this.middleware) {
        if (mw.before) {
          await mw.before(event);
        }
      }

      // Find matching handlers
      const matchingHandlers = this.findMatchingHandlers(event);

      if (matchingHandlers.length === 0) {
        this.logger.debug('No handlers for event', { eventType: event.type });
        return;
      }

      // Process event with handlers
      const startTime = Date.now();
      const handlerPromises = matchingHandlers.map(async (handler) => {
        try {
          await handler.handle(event);

          // Run middleware after
          for (const mw of this.middleware) {
            if (mw.after) {
              await mw.after(event);
            }
          }
        } catch (error) {
          // Run middleware on error
          for (const mw of this.middleware) {
            if (mw.onError) {
              await mw.onError(event, error as Error);
            }
          }
          throw error;
        }
      });

      await Promise.all(handlerPromises);

      const durationMs = Date.now() - startTime;
      this.processingTimes.push(durationMs);
      if (this.processingTimes.length > 100) this.processingTimes.shift();

      this.stats.totalProcessed++;

      // Update trace context
      if (this.config.tracingEnabled && event.correlationId) {
        this.updateTraceContext(event, EventProcessingStatus.COMPLETED, durationMs);
      }
    } catch (error) {
      this.stats.totalFailed++;
      this.logger.error('Event processing failed', {
        eventId: event.id,
        eventType: event.type,
        error: (error as Error).message
      });

      // Retry with exponential backoff
      event.retryCount++;
      const delay = this.config.retryDelayBaseMs * Math.pow(2, event.retryCount - 1);
      
      setTimeout(() => {
        this.eventQueue.push(event);
      }, delay);

      if (this.config.tracingEnabled && event.correlationId) {
        this.updateTraceContext(event, EventProcessingStatus.FAILED, 0, error as Error);
      }
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Find handlers that match the event
   */
  private findMatchingHandlers(event: PipelineEvent): EventHandler[] {
    const matchingHandlers: EventHandler[] = [];

    for (const subscription of this.subscriptions.values()) {
      if (!subscription.active) continue;
      if (subscription.eventTypes.includes(event.type)) {
        if (subscription.filter && !subscription.filter(event)) continue;
        matchingHandlers.push(subscription.handler);
      }
    }

    // Sort by priority
    matchingHandlers.sort((a, b) => a.priority - b.priority);

    return matchingHandlers;
  }

  /**
   * Dead letter an event
   */
  private async deadLetterEvent(event: PipelineEvent, error: Error): Promise<void> {
    if (!this.config.deadLetterQueueEnabled) return;

    if (this.deadLetterQueue.length >= this.config.deadLetterQueueMaxSize) {
      this.deadLetterQueue.shift(); // Remove oldest
    }

    const entry: DeadLetterEntry = {
      id: `dlq-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      event,
      error,
      retryAttempts: event.retryCount,
      deadLetteredAt: new Date(),
      canReprocess: true
    };

    this.deadLetterQueue.push(entry);
    this.stats.totalDeadLettered++;

    this.logger.warn('Event dead lettered', {
      eventId: event.id,
      deadLetterId: entry.id,
      error: error.message
    });
  }

  /**
   * Update trace context
   */
  private updateTraceContext(
    event: PipelineEvent,
    status: EventProcessingStatus,
    durationMs?: number,
    error?: Error
  ): void {
    if (!event.correlationId) return;

    const context = this.traceContexts.get(event.correlationId) || {
      traceId: event.correlationId,
      spanId: event.id,
      eventId: event.id,
      handlerName: 'event-bus',
      startTime: event.timestamp,
      status: EventProcessingStatus.PENDING
    };

    context.status = status;
    context.endTime = new Date();
    context.durationMs = durationMs;
    context.error = error;

    this.traceContexts.set(event.correlationId, context);
  }

  /**
   * Publish an event
   * 
   * @param event - Event to publish
   */
  async publish(event: PipelineEvent): Promise<void> {
    if (this.isShuttingDown) {
      this.logger.warn('Event bus is shutting down, event not published', {
        eventId: event.id
      });
      return;
    }

    if (this.eventQueue.length >= this.config.maxQueueSize) {
      this.logger.error('Event queue is full', {
        queueSize: this.eventQueue.length
      });
      throw new Error('Event queue is full');
    }

    // Set defaults
    if (!event.maxRetries) event.maxRetries = this.config.defaultMaxRetries;
    if (!event.retryCount) event.retryCount = 0;
    if (!event.timestamp) event.timestamp = new Date();
    if (!event.expiresAt) {
      event.expiresAt = new Date(Date.now() + this.config.defaultEventTtlMs);
    }

    this.eventQueue.push(event);
    this.stats.totalPublished++;
    this.eventsPublishedWindow++;

    this.logger.debug('Event published', {
      eventId: event.id,
      eventType: event.type,
      queueSize: this.eventQueue.length
    });
  }

  /**
   * Publish multiple events
   * 
   * @param events - Events to publish
   */
  async publishBatch(events: PipelineEvent[]): Promise<void> {
    for (const event of events) {
      await this.publish(event);
    }
  }

  /**
   * Subscribe to event types
   * 
   * @param eventTypes - Event types to subscribe to
   * @param handler - Event handler
   * @param filter - Optional filter function
   * @returns Subscription
   */
  subscribe(
    eventTypes: string[],
    handler: EventHandler,
    filter?: (event: PipelineEvent) => boolean
  ): EventSubscription {
    const id = `sub-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    const subscription: EventSubscription = {
      id,
      eventTypes,
      handler,
      filter,
      active: true,
      createdAt: new Date()
    };

    this.subscriptions.set(id, subscription);

    // Register handler
    this.handlers.set(handler.name, handler);

    this.logger.info('Subscription created', {
      subscriptionId: id,
      eventTypes,
      handlerName: handler.name
    });

    return subscription;
  }

  /**
   * Unsubscribe from events
   * 
   * @param subscriptionId - Subscription ID
   */
  unsubscribe(subscriptionId: string): void {
    const subscription = this.subscriptions.get(subscriptionId);
    if (subscription) {
      subscription.active = false;
      this.subscriptions.delete(subscriptionId);
      this.logger.info('Subscription removed', { subscriptionId });
    }
  }

  /**
   * Add middleware
   * 
   * @param middleware - Event middleware
   */
  use(middleware: EventMiddleware): void {
    this.middleware.push(middleware);
    this.logger.info('Middleware added', { name: middleware.name });
  }

  /**
   * Get event bus statistics
   */
  getStats(): EventBusStats {
    return { ...this.stats };
  }

  /**
   * Get dead letter queue entries
   */
  getDeadLetterQueue(): DeadLetterEntry[] {
    return [...this.deadLetterQueue];
  }

  /**
   * Reprocess a dead letter entry
   * 
   * @param entryId - Dead letter entry ID
   */
  async reprocessDeadLetter(entryId: string): Promise<boolean> {
    const index = this.deadLetterQueue.findIndex(e => e.id === entryId);
    if (index === -1) return false;

    const entry = this.deadLetterQueue[index];
    if (!entry.canReprocess) return false;

    entry.event.retryCount = 0;
    this.deadLetterQueue.splice(index, 1);

    await this.publish(entry.event);
    return true;
  }

  /**
   * Get trace context
   * 
   * @param correlationId - Correlation ID
   */
  getTraceContext(correlationId: string): EventTraceContext | undefined {
    return this.traceContexts.get(correlationId);
  }

  /**
   * Check if event bus is connected
   */
  isConnected(): boolean {
    return !this.isShuttingDown;
  }

  /**
   * Shutdown the event bus
   */
  async shutdown(): Promise<void> {
    if (this.isShuttingDown) return;
    this.isShuttingDown = true;

    this.logger.info('Shutting down event bus');

    if (this.processingInterval) {
      clearInterval(this.processingInterval);
    }

    // Wait for queue to drain
    while (this.eventQueue.length > 0) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    // Shutdown handlers
    for (const handler of this.handlers.values()) {
      if (handler.shutdown) {
        await handler.shutdown();
      }
    }

    this.handlers.clear();
    this.subscriptions.clear();
    this.middleware.length = 0;

    this.logger.info('Event bus shut down');
  }
}

/**
 * Factory function to create an event bus
 * 
 * @param config - Event bus configuration
 * @param logger - Optional logger
 * @returns Event bus instance
 */
export function createEventBus(config?: Partial<EventBusConfig>, logger?: ServiceLogger): EventBus {
  return new EventBus(config, logger);
}

export default EventBus;
