/**
 * Casper Real-Time Processing System
 * 
 * Main entry point for the real-time processing system.
 * Re-exports all modules for convenient imports.
 * 
 * @module @casper/realtime
 * 
 * @example
 * ```typescript
 * import {
 *   RealTimeProcessor,
 *   createRealTimeProcessor,
 *   StreamManager,
 *   WebSocketServer,
 *   EventDispatcher,
 *   StreamRoutingStrategy,
 *   WebSocketMessageType
 * } from '@casper/realtime';
 * 
 * const processor = createRealTimeProcessor();
 * await processor.initialize();
 * await processor.start();
 * ```
 */

// Types
export {
  StreamStatus,
  StreamRoutingStrategy,
  WebSocketStatus,
  DispatchStatus,
  RealTimeMetrics,
  StreamConfig,
  StreamRetryConfig,
  StreamState,
  WebSocketClient,
  WebSocketMessage,
  WebSocketMessageType,
  WebSocketServerConfig,
  EventDispatchRule,
  EventDispatchResult,
  RealTimeProcessorConfig,
  CircuitBreakerState,
  CircuitBreakerStatus,
  StreamManagerStats,
  EventDispatcherConfig,
  DEFAULT_REALTIME_PROCESSOR_CONFIG,
  DEFAULT_WEBSOCKET_SERVER_CONFIG,
  DEFAULT_EVENT_DISPATCHER_CONFIG,
  DEFAULT_STREAM_RETRY_CONFIG,
  DEFAULT_STREAM_CONFIG
} from './types';

// Configuration
export {
  buildRealTimeSystemConfig,
  validateRealTimeSystemConfig,
  createHighThroughputPreset,
  createLowLatencyPreset,
  createBalancedPreset,
  RealTimeSystemConfig,
  Environment
} from './config';

// Stream Manager
export {
  StreamManager,
  createStreamManager
} from './stream-manager';

// WebSocket Server
export {
  WebSocketServer,
  createWebSocketServer
} from './websocket-server';

// Event Dispatcher
export {
  EventDispatcher,
  createEventDispatcher
} from './event-dispatcher';

// Main Processor
export {
  RealTimeProcessor,
  createRealTimeProcessor
} from './processor';
