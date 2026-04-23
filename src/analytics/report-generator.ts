/**
 * Casper Analytics Dashboard System - Report Generator
 * 
 * Automated report generation system for creating scheduled
 * and on-demand analytics reports in various formats.
 * 
 * @module @casper/analytics/report-generator
 */

import {
  ReportConfig,
  GeneratedReport,
  MetricSeries,
  AnalyticsQuery,
  AnalyticsQueryResult,
  ReportGenerationConfig,
  DEFAULT_REPORT_GENERATION_CONFIG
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
 * Report Generator - Generates analytics reports
 */
export class ReportGenerator {
  private readonly config: ReportGenerationConfig;
  private readonly logger: ServiceLogger;
  private readonly reports: Map<string, ReportConfig> = new Map();
  private readonly generatedReports: GeneratedReport[] = [];
  private isRunning: boolean = false;
  private scheduleInterval: NodeJS.Timeout | null = null;
  private totalGenerated: number = 0;
  private totalFailed: number = 0;

  /**
   * Query function for fetching metric data
   */
  private queryFn?: (query: AnalyticsQuery) => Promise<AnalyticsQueryResult>;

  constructor(
    config?: Partial<ReportGenerationConfig>,
    logger?: ServiceLogger,
    queryFn?: (query: AnalyticsQuery) => Promise<AnalyticsQueryResult>
  ) {
    this.config = { ...DEFAULT_REPORT_GENERATION_CONFIG, ...config };
    this.logger = logger || defaultLogger;
    this.queryFn = queryFn;
  }

  /**
   * Initialize the report generator
   */
  async initialize(): Promise<void> {
    this.logger.info('Report generator initialized');
    this.isRunning = true;
  }

  /**
   * Start scheduled report generation
   */
  async start(): Promise<void> {
    if (!this.isRunning) {
      await this.initialize();
    }

    this.logger.info('Starting report generator');
    this.startScheduler();
  }

  /**
   * Stop the report generator
   */
  async stop(): Promise<void> {
    if (this.scheduleInterval) {
      clearInterval(this.scheduleInterval);
      this.scheduleInterval = null;
    }
    this.isRunning = false;
    this.logger.info('Report generator stopped');
  }

  /**
   * Add a report configuration
   * 
   * @param config - Report configuration
   */
  addReportConfig(config: ReportConfig): void {
    this.reports.set(config.id, config);
    this.logger.info('Report configuration added', { reportId: config.id, name: config.name });
  }

  /**
   * Remove a report configuration
   * 
   * @param reportId - Report ID
   */
  removeReportConfig(reportId: string): boolean {
    const removed = this.reports.delete(reportId);
    if (removed) {
      this.logger.info('Report configuration removed', { reportId });
    }
    return removed;
  }

  /**
   * Generate a report on-demand
   * 
   * @param reportConfig - Report configuration
   * @param periodStart - Report period start
   * @param periodEnd - Report period end
   */
  async generateReport(
    reportConfig: ReportConfig,
    periodStart: Date,
    periodEnd: Date
  ): Promise<GeneratedReport | null> {
    if (!this.config.enabled) {
      this.logger.warn('Report generation is disabled');
      return null;
    }

    const startTime = Date.now();
    this.logger.info('Generating report', {
      reportId: reportConfig.id,
      name: reportConfig.name
    });

    try {
      // Collect metric data
      const metricData = await this.collectMetricData(reportConfig, periodStart, periodEnd);

      // Generate report data
      const reportData = this.buildReportData(reportConfig, metricData, periodStart, periodEnd);

      // Create generated report
      const generatedReport: GeneratedReport = {
        id: `report-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        configId: reportConfig.id,
        name: reportConfig.name,
        generatedAt: new Date(),
        periodStart,
        periodEnd,
        data: reportData,
        format: reportConfig.format,
        fileSize: JSON.stringify(reportData).length
      };

      this.generatedReports.push(generatedReport);
      this.totalGenerated++;

      // Update config
      reportConfig.lastGeneratedAt = new Date();

      this.logger.info('Report generated successfully', {
        reportId: generatedReport.id,
        durationMs: Date.now() - startTime
      });

      return generatedReport;
    } catch (error) {
      this.totalFailed++;
      this.logger.error('Report generation failed', {
        reportId: reportConfig.id,
        error: (error as Error).message
      });
      return null;
    }
  }

  /**
   * Collect metric data for report
   */
  private async collectMetricData(
    reportConfig: ReportConfig,
    periodStart: Date,
    periodEnd: Date
  ): Promise<MetricSeries[]> {
    if (!this.queryFn) {
      this.logger.warn('No query function configured, returning empty data');
      return [];
    }

    const query: AnalyticsQuery = {
      id: `query-${Date.now()}`,
      metricIds: reportConfig.metricIds,
      timeRange: 'custom' as any,
      startTime: periodStart,
      endTime: periodEnd
    };

    const result = await this.queryFn(query);
    return result.series;
  }

  /**
   * Build report data object
   */
  private buildReportData(
    reportConfig: ReportConfig,
    metricData: MetricSeries[],
    periodStart: Date,
    periodEnd: Date
  ): Record<string, unknown> {
    const reportData: Record<string, unknown> = {
      reportName: reportConfig.name,
      reportType: reportConfig.type,
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
      generatedAt: new Date().toISOString(),
      metrics: {}
    };

    // Add metric summaries
    for (const series of metricData) {
      (reportData.metrics as Record<string, unknown>)[series.metricId] = {
        name: series.metricName,
        aggregatedValue: series.aggregatedValue,
        trend: series.trend,
        changePercent: series.changePercent,
        dataPointCount: series.dataPoints.length
      };
    }

    return reportData;
  }

  /**
   * Start the report scheduler
   */
  private startScheduler(): void {
    // Check for scheduled reports every minute
    this.scheduleInterval = setInterval(async () => {
      await this.checkScheduledReports();
    }, 60000);
  }

  /**
   * Check for reports that need to be generated
   */
  private async checkScheduledReports(): Promise<void> {
    const now = new Date();

    for (const config of this.reports.values()) {
      if (!config.enabled || !config.schedule) continue;

      // Check if it's time to generate
      if (this.shouldGenerateReport(config, now)) {
        const periodStart = this.getPeriodStart(config);
        const periodEnd = now;

        await this.generateReport(config, periodStart, periodEnd);
      }
    }
  }

  /**
   * Check if report should be generated based on schedule
   */
  private shouldGenerateReport(config: ReportConfig, now: Date): boolean {
    if (!config.nextScheduledAt) return false;
    return now >= config.nextScheduledAt;
  }

  /**
   * Get period start based on report type
   */
  private getPeriodStart(config: ReportConfig): Date {
    const now = new Date();
    const msPerDay = 86400000;

    switch (config.type) {
      case 'daily':
        return new Date(now.getTime() - msPerDay);
      case 'weekly':
        return new Date(now.getTime() - 7 * msPerDay);
      case 'monthly':
        return new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
      case 'quarterly':
        return new Date(now.getFullYear(), now.getMonth() - 3, now.getDate());
      case 'annual':
        return new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
      default:
        return new Date(now.getTime() - msPerDay);
    }
  }

  /**
   * Get generated reports
   * 
   * @param limit - Maximum reports to return
   */
  getGeneratedReports(limit: number = 100): GeneratedReport[] {
    return this.generatedReports.slice(-limit);
  }

  /**
   * Get report by ID
   * 
   * @param reportId - Report ID
   */
  getReport(reportId: string): GeneratedReport | undefined {
    return this.generatedReports.find(r => r.id === reportId);
  }

  /**
   * Get generator statistics
   */
  getStats(): {
    totalConfigs: number;
    totalGenerated: number;
    totalFailed: number;
    isRunning: boolean;
  } {
    return {
      totalConfigs: this.reports.size,
      totalGenerated: this.totalGenerated,
      totalFailed: this.totalFailed,
      isRunning: this.isRunning
    };
  }

  /**
   * Set query function
   */
  setQueryFn(fn: (query: AnalyticsQuery) => Promise<AnalyticsQueryResult>): void {
    this.queryFn = fn;
  }
}

/**
 * Factory function to create a report generator
 * 
 * @param config - Generator configuration
 * @param logger - Optional logger
 * @param queryFn - Optional query function
 * @returns Report generator instance
 */
export function createReportGenerator(
  config?: Partial<ReportGenerationConfig>,
  logger?: ServiceLogger,
  queryFn?: (query: AnalyticsQuery) => Promise<AnalyticsQueryResult>
): ReportGenerator {
  return new ReportGenerator(config, logger, queryFn);
}

export default ReportGenerator;
