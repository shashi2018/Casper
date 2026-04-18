/**
 * Casper Real-Time Intelligence System - Type Definitions
 * 
 * Comprehensive TypeScript interfaces for the real-time intelligence system
 * that provides stream processing, proactive alerts, and real-time pattern detection.
 * 
 * @module @casper/ml/models/real-time/types
 */

import { DataDomain, EventPriority } from '../../../pipeline/types';

/**
 * Stream processing status
 */
export enum StreamStatus {
  /** Stream is active and processing */
  ACTIVE = 'active',
  /** Stream is paused */
  PAUSED = 'paused',
  /** Stream has encountered an error */
  ERROR = 'error',
  /** Stream has been stopped */
  STOPPED = 'stopped'
}

/**
 * Alert type classification
 */
export enum AlertType {
  /** Health-related alert */
  HEALTH = 'health',
  /** Financial alert */
  FINANCIAL = 'financial',
  /** Travel alert */
  TRAVEL = 'travel',
  /** News-related alert */
  NEWS = 'news',
  /** Schedule alert */
  SCHEDULE = 'schedule',
  /** Cross-domain alert */
  CROSS_DOMAIN = 'cross_domain',
  /** System alert */
  SYSTEM = 'system'
}

/**
 * Alert severity levels
 */
export enum AlertSeverity {
  /** Informational alert */
  INFO = 'info',
  /** Warning alert */
  WARNING = 'warning',
  /** Critical alert requiring immediate attention */
  CRITICAL = 'critical',
  /** Emergency alert */
  EMERGENCY = 'emergency'
}

/**
 * Pattern type classification
 */
export enum PatternType {
  /** Sudden spike in metric */
  SPIKE = 'spike',
  /** Sudden drop in metric */
  DROP = 'drop',
  /** Recurring pattern */
  RECURRING = 'recurring',
  /** Anomalous behavior */
  ANOMALY = 'anomaly',
  /** Trend change */
  TREND_CHANGE = 'trend_change',
  /** Correlation change */
  CORRELATION_CHANGE = 'correlation_change',
  /** Threshold breach */
  THRESHOLD_BREACH = 'threshold_breach'
}

/**
 * Real-time data event
 */
export interface RealTimeEvent {
  /** Unique event ID */
  id: string;
  /** Event timestamp */
  timestamp: Date;
  /** Event source domain */
  domain: DataDomain;
  /** Event type */
  eventType: string;
  /** User ID */
  userId: string;
  /** Event data */
  data: Record<string, unknown>;
  /** Event priority */
  priority: EventPriority;
  /** Processing metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Stream processing result
 */
export interface StreamProcessingResult {
  /** Result ID */
  id: string;
  /** Stream ID */
  streamId: string;
  /** Events processed */
  processedCount: number;
  /** Events filtered out */
  filteredCount: number;
  /** Patterns detected */
  patternsDetected: number;
  /** Alerts generated */
  alertsGenerated: number;
  /** Processing latency (ms) */
  processingLatencyMs: number;
  /** Processing timestamp */
  processedAt: Date;
  /** Status */
  status: StreamStatus;
  /** Errors encountered */
  errors: StreamError[];
}

/**
 * Stream error
 */
export interface StreamError {
  /** Error code */
  code: string;
  /** Error message */
  message: string;
  /** Error timestamp */
  timestamp: Date;
  /** Event that caused error */
  eventId?: string;
  /** Stack trace (development only) */
  stack?: string;
}

/**
 * Proactive alert
 */
export interface ProactiveAlert {
  /** Alert ID */
  id: string;
  /** User ID */
  userId: string;
  /** Alert type */
  type: AlertType;
  /** Alert severity */
  severity: AlertSeverity;
  /** Alert title */
  title: string;
  /** Alert description */
  description: string;
  /** Related domain */
  domain: DataDomain;
  /** Triggering metric name */
  metricName?: string;
  /** Current value that triggered alert */
  currentValue?: number;
  /** Threshold that was breached */
  threshold?: number;
  /** Recommended action */
  recommendedAction?: string;
  /** Related event IDs */
  relatedEventIds: string[];
  /** Alert is acknowledged */
  acknowledged: boolean;
  /** Acknowledged at */
  acknowledgedAt?: Date;
  /** Alert is resolved */
  resolved: boolean;
  /** Resolved at */
  resolvedAt?: Date;
  /** Created at */
  createdAt: Date;
  /** Expires at */
  expiresAt?: Date;
  /** Metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Detected pattern
 */
export interface DetectedPattern {
  /** Pattern ID */
  id: string;
  /** User ID */
  userId: string;
  /** Pattern type */
  type: PatternType;
  /** Pattern domain */
  domain: DataDomain;
  /** Pattern name */
  name: string;
  /** Pattern description */
  description: string;
  /** Confidence in pattern (0-1) */
  confidence: number;
  /** Pattern strength (0-1) */
  strength: number;
  /** Related metrics */
  metrics: PatternMetric[];
  /** Time window of pattern */
  timeWindow: {
    start: Date;
    end: Date;
  };
  /** Detected at */
  detectedAt: Date;
  /** Pattern is still active */
  isActive: boolean;
  /** Metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Pattern metric
 */
export interface PatternMetric {
  /** Metric name */
  name: string;
  /** Current value */
  value: number;
  /** Baseline value */
  baseline: number;
  /** Change percentage */
  changePercent: number;
  /** Trend direction */
  trend: 'up' | 'down' | 'stable' | 'volatile';
}

/**
 * Stream processor configuration
 */
export interface StreamProcessorConfig {
  /** Stream processing enabled */
  enabled: boolean;
  /** Maximum events per second */
  maxEventsPerSecond: number;
  /** Event buffer size */
  bufferSize: number;
  /** Processing window size (ms) */
  windowSizeMs: number;
  /** Processing window slide (ms) */
  windowSlideMs: number;
  /** Enable pattern detection */
  enablePatternDetection: boolean;
  /** Enable alert generation */
  enableAlertGeneration: boolean;
  /** Event retention period (ms) */
  eventRetentionMs: number;
}

/**
 * Alert generator configuration
 */
export interface AlertGeneratorConfig {
  /** Alert generation enabled */
  enabled: boolean;
  /** Minimum severity to generate */
  minSeverity: AlertSeverity;
  /** Cooldown period between similar alerts (ms) */
  cooldownMs: number;
  /** Maximum alerts per user per hour */
  maxAlertsPerUserPerHour: number;
  /** Alert rules */
  alertRules: AlertRule[];
}

/**
 * Alert rule
 */
export interface AlertRule {
  /** Rule ID */
  id: string;
  /** Rule name */
  name: string;
  /** Rule description */
  description: string;
  /** Domain this rule applies to */
  domain: DataDomain;
  /** Metric name to monitor */
  metricName: string;
  /** Condition type */
  condition: 'above' | 'below' | 'equals' | 'change_percent' | 'rate_of_change';
  /** Threshold value */
  threshold: number;
  /** Alert type */
  alertType: AlertType;
  /** Alert severity */
  severity: AlertSeverity;
  /** Alert title template */
  titleTemplate: string;
  /** Alert description template */
  descriptionTemplate: string;
  /** Rule is enabled */
  enabled: boolean;
  /** Cooldown override (ms) */
  cooldownMs?: number;
}

/**
 * Pattern detector configuration
 */
export interface PatternDetectorConfig {
  /** Pattern detection enabled */
  enabled: boolean;
  /** Minimum confidence for pattern detection */
  minConfidence: number;
  /** Minimum data points for pattern detection */
  minDataPoints: number;
  /** Pattern detection window (ms) */
  detectionWindowMs: number;
  /** Pattern types to detect */
  patternTypes: PatternType[];
  /** Anomaly detection sensitivity (0-1) */
  anomalySensitivity: number;
}

/**
 * Default stream processor configuration
 */
export const DEFAULT_STREAM_CONFIG: StreamProcessorConfig = {
  enabled: true,
  maxEventsPerSecond: 1000,
  bufferSize: 10000,
  windowSizeMs: 60000, // 1 minute
  windowSlideMs: 10000, // 10 seconds
  enablePatternDetection: true,
  enableAlertGeneration: true,
  eventRetentionMs: 24 * 60 * 60 * 1000 // 24 hours
};

/**
 * Default alert generator configuration
 */
export const DEFAULT_ALERT_CONFIG: AlertGeneratorConfig = {
  enabled: true,
  minSeverity: AlertSeverity.INFO,
  cooldownMs: 30 * 60 * 1000, // 30 minutes
  maxAlertsPerUserPerHour: 20,
  alertRules: []
};

/**
 * Default pattern detector configuration
 */
export const DEFAULT_PATTERN_CONFIG: PatternDetectorConfig = {
  enabled: true,
  minConfidence: 0.7,
  minDataPoints: 10,
  detectionWindowMs: 5 * 60 * 1000, // 5 minutes
  patternTypes: [
    PatternType.SPIKE,
    PatternType.DROP,
    PatternType.ANOMALY,
    PatternType.THRESHOLD_BREACH
  ],
  anomalySensitivity: 0.7
};

/**
 * Real-time model configuration
 */
export interface RealTimeModelConfig {
  /** Stream processor configuration */
  streamProcessor: StreamProcessorConfig;
  /** Alert generator configuration */
  alertGenerator: AlertGeneratorConfig;
  /** Pattern detector configuration */
  patternDetector: PatternDetectorConfig;
}

/**
 * Default real-time model configuration
 */
export const DEFAULT_REAL_TIME_CONFIG: RealTimeModelConfig = {
  streamProcessor: DEFAULT_STREAM_CONFIG,
  alertGenerator: DEFAULT_ALERT_CONFIG,
  patternDetector: DEFAULT_PATTERN_CONFIG
};
