/**
 * Casper Performance Monitoring System
 * 
 * Main entry point for the performance monitoring system.
 * Re-exports all modules for convenient imports.
 * 
 * @module @casper/monitoring
 * 
 * @example
 * ```typescript
 * import {
 *   PerformanceTracker,
 *   HealthChecker,
 *   AlertManager,
 *   MetricsExporter,
 *   createPerformanceTracker,
 *   createHealthChecker,
 *   createAlertManager,
 *   createMetricsExporter
 * } from '@casper/monitoring';
 * ```
 */

// Types
export {
  HealthStatus,
  AlertSeverity,
  AlertStatus,
  PerformanceMetric,
  PerformanceTrackerResult,
  HealthCheckResult,
  SystemHealthSummary,
  AlertDefinition,
  ActiveAlert,
  MetricsExportFormat,
  MonitoringSystemConfig,
  PerformanceTrackerConfig,
  HealthCheckerConfig,
  AlertManagerConfig,
  MetricsExporterConfig,
  DEFAULT_PERFORMANCE_TRACKER_CONFIG,
  DEFAULT_HEALTH_CHECKER_CONFIG,
  DEFAULT_ALERT_MANAGER_CONFIG,
  DEFAULT_METRICS_EXPORTER_CONFIG,
  DEFAULT_MONITORING_SYSTEM_CONFIG
} from './types';

// Configuration
export {
  buildMonitoringConfig,
  validateMonitoringConfig,
  Environment
} from './config';

// Performance Tracker
export {
  PerformanceTracker,
  createPerformanceTracker
} from './performance-tracker';

// Health Checker
export {
  HealthChecker,
  createHealthChecker,
  HealthCheckFn
} from './health-checker';

// Alert Manager
export {
  AlertManager,
  createAlertManager,
  AlertNotificationFn
} from './alert-manager';

// Metrics Exporter
export {
  MetricsExporter,
  createMetricsExporter
} from './metrics-exporter';
