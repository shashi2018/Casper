/**
 * Casper Real-Time Intelligence System - Service Layer
 * 
 * Unified service that orchestrates stream processing, alert generation,
 * and pattern detection for real-time intelligence.
 * 
 * @module @casper/ml/models/real-time/service
 */

import {
  RealTimeEvent,
  ProactiveAlert,
  DetectedPattern,
  StreamProcessingResult,
  StreamStatus,
  AlertRule,
  RealTimeModelConfig,
  DEFAULT_REAL_TIME_CONFIG
} from './types';

import {
  buildRealTimeModelConfig,
  validateRealTimeModelConfig
} from './config';

import { DataDomain, EventPriority } from '../../../pipeline/types';

import { StreamProcessor, createStreamProcessor } from './stream-processor';
import { AlertGenerator, createAlertGenerator } from './alert-generator';
import { PatternDetector, createPatternDetector } from './pattern-detector';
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
 * Event callback for real-time events
 */
type EventCallback = (event: RealTimeEvent) => void;

/**
 * Alert callback for generated alerts
 */
type AlertCallback = (alert: ProactiveAlert) => void;

/**
 * Pattern callback for detected patterns
 */
type PatternCallback = (pattern: DetectedPattern) => void;

/**
 * Real-Time Intelligence Service
 * 
 * Main service that orchestrates all real-time intelligence components
 * for proactive insights and alerts.
 */
export class RealTimeService {
  private readonly config: RealTimeModelConfig;
  private readonly logger: ServiceLogger;
  private readonly streamProcessor: StreamProcessor;
  private readonly alertGenerator: AlertGenerator;
  private readonly patternDetector: PatternDetector;
  private readonly eventCallbacks: EventCallback[] = [];
  private readonly alertCallbacks: AlertCallback[] = [];
  private readonly patternCallbacks: PatternCallback[] = [];

  /**
   * Create a new real-time service
   * 
   * @param config - Optional configuration
   * @param logger - Optional logger
   */
  constructor(
    config?: Partial<RealTimeModelConfig>,
    logger?: ServiceLogger
  ) {
    this.config = buildRealTimeModelConfig(config);
    this.logger = logger || defaultLogger;

    // Validate configuration
    const errors = validateRealTimeModelConfig(this.config);
    if (errors.length > 0) {
      this.logger.warn('Configuration validation warnings', { errors });
    }

    // Initialize components
    this.streamProcessor = createStreamProcessor(this.config, this.logger);
    this.alertGenerator = createAlertGenerator(this.config, this.logger);
    this.patternDetector = createPatternDetector(this.config, this.logger);

    // Register internal handlers
    this.streamProcessor.registerHandler('alert-generator', async (event) => {
      const alerts = this.alertGenerator.processEvent(event);
      for (const alert of alerts) {
        this.notifyAlertCallbacks(alert);
      }
    });

    this.streamProcessor.registerHandler('pattern-detector', async (event) => {
      const patterns = this.patternDetector.processEvent(event);
      for (const pattern of patterns) {
        this.notifyPatternCallbacks(pattern);
      }
    });
  }

  /**
   * Start the real-time service
   */
  async start(): Promise<void> {
    await this.streamProcessor.start();
    this.logger.info('Real-time service started');
  }

  /**
   * Stop the real-time service
   */
  async stop(): Promise<void> {
    await this.streamProcessor.stop();
    this.logger.info('Real-time service stopped');
  }

  /**
   * Ingest a real-time event
   * 
   * @param event - Event to ingest
   */
  async ingestEvent(event: RealTimeEvent): Promise<void> {
    await this.streamProcessor.ingestEvent(event);
    this.notifyEventCallbacks(event);
  }

  /**
   * Register an event callback
   * 
   * @param callback - Event callback
   */
  onEvent(callback: EventCallback): void {
    this.eventCallbacks.push(callback);
  }

  /**
   * Register an alert callback
   * 
   * @param callback - Alert callback
   */
  onAlert(callback: AlertCallback): void {
    this.alertCallbacks.push(callback);
  }

  /**
   * Register a pattern callback
   * 
   * @param callback - Pattern callback
   */
  onPattern(callback: PatternCallback): void {
    this.patternCallbacks.push(callback);
  }

  /**
   * Add an alert rule
   * 
   * @param rule - Alert rule to add
   */
  addAlertRule(rule: AlertRule): void {
    this.alertGenerator.addAlertRule(rule);
  }

  /**
   * Get alerts for a user
   * 
   * @param userId - User identifier
   * @param includeResolved - Include resolved alerts
   * @returns Array of alerts
   */
  getAlerts(userId: string, includeResolved: boolean = false): ProactiveAlert[] {
    return this.alertGenerator.getAlerts(userId, includeResolved);
  }

  /**
   * Acknowledge an alert
   * 
   * @param alertId - Alert ID
   * @returns True if alert was acknowledged
   */
  acknowledgeAlert(alertId: string): boolean {
    return this.alertGenerator.acknowledgeAlert(alertId);
  }

  /**
   * Resolve an alert
   * 
   * @param alertId - Alert ID
   * @returns True if alert was resolved
   */
  resolveAlert(alertId: string): boolean {
    return this.alertGenerator.resolveAlert(alertId);
  }

  /**
   * Get detected patterns for a user
   * 
   * @param userId - User identifier
   * @param includeInactive - Include inactive patterns
   * @returns Array of detected patterns
   */
  getDetectedPatterns(userId: string, includeInactive: boolean = false): DetectedPattern[] {
    return this.patternDetector.getDetectedPatterns(userId, includeInactive);
  }

  /**
   * Get stream processor status
   */
  getStreamStatus(): {
    status: StreamStatus;
    bufferSize: number;
    processedCount: number;
    errorCount: number;
  } {
    return this.streamProcessor.getStatus();
  }

  /**
   * Get component services
   */
  getComponents() {
    return {
      streamProcessor: this.streamProcessor,
      alertGenerator: this.alertGenerator,
      patternDetector: this.patternDetector
    };
  }

  /**
   * Notify event callbacks
   */
  private notifyEventCallbacks(event: RealTimeEvent): void {
    for (const callback of this.eventCallbacks) {
      try {
        callback(event);
      } catch (error) {
        this.logger.error('Error in event callback', { error: (error as Error).message });
      }
    }
  }

  /**
   * Notify alert callbacks
   */
  private notifyAlertCallbacks(alert: ProactiveAlert): void {
    for (const callback of this.alertCallbacks) {
      try {
        callback(alert);
      } catch (error) {
        this.logger.error('Error in alert callback', { error: (error as Error).message });
      }
    }
  }

  /**
   * Notify pattern callbacks
   */
  private notifyPatternCallbacks(pattern: DetectedPattern): void {
    for (const callback of this.patternCallbacks) {
      try {
        callback(pattern);
      } catch (error) {
        this.logger.error('Error in pattern callback', { error: (error as Error).message });
      }
    }
  }
}

/**
 * Factory function to create RealTimeService
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns RealTimeService instance
 */
export function createRealTimeService(
  config?: Partial<RealTimeModelConfig>,
  logger?: ServiceLogger
): RealTimeService {
  return new RealTimeService(config, logger);
}
