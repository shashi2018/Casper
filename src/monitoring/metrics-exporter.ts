/**
 * Casper Performance Monitoring System - Metrics Exporter
 * 
 * Metrics export for external monitoring systems like Prometheus,
 * Datadog, and other observability platforms.
 * 
 * @module @casper/monitoring/metrics-exporter
 */

import {
  PerformanceMetric,
  MetricsExporterConfig,
  MetricsExportFormat,
  DEFAULT_METRICS_EXPORTER_CONFIG
} from './types';
import { getLogger } from '../bot/utils/logger';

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
 * Metrics Exporter - Exports metrics to external systems
 */
export class MetricsExporter {
  private readonly config: MetricsExporterConfig;
  private readonly logger: ServiceLogger;
  private readonly metrics: PerformanceMetric[] = [];
  private isRunning: boolean = false;
  private exportInterval: NodeJS.Timeout | null = null;
  private totalExports: number = 0;
  private totalExportErrors: number = 0;

  constructor(config?: Partial<MetricsExporterConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_METRICS_EXPORTER_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Initialize the metrics exporter
   */
  async initialize(): Promise<void> {
    this.logger.info('Initializing metrics exporter', {
      format: this.config.format,
      endpoint: this.config.endpoint
    });
    this.isRunning = true;
  }

  /**
   * Start the metrics exporter
   */
  async start(): Promise<void> {
    if (!this.isRunning) {
      await this.initialize();
    }

    this.logger.info('Starting metrics exporter');
    this.startExportInterval();
  }

  /**
   * Stop the metrics exporter
   */
  async stop(): Promise<void> {
    if (this.exportInterval) {
      clearInterval(this.exportInterval);
      this.exportInterval = null;
    }
    this.isRunning = false;
    this.logger.info('Metrics exporter stopped');
  }

  /**
   * Add a metric for export
   * 
   * @param metric - Performance metric
   */
  addMetric(metric: PerformanceMetric): void {
    if (!this.config.enabled) return;

    this.metrics.push(metric);

    // Apply retention (keep last 10000 metrics)
    if (this.metrics.length > 10000) {
      this.metrics.shift();
    }
  }

  /**
   * Add multiple metrics for export
   * 
   * @param metrics - Array of performance metrics
   */
  addMetrics(metrics: PerformanceMetric[]): void {
    for (const metric of metrics) {
      this.addMetric(metric);
    }
  }

  /**
   * Export metrics in Prometheus format
   */
  exportPrometheus(): string {
    const lines: string[] = [];

    // Group metrics by name
    const metricsByName = new Map<string, PerformanceMetric[]>();
    for (const metric of this.metrics) {
      const existing = metricsByName.get(metric.name) || [];
      existing.push(metric);
      metricsByName.set(metric.name, existing);
    }

    for (const [name, metrics] of metricsByName.entries()) {
      // Add HELP comment
      lines.push(`# HELP ${name} Casper monitoring metric`);
      lines.push(`# TYPE ${name} gauge`);

      // Add metric values (use latest)
      const latest = metrics[metrics.length - 1];
      const labels = latest.labels
        ? `{${Object.entries(latest.labels).map(([k, v]) => `${k}="${v}"`).join(',')}}`
        : '';
      lines.push(`${name}${labels} ${latest.value}`);
    }

    return lines.join('\n') + '\n';
  }

  /**
   * Export metrics in JSON format
   */
  exportJson(): string {
    return JSON.stringify(this.metrics.map(m => ({
      name: m.name,
      value: m.value,
      unit: m.unit,
      timestamp: m.timestamp.toISOString(),
      labels: m.labels
    })), null, 2);
  }

  /**
   * Export metrics in CSV format
   */
  exportCsv(): string {
    const headers = ['name', 'value', 'unit', 'timestamp', 'labels'];
    const rows = this.metrics.map(m => [
      m.name,
      m.value,
      m.unit,
      m.timestamp.toISOString(),
      m.labels ? JSON.stringify(m.labels) : ''
    ]);

    return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  }

  /**
   * Export metrics based on configured format
   */
  exportMetrics(): string {
    switch (this.config.format) {
      case MetricsExportFormat.PROMETHEUS:
        return this.exportPrometheus();
      case MetricsExportFormat.JSON:
        return this.exportJson();
      case MetricsExportFormat.CSV:
        return this.exportCsv();
      default:
        return this.exportPrometheus();
    }
  }

  /**
   * Send metrics to configured endpoint
   */
  async sendMetrics(): Promise<boolean> {
    if (!this.config.endpoint) {
      this.logger.debug('No endpoint configured, skipping export');
      return false;
    }

    try {
      const data = this.exportMetrics();

      // In a real implementation, this would make an HTTP request
      // For now, we simulate the export
      this.logger.debug('Metrics exported', {
        endpoint: this.config.endpoint,
        metricCount: this.metrics.length,
        dataSize: data.length
      });

      this.totalExports++;
      return true;
    } catch (error) {
      this.totalExportErrors++;
      this.logger.error('Failed to export metrics', {
        error: (error as Error).message
      });
      return false;
    }
  }

  /**
   * Start export interval
   */
  private startExportInterval(): void {
    this.exportInterval = setInterval(async () => {
      if (this.metrics.length > 0) {
        await this.sendMetrics();
      }
    }, this.config.exportIntervalMs);
  }

  /**
   * Clear all metrics
   */
  clearMetrics(): void {
    this.metrics.length = 0;
  }

  /**
   * Get exporter statistics
   */
  getStats(): {
    totalMetrics: number;
    totalExports: number;
    totalExportErrors: number;
    isRunning: boolean;
  } {
    return {
      totalMetrics: this.metrics.length,
      totalExports: this.totalExports,
      totalExportErrors: this.totalExportErrors,
      isRunning: this.isRunning
    };
  }
}

/**
 * Factory function to create a metrics exporter
 * 
 * @param config - Exporter configuration
 * @param logger - Optional logger
 * @returns Metrics exporter instance
 */
export function createMetricsExporter(config?: Partial<MetricsExporterConfig>, logger?: ServiceLogger): MetricsExporter {
  return new MetricsExporter(config, logger);
}

export default MetricsExporter;
