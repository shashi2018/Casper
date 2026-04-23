import { getLogger } from '../../../bot/utils/logger';
const _logger = getLogger();
/**
 * Casper Real-Time Intelligence System
 *
 * Main entry point for the real-time intelligence system.
 * Re-exports all modules for convenient imports.
 *
 * @module @casper/ml/models/real-time
 *
 * @example
 * ```typescript
 * import {
 *   RealTimeService,
 *   createRealTimeService,
 *   AlertType,
 *   AlertSeverity,
 *   PatternType,
 *   DataDomain
 * } from '@casper/ml/models/real-time';
 *
 * const service = createRealTimeService();
 *
 * // Start the service
 * await service.start();
 *
 * // Register alert callback
 * service.onAlert((alert) => {
 *   _logger.info('Alert:', alert.title);
 * });
 *
 * // Ingest event
 * await service.ingestEvent({
 *   id: 'event-1',
 *   timestamp: new Date(),
 *   domain: DataDomain.HEALTH,
 *   eventType: 'metric_update',
 *   userId: 'user-123',
 *   data: { heartRate: 85, stressLevel: 70 },
 *   priority: EventPriority.MEDIUM
 * });
 * ```
 */

// Types
export {
  StreamStatus,
  AlertType,
  AlertSeverity,
  PatternType,
  RealTimeEvent,
  StreamProcessingResult,
  StreamError,
  ProactiveAlert,
  DetectedPattern,
  PatternMetric,
  StreamProcessorConfig,
  AlertGeneratorConfig,
  AlertRule,
  PatternDetectorConfig,
  RealTimeModelConfig,
  DEFAULT_REAL_TIME_CONFIG,
  DEFAULT_STREAM_CONFIG,
  DEFAULT_ALERT_CONFIG,
  DEFAULT_PATTERN_CONFIG
} from './types';

// Configuration
export {
  buildRealTimeModelConfig,
  validateRealTimeModelConfig,
  createHighSensitivityPreset as createRealTimeHighSensitivityPreset,
  createLowNoisePreset as createRealTimeLowNoisePreset,
  createBalancedPreset as createRealTimeBalancedPreset
} from './config';

// Stream Processor
export {
  StreamProcessor,
  createStreamProcessor
} from './stream-processor';

// Alert Generator
export {
  AlertGenerator,
  createAlertGenerator
} from './alert-generator';

// Pattern Detector
export {
  PatternDetector,
  createPatternDetector
} from './pattern-detector';

// Main Service
export {
  RealTimeService,
  createRealTimeService
} from './service';
