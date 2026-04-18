/**
 * Casper Performance Monitoring System - Configuration
 * 
 * Configuration management for the monitoring system.
 * 
 * @module @casper/monitoring/config
 */

import {
  MonitoringSystemConfig,
  DEFAULT_MONITORING_SYSTEM_CONFIG
} from './types';

/**
 * Environment type
 */
export type Environment = 'development' | 'staging' | 'production';

/**
 * Build monitoring system configuration
 * 
 * @param environment - Target environment
 * @returns Monitoring system configuration
 */
export function buildMonitoringConfig(environment: Environment = 'development'): MonitoringSystemConfig {
  const config: MonitoringSystemConfig = { ...DEFAULT_MONITORING_SYSTEM_CONFIG };

  switch (environment) {
    case 'development':
      config.performanceTracker.retentionMs = 3600000; // 1 hour
      config.healthChecker.checkIntervalMs = 10000;
      config.alertManager.evaluationIntervalMs = 5000;
      config.metricsExporter.exportIntervalMs = 5000;
      break;

    case 'staging':
      config.performanceTracker.retentionMs = 36000000; // 10 hours
      config.healthChecker.checkIntervalMs = 15000;
      config.alertManager.evaluationIntervalMs = 10000;
      config.metricsExporter.exportIntervalMs = 10000;
      break;

    case 'production':
      config.performanceTracker.retentionMs = 86400000; // 24 hours
      config.healthChecker.checkIntervalMs = 30000;
      config.alertManager.evaluationIntervalMs = 10000;
      config.metricsExporter.exportIntervalMs = 15000;
      break;
  }

  return config;
}

/**
 * Validate monitoring configuration
 * 
 * @param config - Configuration to validate
 * @returns Array of validation errors
 */
export function validateMonitoringConfig(config: MonitoringSystemConfig): string[] {
  const errors: string[] = [];

  if (config.performanceTracker.maxMetricsStored < 1000) {
    errors.push('performanceTracker.maxMetricsStored must be at least 1000');
  }
  if (config.healthChecker.checkIntervalMs < 1000) {
    errors.push('healthChecker.checkIntervalMs must be at least 1000ms');
  }
  if (config.alertManager.maxActiveAlerts < 1) {
    errors.push('alertManager.maxActiveAlerts must be at least 1');
  }
  if (config.metricsExporter.exportIntervalMs < 1000) {
    errors.push('metricsExporter.exportIntervalMs must be at least 1000ms');
  }

  return errors;
}
