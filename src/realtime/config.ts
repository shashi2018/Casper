/**
 * Casper Real-Time Processing System - Configuration
 * 
 * Configuration management for the real-time processing system including
 * environment-based configuration, validation, and presets.
 * 
 * @module @casper/realtime/config
 */

import {
  RealTimeProcessorConfig,
  WebSocketServerConfig,
  EventDispatcherConfig,
  StreamConfig,
  EventDispatchRule,
  DEFAULT_REALTIME_PROCESSOR_CONFIG,
  DEFAULT_WEBSOCKET_SERVER_CONFIG,
  DEFAULT_EVENT_DISPATCHER_CONFIG,
  DEFAULT_STREAM_CONFIG
} from './types';
import { DataDomain, EventPriority } from '../pipeline/types';

/**
 * Environment type
 */
export type Environment = 'development' | 'staging' | 'production';

/**
 * Real-time system configuration
 */
export interface RealTimeSystemConfig {
  /** Environment */
  environment: Environment;
  /** Processor configuration */
  processor: RealTimeProcessorConfig;
  /** WebSocket server configuration */
  websocket: WebSocketServerConfig;
  /** Event dispatcher configuration */
  dispatcher: EventDispatcherConfig;
  /** Stream configurations */
  streams: StreamConfig[];
  /** Dispatch rules */
  dispatchRules: EventDispatchRule[];
}

/**
 * Build real-time system configuration from environment
 * 
 * @param environment - Target environment
 * @returns Real-time system configuration
 */
export function buildRealTimeSystemConfig(environment: Environment = 'development'): RealTimeSystemConfig {
  const baseConfig: RealTimeSystemConfig = {
    environment,
    processor: { ...DEFAULT_REALTIME_PROCESSOR_CONFIG },
    websocket: { ...DEFAULT_WEBSOCKET_SERVER_CONFIG },
    dispatcher: { ...DEFAULT_EVENT_DISPATCHER_CONFIG },
    streams: [],
    dispatchRules: []
  };

  // Apply environment-specific overrides
  switch (environment) {
    case 'development':
      baseConfig.processor.maxConcurrentStreams = 10;
      baseConfig.processor.globalBufferSize = 10000;
      baseConfig.websocket.port = 8080;
      baseConfig.websocket.maxConnections = 100;
      baseConfig.dispatcher.maxConcurrentDispatches = 50;
      break;

    case 'staging':
      baseConfig.processor.maxConcurrentStreams = 25;
      baseConfig.processor.globalBufferSize = 50000;
      baseConfig.websocket.port = 8080;
      baseConfig.websocket.maxConnections = 1000;
      baseConfig.dispatcher.maxConcurrentDispatches = 75;
      break;

    case 'production':
      baseConfig.processor.maxConcurrentStreams = 100;
      baseConfig.processor.globalBufferSize = 500000;
      baseConfig.processor.enableCircuitBreaker = true;
      baseConfig.websocket.port = parseInt(process.env.REALTIME_WS_PORT || '443', 10);
      baseConfig.websocket.maxConnections = 50000;
      baseConfig.websocket.enableAuth = true;
      baseConfig.dispatcher.maxConcurrentDispatches = 500;
      break;
  }

  // Add default stream configurations
  baseConfig.streams = createDefaultStreamConfigs(environment);
  
  // Add default dispatch rules
  baseConfig.dispatchRules = createDefaultDispatchRules(environment);

  return baseConfig;
}

/**
 * Create default stream configurations
 * 
 * @param environment - Target environment
 * @returns Array of stream configurations
 */
function createDefaultStreamConfigs(environment: Environment): StreamConfig[] {
  const baseStreams: StreamConfig[] = [
    {
      ...DEFAULT_STREAM_CONFIG,
      id: 'health-stream',
      name: 'Health Data Stream',
      domain: DataDomain.HEALTH,
      maxEventsPerSecond: environment === 'production' ? 5000 : 1000,
      bufferSize: environment === 'production' ? 50000 : 10000
    },
    {
      ...DEFAULT_STREAM_CONFIG,
      id: 'financial-stream',
      name: 'Financial Data Stream',
      domain: DataDomain.FINANCIAL,
      maxEventsPerSecond: environment === 'production' ? 3000 : 500,
      bufferSize: environment === 'production' ? 30000 : 5000
    },
    {
      ...DEFAULT_STREAM_CONFIG,
      id: 'travel-stream',
      name: 'Travel Data Stream',
      domain: DataDomain.TRAVEL,
      maxEventsPerSecond: environment === 'production' ? 2000 : 500,
      bufferSize: environment === 'production' ? 20000 : 5000
    },
    {
      ...DEFAULT_STREAM_CONFIG,
      id: 'news-stream',
      name: 'News Data Stream',
      domain: DataDomain.NEWS,
      maxEventsPerSecond: environment === 'production' ? 4000 : 1000,
      bufferSize: environment === 'production' ? 40000 : 10000
    },
    {
      ...DEFAULT_STREAM_CONFIG,
      id: 'calendar-stream',
      name: 'Calendar Data Stream',
      domain: DataDomain.CALENDAR,
      maxEventsPerSecond: environment === 'production' ? 1000 : 200,
      bufferSize: environment === 'production' ? 10000 : 2000
    },
    {
      ...DEFAULT_STREAM_CONFIG,
      id: 'system-stream',
      name: 'System Events Stream',
      domain: DataDomain.SYSTEM,
      maxEventsPerSecond: environment === 'production' ? 2000 : 500,
      bufferSize: environment === 'production' ? 20000 : 5000,
      enablePatternDetection: false,
      enableAlertGeneration: true
    }
  ];

  return baseStreams;
}

/**
 * Create default dispatch rules
 * 
 * @param environment - Target environment
 * @returns Array of dispatch rules
 */
function createDefaultDispatchRules(environment: Environment): EventDispatchRule[] {
  const rules: EventDispatchRule[] = [
    {
      id: 'health-alerts',
      name: 'Health Alert Dispatch',
      eventTypes: ['health:alert', 'health:anomaly'],
      domains: [DataDomain.HEALTH],
      minPriority: EventPriority.HIGH,
      targetChannels: ['health', 'alerts'],
      enabled: true,
      throttleMs: 5000
    },
    {
      id: 'financial-alerts',
      name: 'Financial Alert Dispatch',
      eventTypes: ['financial:alert', 'financial:anomaly'],
      domains: [DataDomain.FINANCIAL],
      minPriority: EventPriority.HIGH,
      targetChannels: ['financial', 'alerts'],
      enabled: true,
      throttleMs: 5000
    },
    {
      id: 'travel-updates',
      name: 'Travel Update Dispatch',
      eventTypes: ['travel:update', 'travel:alert'],
      domains: [DataDomain.TRAVEL],
      targetChannels: ['travel'],
      enabled: true,
      throttleMs: 10000
    },
    {
      id: 'news-updates',
      name: 'News Update Dispatch',
      eventTypes: ['news:update', 'news:breaking'],
      domains: [DataDomain.NEWS],
      targetChannels: ['news'],
      enabled: true,
      throttleMs: 15000
    },
    {
      id: 'system-alerts',
      name: 'System Alert Dispatch',
      eventTypes: ['system:alert', 'system:error'],
      domains: [DataDomain.SYSTEM],
      minPriority: EventPriority.CRITICAL,
      targetChannels: ['system', 'admin'],
      enabled: true,
      throttleMs: 1000
    },
    {
      id: 'all-patterns',
      name: 'Pattern Detection Dispatch',
      eventTypes: ['pattern:detected'],
      domains: [DataDomain.HEALTH, DataDomain.FINANCIAL, DataDomain.TRAVEL, DataDomain.NEWS, DataDomain.CALENDAR],
      targetChannels: ['patterns', 'insights'],
      enabled: true,
      throttleMs: 30000
    }
  ];

  // Disable some rules in development for testing
  if (environment === 'development') {
    rules.forEach(rule => {
      rule.throttleMs = 1000; // Faster updates in dev
    });
  }

  return rules;
}

/**
 * Validate real-time system configuration
 * 
 * @param config - Configuration to validate
 * @returns Array of validation errors (empty if valid)
 */
export function validateRealTimeSystemConfig(config: RealTimeSystemConfig): string[] {
  const errors: string[] = [];

  // Validate processor config
  if (config.processor.maxConcurrentStreams < 1) {
    errors.push('processor.maxConcurrentStreams must be at least 1');
  }
  if (config.processor.globalBufferSize < 1000) {
    errors.push('processor.globalBufferSize must be at least 1000');
  }
  if (config.processor.processingTimeoutMs < 100) {
    errors.push('processor.processingTimeoutMs must be at least 100ms');
  }
  if (config.processor.circuitBreakerFailureThreshold < 1) {
    errors.push('processor.circuitBreakerFailureThreshold must be at least 1');
  }

  // Validate WebSocket config
  if (config.websocket.port < 1 || config.websocket.port > 65535) {
    errors.push('websocket.port must be between 1 and 65535');
  }
  if (config.websocket.maxConnections < 1) {
    errors.push('websocket.maxConnections must be at least 1');
  }
  if (config.websocket.pingIntervalMs < 1000) {
    errors.push('websocket.pingIntervalMs must be at least 1000ms');
  }

  // Validate dispatcher config
  if (config.dispatcher.maxConcurrentDispatches < 1) {
    errors.push('dispatcher.maxConcurrentDispatches must be at least 1');
  }
  if (config.dispatcher.dispatchTimeoutMs < 100) {
    errors.push('dispatcher.dispatchTimeoutMs must be at least 100ms');
  }

  // Validate stream configs
  for (const stream of config.streams) {
    if (!stream.id) {
      errors.push('Stream config must have an id');
    }
    if (stream.maxEventsPerSecond < 1) {
      errors.push(`Stream ${stream.id}: maxEventsPerSecond must be at least 1`);
    }
    if (stream.bufferSize < 100) {
      errors.push(`Stream ${stream.id}: bufferSize must be at least 100`);
    }
    if (stream.backpressureThreshold < 0 || stream.backpressureThreshold > 1) {
      errors.push(`Stream ${stream.id}: backpressureThreshold must be between 0 and 1`);
    }
  }

  // Validate dispatch rules
  for (const rule of config.dispatchRules) {
    if (!rule.id) {
      errors.push('Dispatch rule must have an id');
    }
    if (rule.eventTypes.length === 0) {
      errors.push(`Dispatch rule ${rule.id}: must have at least one eventType`);
    }
    if (rule.targetChannels.length === 0) {
      errors.push(`Dispatch rule ${rule.id}: must have at least one targetChannel`);
    }
  }

  return errors;
}

/**
 * Create high-throughput preset configuration
 * 
 * @param environment - Target environment
 * @returns High-throughput configuration
 */
export function createHighThroughputPreset(environment: Environment = 'production'): RealTimeSystemConfig {
  const config = buildRealTimeSystemConfig(environment);
  
  config.processor.maxConcurrentStreams = environment === 'production' ? 200 : 50;
  config.processor.globalBufferSize = environment === 'production' ? 1000000 : 100000;
  config.processor.processingTimeoutMs = 2000;
  config.websocket.maxConnections = environment === 'production' ? 100000 : 10000;
  config.dispatcher.maxConcurrentDispatches = environment === 'production' ? 1000 : 200;
  
  // Increase stream throughput
  config.streams.forEach(stream => {
    stream.maxEventsPerSecond *= 2;
    stream.bufferSize *= 2;
  });

  return config;
}

/**
 * Create low-latency preset configuration
 * 
 * @param environment - Target environment
 * @returns Low-latency configuration
 */
export function createLowLatencyPreset(environment: Environment = 'production'): RealTimeSystemConfig {
  const config = buildRealTimeSystemConfig(environment);
  
  config.processor.processingTimeoutMs = 1000;
  config.dispatcher.dispatchTimeoutMs = 1000;
  config.dispatcher.retryConfig.maxRetries = 1;
  config.dispatcher.retryConfig.initialDelayMs = 50;
  
  // Reduce buffer sizes for lower latency
  config.streams.forEach(stream => {
    stream.bufferSize = Math.floor(stream.bufferSize / 2);
    stream.windowSizeMs = 30000;
    stream.windowSlideMs = 5000;
  });

  return config;
}

/**
 * Create balanced preset configuration (default)
 * 
 * @param environment - Target environment
 * @returns Balanced configuration
 */
export function createBalancedPreset(environment: Environment = 'production'): RealTimeSystemConfig {
  return buildRealTimeSystemConfig(environment);
}
