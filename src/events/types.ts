/**
 * Casper Event System - Type Definitions
 * 
 * Type definitions for the event-driven architecture that enables
 * real-time data synchronization across life domain modules.
 * 
 * @module @casper/events/types
 */

import { DataDomain, UnifiedDataPoint, DomainCorrelation, CrossDomainInsight, PipelineError } from '../pipeline/types';

/**
 * Event categories
 */
export enum EventCategory {
  /** Data ingestion events */
  DATA_INGESTION = 'data:ingestion',
  /** Data transformation events */
  DATA_TRANSFORM = 'data:transform',
  /** Data processing events */
  DATA_PROCESS = 'data:process',
  /** Pipeline lifecycle events */
  PIPELINE_LIFECYCLE = 'pipeline:lifecycle',
  /** Correlation detection events */
  CORRELATION = 'correlation:detect',
  /** Insight generation events */
  INSIGHT = 'insight:generate',
  /** Cache events */
  CACHE = 'cache',
  /** Error events */
  ERROR = 'error',
  /** User action events */
  USER_ACTION = 'user:action',
  /** System events */
  SYSTEM = 'system',
  /** Health domain events */
  HEALTH = 'health',
  /** Financial domain events */
  FINANCIAL = 'financial',
  /** Travel domain events */
  TRAVEL = 'travel',
  /** News domain events */
  NEWS = 'news'
}

/**
 * Event priority levels
 */
export enum EventPriority {
  /** Critical events requiring immediate processing */
  CRITICAL = 'critical',
  /** High priority events */
  HIGH = 'high',
  /** Normal priority events */
  NORMAL = 'normal',
  /** Low priority events (background processing) */
  LOW = 'low'
}

/**
 * Event delivery guarantees
 */
export enum EventDeliveryGuarantee {
  /** At most once delivery (fire and forget) */
  AT_MOST_ONCE = 'at_most_once',
  /** At least once delivery (may have duplicates) */
  AT_LEAST_ONCE = 'at_least_once',
  /** Exactly once delivery */
  EXACTLY_ONCE = 'exactly_once'
}

/**
 * Event processing status
 */
export enum EventProcessingStatus {
  /** Event is pending processing */
  PENDING = 'pending',
  /** Event is being processed */
  PROCESSING = 'processing',
  /** Event was processed successfully */
  COMPLETED = 'completed',
  /** Event processing failed */
  FAILED = 'failed',
  /** Event was dead lettered */
  DEAD_LETTERED = 'dead_lettered',
  /** Event was expired */
  EXPIRED = 'expired'
}

/**
 * Base event interface
 */
export interface BaseEvent {
  /** Unique event ID */
  id: string;
  /** Event name/type */
  type: string;
  /** Event category */
  category: EventCategory;
  /** Event priority */
  priority: EventPriority;
  /** Event source domain */
  sourceDomain?: DataDomain;
  /** User ID associated with event */
  userId?: string;
  /** Event timestamp */
  timestamp: Date;
  /** Event TTL (expires after this time) */
  expiresAt?: Date;
  /** Delivery guarantee */
  deliveryGuarantee: EventDeliveryGuarantee;
  /** Correlation ID for tracing */
  correlationId?: string;
  /** Causation ID for tracing */
  causationId?: string;
  /** Event metadata */
  metadata?: Record<string, unknown>;
  /** Retry count */
  retryCount: number;
  /** Maximum retries */
  maxRetries: number;
}

/**
 * Data ingestion event
 */
export interface DataIngestionEvent extends BaseEvent {
  type: 'data:ingested' | 'data:batch_ingested';
  /** Domain of ingested data */
  domain: DataDomain;
  /** Ingested data points */
  dataPoints: UnifiedDataPoint[];
  /** Source system ID */
  sourceId: string;
  /** Ingestion batch ID */
  batchId?: string;
  /** Count of ingested records */
  recordCount: number;
}

/**
 * Data transformation event
 */
export interface DataTransformEvent extends BaseEvent {
  type: 'data:transformed' | 'data:transform_failed';
  /** Original data */
  inputData: unknown;
  /** Transformed data */
  outputData?: UnifiedDataPoint[];
  /** Source domain */
  sourceDomain: DataDomain;
  /** Transformer name */
  transformerName: string;
  /** Transformation errors */
  errors?: PipelineError[];
}

/**
 * Correlation detected event
 */
export interface CorrelationDetectedEvent extends BaseEvent {
  type: 'correlation:detected';
  /** Detected correlation */
  correlation: DomainCorrelation;
  /** Affected user IDs */
  affectedUserIds: string[];
  /** Confidence threshold that triggered detection */
  confidenceThreshold: number;
}

/**
 * Insight generated event
 */
export interface InsightGeneratedEvent extends BaseEvent {
  type: 'insight:generated';
  /** Generated insight */
  insight: CrossDomainInsight;
  /** Related correlation IDs */
  correlationIds: string[];
}

/**
 * Pipeline lifecycle event
 */
export interface PipelineLifecycleEvent extends BaseEvent {
  type: 'pipeline:started' | 'pipeline:completed' | 'pipeline:failed' | 'pipeline:cancelled';
  /** Pipeline name */
  pipelineName: string;
  /** Execution ID */
  executionId: string;
  /** Pipeline status */
  status: string;
  /** Error if failed */
  error?: PipelineError;
  /** Processing statistics */
  stats?: {
    processedCount: number;
    failedCount: number;
    durationMs: number;
  };
}

/**
 * Cache event
 */
export interface CacheEvent extends BaseEvent {
  type: 'cache:hit' | 'cache:miss' | 'cache:set' | 'cache:delete' | 'cache:invalidate';
  /** Cache key */
  key: string;
  /** Cache tags affected */
  tags?: string[];
}

/**
 * Error event
 */
export interface ErrorEvent extends BaseEvent {
  type: 'error:occurred';
  /** Error category */
  errorCategory: string;
  /** Error details */
  error: PipelineError;
  /** Stack trace */
  stackTrace?: string;
  /** Recovery action taken */
  recoveryAction?: string;
}

/**
 * User action event
 */
export interface UserActionEvent extends BaseEvent {
  type: 'user:action';
  /** Action type */
  action: string;
  /** Action payload */
  payload: Record<string, unknown>;
  /** Session ID */
  sessionId?: string;
  /** IP address */
  ipAddress?: string;
  /** User agent */
  userAgent?: string;
}

/**
 * System event
 */
export interface SystemEvent extends BaseEvent {
  type: 'system:health_check' | 'system:config_change' | 'system:scaling' | 'system:maintenance';
  /** System component */
  component: string;
  /** System status */
  status: string;
  /** Metrics */
  metrics?: Record<string, number>;
}

/**
 * Domain-specific event union type
 */
export type PipelineEvent =
  | DataIngestionEvent
  | DataTransformEvent
  | CorrelationDetectedEvent
  | InsightGeneratedEvent
  | PipelineLifecycleEvent
  | CacheEvent
  | ErrorEvent
  | UserActionEvent
  | SystemEvent;

/**
 * Event handler interface
 */
export interface EventHandler<T extends PipelineEvent = PipelineEvent> {
  /** Handler name */
  name: string;
  /** Event types this handler processes */
  eventTypes: string[];
  /** Handler priority (lower number = higher priority) */
  priority: number;
  /** Process the event */
  handle(event: T): Promise<void>;
  /** Check if handler can process event */
  canHandle(event: PipelineEvent): boolean;
  /** Initialize handler */
  initialize?(): Promise<void>;
  /** Shutdown handler */
  shutdown?(): Promise<void>;
}

/**
 * Event handler middleware
 */
export interface EventMiddleware {
  /** Middleware name */
  name: string;
  /** Process event before handler */
  before?(event: PipelineEvent): Promise<void>;
  /** Process event after handler */
  after?(event: PipelineEvent, result?: unknown): Promise<void>;
  /** Handle handler errors */
  onError?(event: PipelineEvent, error: Error): Promise<void>;
}

/**
 * Event bus configuration
 */
export interface EventBusConfig {
  /** Maximum queue size */
  maxQueueSize: number;
  /** Maximum concurrent handlers */
  maxConcurrentHandlers: number;
  /** Default event TTL in ms */
  defaultEventTtlMs: number;
  /** Default max retries */
  defaultMaxRetries: number;
  /** Retry delay base in ms */
  retryDelayBaseMs: number;
  /** Enable dead letter queue */
  deadLetterQueueEnabled: boolean;
  /** Dead letter queue max size */
  deadLetterQueueMaxSize: number;
  /** Enable event persistence */
  persistEvents: boolean;
  /** Event persistence batch size */
  persistenceBatchSize: number;
  /** Enable event tracing */
  tracingEnabled: boolean;
}

/**
 * Event subscription
 */
export interface EventSubscription {
  /** Subscription ID */
  id: string;
  /** Event types to subscribe to */
  eventTypes: string[];
  /** Handler for events */
  handler: EventHandler;
  /** Filter function for events */
  filter?: (event: PipelineEvent) => boolean;
  /** Subscription active */
  active: boolean;
  /** Created at */
  createdAt: Date;
}

/**
 * Event bus statistics
 */
export interface EventBusStats {
  /** Total events published */
  totalPublished: number;
  /** Total events processed */
  totalProcessed: number;
  /** Total events failed */
  totalFailed: number;
  /** Total events dead lettered */
  totalDeadLettered: number;
  /** Current queue size */
  currentQueueSize: number;
  /** Average processing time (ms) */
  avgProcessingTimeMs: number;
  /** Active handlers count */
  activeHandlersCount: number;
  /** Active subscriptions count */
  activeSubscriptionsCount: number;
  /** Events per second */
  eventsPerSecond: number;
}

/**
 * Dead letter queue entry
 */
export interface DeadLetterEntry {
  /** Entry ID */
  id: string;
  /** Original event */
  event: PipelineEvent;
  /** Error that caused dead lettering */
  error: Error;
  /** Retry attempts made */
  retryAttempts: number;
  /** Dead lettered at */
  deadLetteredAt: Date;
  /** Can be reprocessed */
  canReprocess: boolean;
}

/**
 * Event tracing context
 */
export interface EventTraceContext {
  /** Trace ID */
  traceId: string;
  /** Span ID */
  spanId: string;
  /** Parent span ID */
  parentSpanId?: string;
  /** Event ID */
  eventId: string;
  /** Handler name */
  handlerName: string;
  /** Start time */
  startTime: Date;
  /** End time */
  endTime?: Date;
  /** Duration in ms */
  durationMs?: number;
  /** Status */
  status: EventProcessingStatus;
  /** Error if failed */
  error?: Error;
}

/**
 * Event publisher interface
 */
export interface EventPublisher {
  /** Publish an event */
  publish(event: PipelineEvent): Promise<void>;
  /** Publish multiple events */
  publishBatch(events: PipelineEvent[]): Promise<void>;
  /** Get publisher name */
  getName(): string;
  /** Check if publisher is connected */
  isConnected(): boolean;
  /** Connect publisher */
  connect(): Promise<void>;
  /** Disconnect publisher */
  disconnect(): Promise<void>;
}

/**
 * Event subscriber interface
 */
export interface EventSubscriber {
  /** Subscribe to event types */
  subscribe(eventTypes: string[], handler: EventHandler): Promise<EventSubscription>;
  /** Unsubscribe from events */
  unsubscribe(subscriptionId: string): Promise<void>;
  /** Get subscriber name */
  getName(): string;
  /** Check if subscriber is connected */
  isConnected(): boolean;
  /** Connect subscriber */
  connect(): Promise<void>;
  /** Disconnect subscriber */
  disconnect(): Promise<void>;
}
