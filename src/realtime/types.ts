/**
 * Casper Real-Time Processing System - Type Definitions
 * 
 * Comprehensive TypeScript interfaces for the real-time data processing engine,
 * stream management, WebSocket server, and event dispatching.
 * 
 * @module @casper/realtime/types
 */

import { DataDomain, EventPriority, UnifiedDataPoint } from '../pipeline/types';
import { ProactiveAlert, DetectedPattern, RealTimeEvent } from '../ml/models/real-time/types';

/**
 * Stream processing status
 */
export enum StreamStatus {
  /** Stream is initializing */
  INITIALIZING = 'initializing',
  /** Stream is active and processing */
  ACTIVE = 'active',
  /** Stream is paused */
  PAUSED = 'paused',
  /** Stream has encountered an error */
  ERROR = 'error',
  /** Stream has been stopped */
  STOPPED = 'stopped',
  /** Stream is reconnecting */
  RECONNECTING = 'reconnecting'
}

/**
 * Stream routing strategy
 */
export enum StreamRoutingStrategy {
  /** Round-robin distribution */
  ROUND_ROBIN = 'round_robin',
  /** Hash-based routing */
  HASH_BASED = 'hash_based',
  /** Priority-based routing */
  PRIORITY_BASED = 'priority_based',
  /** Domain-based routing */
  DOMAIN_BASED = 'domain_based',
  /** Load-aware routing */
  LOAD_AWARE = 'load_aware'
}

/**
 * WebSocket connection status
 */
export enum WebSocketStatus {
  /** Connection is connecting */
  CONNECTING = 'connecting',
  /** Connection is open */
  OPEN = 'open',
  /** Connection is closing */
  CLOSING = 'closing',
  /** Connection is closed */
  CLOSED = 'closed',
  /** Connection has an error */
  ERROR = 'error'
}

/**
 * Event dispatch status
 */
export enum DispatchStatus {
  /** Event is pending dispatch */
  PENDING = 'pending',
  /** Event is being dispatched */
  DISPATCHING = 'dispatching',
  /** Event was dispatched successfully */
  COMPLETED = 'completed',
  /** Event dispatch failed */
  FAILED = 'failed',
  /** Event was cancelled */
  CANCELLED = 'cancelled'
}

/**
 * Real-time processing metrics
 */
export interface RealTimeMetrics {
  /** Events processed per second */
  eventsPerSecond: number;
  /** Average processing latency (ms) */
  avgProcessingLatencyMs: number;
  /** P95 processing latency (ms) */
  p95LatencyMs: number;
  /** P99 processing latency (ms) */
  p99LatencyMs: number;
  /** Total events processed */
  totalEventsProcessed: number;
  /** Total events failed */
  totalEventsFailed: number;
  /** Current buffer size */
  currentBufferSize: number;
  /** Active stream count */
  activeStreamCount: number;
  /** Error rate (0-1) */
  errorRate: number;
  /** Throughput (bytes per second) */
  throughputBps: number;
  /** Last updated timestamp */
  lastUpdated: Date;
}

/**
 * Stream configuration
 */
export interface StreamConfig {
  /** Stream ID */
  id: string;
  /** Stream name */
  name: string;
  /** Source domain */
  domain: DataDomain;
  /** Stream enabled */
  enabled: boolean;
  /** Maximum events per second */
  maxEventsPerSecond: number;
  /** Event buffer size */
  bufferSize: number;
  /** Processing window size (ms) */
  windowSizeMs: number;
  /** Processing window slide (ms) */
  windowSlideMs: number;
  /** Event retention period (ms) */
  eventRetentionMs: number;
  /** Routing strategy */
  routingStrategy: StreamRoutingStrategy;
  /** Enable pattern detection */
  enablePatternDetection: boolean;
  /** Enable alert generation */
  enableAlertGeneration: boolean;
  /** Backpressure threshold (0-1) */
  backpressureThreshold: number;
  /** Retry configuration */
  retryConfig: StreamRetryConfig;
}

/**
 * Stream retry configuration
 */
export interface StreamRetryConfig {
  /** Maximum retry attempts */
  maxRetries: number;
  /** Initial retry delay (ms) */
  initialDelayMs: number;
  /** Maximum retry delay (ms) */
  maxDelayMs: number;
  /** Backoff multiplier */
  backoffMultiplier: number;
}

/**
 * Stream state
 */
export interface StreamState {
  /** Stream configuration */
  config: StreamConfig;
  /** Current status */
  status: StreamStatus;
  /** Events processed count */
  eventsProcessed: number;
  /** Events failed count */
  eventsFailed: number;
  /** Last event timestamp */
  lastEventAt?: Date;
  /** Stream started at */
  startedAt?: Date;
  /** Current error rate */
  currentErrorRate: number;
  /** Current latency (ms) */
  currentLatencyMs: number;
  /** Buffer utilization (0-1) */
  bufferUtilization: number;
  /** Error message if in error state */
  errorMessage?: string;
}

/**
 * WebSocket client connection
 */
export interface WebSocketClient {
  /** Client ID */
  id: string;
  /** User ID */
  userId: string;
  /** Connection status */
  status: WebSocketStatus;
  /** Connected at */
  connectedAt: Date;
  /** Last activity at */
  lastActivityAt: Date;
  /** Subscribed channels */
  subscribedChannels: string[];
  /** Client metadata */
  metadata?: Record<string, unknown>;
  /** Send message to client */
  send(message: string): Promise<void>;
  /** Close connection */
  close(code?: number, reason?: string): Promise<void>;
}

/**
 * WebSocket message
 */
export interface WebSocketMessage {
  /** Message type */
  type: WebSocketMessageType;
  /** Message payload */
  payload: Record<string, unknown>;
  /** Message timestamp */
  timestamp: Date;
  /** Message ID */
  id: string;
  /** Target channel (optional) */
  channel?: string;
  /** Target user IDs (optional) */
  targetUserIds?: string[];
}

/**
 * WebSocket message types
 */
export enum WebSocketMessageType {
  /** Real-time data update */
  DATA_UPDATE = 'data_update',
  /** Alert notification */
  ALERT = 'alert',
  /** Pattern detected */
  PATTERN_DETECTED = 'pattern_detected',
  /** System status update */
  SYSTEM_STATUS = 'system_status',
  /** Metrics update */
  METRICS_UPDATE = 'metrics_update',
  /** Subscription confirmation */
  SUBSCRIPTION_CONFIRM = 'subscription_confirm',
  /** Unsubscription confirmation */
  UNSUBSCRIPTION_CONFIRM = 'unsubscription_confirm',
  /** Error message */
  ERROR = 'error',
  /** Ping/pong for keep-alive */
  PING = 'ping',
  PONG = 'pong',
  /** Authentication required */
  AUTH_REQUIRED = 'auth_required',
  /** Authentication success */
  AUTH_SUCCESS = 'auth_success'
}

/**
 * Event dispatch rule
 */
export interface EventDispatchRule {
  /** Rule ID */
  id: string;
  /** Rule name */
  name: string;
  /** Event types to match */
  eventTypes: string[];
  /** Source domains to match */
  domains: DataDomain[];
  /** Priority filter */
  minPriority?: EventPriority;
  /** User ID filter (empty = all users) */
  userIdFilter?: string;
  /** Target channels */
  targetChannels: string[];
  /** Transform function name */
  transformFn?: string;
  /** Rule enabled */
  enabled: boolean;
  /** Throttle interval (ms, 0 = no throttle) */
  throttleMs: number;
}

/**
 * Event dispatch result
 */
export interface EventDispatchResult {
  /** Dispatch ID */
  id: string;
  /** Event ID */
  eventId: string;
  /** Status */
  status: DispatchStatus;
  /** Target channels */
  targetChannels: string[];
  /** Clients notified */
  clientsNotified: number;
  /** Processing time (ms) */
  processingTimeMs: number;
  /** Error message if failed */
  errorMessage?: string;
  /** Dispatched at */
  dispatchedAt: Date;
}

/**
 * Real-time processor configuration
 */
export interface RealTimeProcessorConfig {
  /** Processor enabled */
  enabled: boolean;
  /** Maximum concurrent streams */
  maxConcurrentStreams: number;
  /** Global event buffer size */
  globalBufferSize: number;
  /** Processing timeout (ms) */
  processingTimeoutMs: number;
  /** Enable metrics collection */
  enableMetrics: boolean;
  /** Metrics collection interval (ms) */
  metricsIntervalMs: number;
  /** Enable circuit breaker */
  enableCircuitBreaker: boolean;
  /** Circuit breaker failure threshold */
  circuitBreakerFailureThreshold: number;
  /** Circuit breaker recovery timeout (ms) */
  circuitBreakerRecoveryTimeoutMs: number;
  /** Stream configurations */
  streamConfigs: StreamConfig[];
  /** Event dispatch rules */
  dispatchRules: EventDispatchRule[];
}

/**
 * Circuit breaker state
 */
export enum CircuitBreakerState {
  /** Circuit is closed, normal operation */
  CLOSED = 'closed',
  /** Circuit is open, requests are blocked */
  OPEN = 'open',
  /** Circuit is half-open, testing recovery */
  HALF_OPEN = 'half_open'
}

/**
 * Circuit breaker status
 */
export interface CircuitBreakerStatus {
  /** Current state */
  state: CircuitBreakerState;
  /** Failure count */
  failureCount: number;
  /** Last failure at */
  lastFailureAt?: Date;
  /** Last success at */
  lastSuccessAt?: Date;
  /** State changed at */
  stateChangedAt: Date;
}

/**
 * Stream manager statistics
 */
export interface StreamManagerStats {
  /** Total active streams */
  activeStreams: number;
  /** Total events processed */
  totalEventsProcessed: number;
  /** Total events failed */
  totalEventsFailed: number;
  /** Average processing latency (ms) */
  avgLatencyMs: number;
  /** Current throughput (events/sec) */
  currentThroughput: number;
  /** Stream states */
  streamStates: Record<string, StreamState>;
}

/**
 * WebSocket server configuration
 */
export interface WebSocketServerConfig {
  /** Server port */
  port: number;
  /** Server host */
  host: string;
  /** Maximum connections */
  maxConnections: number;
  /** Connection timeout (ms) */
  connectionTimeoutMs: number;
  /** Ping interval (ms) */
  pingIntervalMs: number;
  /** Ping timeout (ms) */
  pingTimeoutMs: number;
  /** Enable authentication */
  enableAuth: boolean;
  /** Enable compression */
  enableCompression: boolean;
  /** CORS origins */
  corsOrigins: string[];
  /** SSL configuration */
  ssl?: {
    key: string;
    cert: string;
  };
}

/**
 * Event dispatcher configuration
 */
export interface EventDispatcherConfig {
  /** Dispatcher enabled */
  enabled: boolean;
  /** Maximum concurrent dispatches */
  maxConcurrentDispatches: number;
  /** Dispatch timeout (ms) */
  dispatchTimeoutMs: number;
  /** Enable retry on failure */
  enableRetry: boolean;
  /** Retry configuration */
  retryConfig: StreamRetryConfig;
  /** Default dispatch rules */
  defaultRules: EventDispatchRule[];
}

/**
 * Default real-time processor configuration
 */
export const DEFAULT_REALTIME_PROCESSOR_CONFIG: RealTimeProcessorConfig = {
  enabled: true,
  maxConcurrentStreams: 50,
  globalBufferSize: 100000,
  processingTimeoutMs: 5000,
  enableMetrics: true,
  metricsIntervalMs: 1000,
  enableCircuitBreaker: true,
  circuitBreakerFailureThreshold: 10,
  circuitBreakerRecoveryTimeoutMs: 30000,
  streamConfigs: [],
  dispatchRules: []
};

/**
 * Default WebSocket server configuration
 */
export const DEFAULT_WEBSOCKET_SERVER_CONFIG: WebSocketServerConfig = {
  port: 8080,
  host: '0.0.0.0',
  maxConnections: 10000,
  connectionTimeoutMs: 30000,
  pingIntervalMs: 30000,
  pingTimeoutMs: 5000,
  enableAuth: true,
  enableCompression: true,
  corsOrigins: ['*']
};

/**
 * Default event dispatcher configuration
 */
export const DEFAULT_EVENT_DISPATCHER_CONFIG: EventDispatcherConfig = {
  enabled: true,
  maxConcurrentDispatches: 100,
  dispatchTimeoutMs: 3000,
  enableRetry: true,
  retryConfig: {
    maxRetries: 3,
    initialDelayMs: 100,
    maxDelayMs: 5000,
    backoffMultiplier: 2
  },
  defaultRules: []
};

/**
 * Default stream retry configuration
 */
export const DEFAULT_STREAM_RETRY_CONFIG: StreamRetryConfig = {
  maxRetries: 3,
  initialDelayMs: 100,
  maxDelayMs: 5000,
  backoffMultiplier: 2
};

/**
 * Default stream configuration template
 */
export const DEFAULT_STREAM_CONFIG: StreamConfig = {
  id: '',
  name: '',
  domain: DataDomain.SYSTEM,
  enabled: true,
  maxEventsPerSecond: 1000,
  bufferSize: 10000,
  windowSizeMs: 60000,
  windowSlideMs: 10000,
  eventRetentionMs: 24 * 60 * 60 * 1000,
  routingStrategy: StreamRoutingStrategy.DOMAIN_BASED,
  enablePatternDetection: true,
  enableAlertGeneration: true,
  backpressureThreshold: 0.8,
  retryConfig: DEFAULT_STREAM_RETRY_CONFIG
};
