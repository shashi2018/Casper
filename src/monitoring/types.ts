/**
 * Casper Performance Monitoring System - Type Definitions
 * 
 * TypeScript interfaces for performance tracking, health monitoring,
 * alert management, and metrics export.
 * 
 * @module @casper/monitoring/types
 */

/**
 * System health status
 */
export enum HealthStatus {
  /** System is healthy */
  HEALTHY = 'healthy',
  /** System is degraded */
  DEGRADED = 'degraded',
  /** System is unhealthy */
  UNHEALTHY = 'unhealthy',
  /** System is down */
  DOWN = 'down',
  /** System status is unknown */
  UNKNOWN = 'unknown'
}

/**
 * Alert severity
 */
export enum AlertSeverity {
  /** Informational */
  INFO = 'info',
  /** Warning */
  WARNING = 'warning',
  /** Critical */
  CRITICAL = 'critical',
  /** Emergency */
  EMERGENCY = 'emergency'
}

/**
 * Alert status
 */
export enum AlertStatus {
  /** Alert is firing */
  FIRING = 'firing',
  /** Alert is resolved */
  RESOLVED = 'resolved',
  /** Alert is silenced */
  SILENCED = 'silenced',
  /** Alert is pending */
  PENDING = 'pending'
}

/**
 * Performance metric
 */
export interface PerformanceMetric {
  /** Metric name */
  name: string;
  /** Metric value */
  value: number;
  /** Metric unit */
  unit: string;
  /** Metric timestamp */
  timestamp: Date;
  /** Metric labels */
  labels?: Record<string, string>;
}

/**
 * Performance tracker result
 */
export interface PerformanceTrackerResult {
  /** Operation name */
  operation: string;
  /** Duration in ms */
  durationMs: number;
  /** Status */
  status: 'success' | 'error';
  /** Error message if failed */
  errorMessage?: string;
  /** Metadata */
  metadata?: Record<string, unknown>;
  /** Timestamp */
  timestamp: Date;
}

/**
 * Health check result
 */
export interface HealthCheckResult {
  /** Component name */
  component: string;
  /** Health status */
  status: HealthStatus;
  /** Check duration (ms) */
  checkDurationMs: number;
  /** Details */
  details?: string;
  /** Error message if unhealthy */
  errorMessage?: string;
  /** Last checked */
  lastChecked: Date;
}

/**
 * System health summary
 */
export interface SystemHealthSummary {
  /** Overall health status */
  overallStatus: HealthStatus;
  /** Component health results */
  components: HealthCheckResult[];
  /** Last check time */
  lastCheckTime: Date;
  /** Uptime percentage (last 24h) */
  uptimePercent: number;
}

/**
 * Alert definition
 */
export interface AlertDefinition {
  /** Alert ID */
  id: string;
  /** Alert name */
  name: string;
  /** Alert description */
  description: string;
  /** Alert severity */
  severity: AlertSeverity;
  /** Alert condition expression */
  condition: string;
  /** Alert threshold */
  threshold: number;
  /** Alert is enabled */
  enabled: boolean;
  /** Alert cooldown (ms) */
  cooldownMs: number;
  /** Alert notification channels */
  notificationChannels: string[];
  /** Alert labels */
  labels?: Record<string, string>;
}

/**
 * Active alert
 */
export interface ActiveAlert {
  /** Alert definition ID */
  alertId: string;
  /** Alert name */
  name: string;
  /** Alert severity */
  severity: AlertSeverity;
  /** Alert status */
  status: AlertStatus;
  /** Current value that triggered alert */
  currentValue: number;
  /** Threshold */
  threshold: number;
  /** Alert started at */
  startedAt: Date;
  /** Alert resolved at */
  resolvedAt?: Date;
  /** Last notification sent at */
  lastNotificationAt?: Date;
  /** Notification count */
  notificationCount: number;
}

/**
 * Metrics export format
 */
export enum MetricsExportFormat {
  /** Prometheus format */
  PROMETHEUS = 'prometheus',
  /** JSON format */
  JSON = 'json',
  /** CSV format */
  CSV = 'csv'
}

/**
 * Monitoring system configuration
 */
export interface MonitoringSystemConfig {
  /** Performance tracking configuration */
  performanceTracker: PerformanceTrackerConfig;
  /** Health checker configuration */
  healthChecker: HealthCheckerConfig;
  /** Alert manager configuration */
  alertManager: AlertManagerConfig;
  /** Metrics exporter configuration */
  metricsExporter: MetricsExporterConfig;
}

/**
 * Performance tracker configuration
 */
export interface PerformanceTrackerConfig {
  /** Tracking enabled */
  enabled: boolean;
  /** Maximum metrics to store */
  maxMetricsStored: number;
  /** Metric retention (ms) */
  retentionMs: number;
  /** Enable histogram buckets */
  enableHistograms: boolean;
  /** Histogram buckets */
  histogramBuckets: number[];
}

/**
 * Health checker configuration
 */
export interface HealthCheckerConfig {
  /** Health checking enabled */
  enabled: boolean;
  /** Check interval (ms) */
  checkIntervalMs: number;
  /** Check timeout (ms) */
  checkTimeoutMs: number;
  /** Unhealthy threshold (consecutive failures) */
  unhealthyThreshold: number;
  /** Healthy threshold (consecutive successes) */
  healthyThreshold: number;
}

/**
 * Alert manager configuration
 */
export interface AlertManagerConfig {
  /** Alert management enabled */
  enabled: boolean;
  /** Maximum active alerts */
  maxActiveAlerts: number;
  /** Alert evaluation interval (ms) */
  evaluationIntervalMs: number;
  /** Alert definitions */
  alertDefinitions: AlertDefinition[];
}

/**
 * Metrics exporter configuration
 */
export interface MetricsExporterConfig {
  /** Export enabled */
  enabled: boolean;
  /** Export interval (ms) */
  exportIntervalMs: number;
  /** Export format */
  format: MetricsExportFormat;
  /** Export endpoint URL */
  endpoint?: string;
  /** Export authentication */
  auth?: {
    type: 'none' | 'basic' | 'bearer';
    credentials?: string;
  };
}

/**
 * Default performance tracker configuration
 */
export const DEFAULT_PERFORMANCE_TRACKER_CONFIG: PerformanceTrackerConfig = {
  enabled: true,
  maxMetricsStored: 100000,
  retentionMs: 24 * 60 * 60 * 1000, // 24 hours
  enableHistograms: true,
  histogramBuckets: [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000]
};

/**
 * Default health checker configuration
 */
export const DEFAULT_HEALTH_CHECKER_CONFIG: HealthCheckerConfig = {
  enabled: true,
  checkIntervalMs: 30000,
  checkTimeoutMs: 5000,
  unhealthyThreshold: 3,
  healthyThreshold: 2
};

/**
 * Default alert manager configuration
 */
export const DEFAULT_ALERT_MANAGER_CONFIG: AlertManagerConfig = {
  enabled: true,
  maxActiveAlerts: 100,
  evaluationIntervalMs: 10000,
  alertDefinitions: []
};

/**
 * Default metrics exporter configuration
 */
export const DEFAULT_METRICS_EXPORTER_CONFIG: MetricsExporterConfig = {
  enabled: true,
  exportIntervalMs: 15000,
  format: MetricsExportFormat.PROMETHEUS,
  endpoint: undefined,
  auth: { type: 'none' }
};

/**
 * Default monitoring system configuration
 */
export const DEFAULT_MONITORING_SYSTEM_CONFIG: MonitoringSystemConfig = {
  performanceTracker: DEFAULT_PERFORMANCE_TRACKER_CONFIG,
  healthChecker: DEFAULT_HEALTH_CHECKER_CONFIG,
  alertManager: DEFAULT_ALERT_MANAGER_CONFIG,
  metricsExporter: DEFAULT_METRICS_EXPORTER_CONFIG
};
