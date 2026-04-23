/**
 * Casper Analytics Dashboard System - Dashboard
 * 
 * Main dashboard orchestrator that coordinates metrics collection,
 * visualization, report generation, and insights summarization.
 * 
 * @module @casper/analytics/dashboard
 */

import { MetricsCollector, createMetricsCollector } from './metrics-collector';
import { VisualizationEngine, createVisualizationEngine } from './visualization-engine';
import { ReportGenerator, createReportGenerator } from './report-generator';
import { InsightsSummarizer, createInsightsSummarizer } from './insights-summarizer';
import {
  DashboardConfig,
  DashboardStats,
  WidgetConfig,
  AnalyticsSystemConfig,
  MetricDefinition,
  MetricSeries,
  AnalyticsQuery,
  AnalyticsQueryResult,
  InsightSummary,
  ChartConfig,
  WidgetType,
  DEFAULT_ANALYTICS_SYSTEM_CONFIG
} from './types';
import { DataDomain } from '../pipeline/types';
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
 * Dashboard - Main orchestrator for analytics dashboard system
 */
export class Dashboard {
  private readonly config: AnalyticsSystemConfig;
  private readonly logger: ServiceLogger;
  private readonly metricsCollector: MetricsCollector;
  private readonly visualizationEngine: VisualizationEngine;
  private readonly reportGenerator: ReportGenerator;
  private readonly insightsSummarizer: InsightsSummarizer;
  private readonly dashboards: Map<string, DashboardConfig> = new Map();
  private isRunning: boolean = false;

  constructor(config?: Partial<AnalyticsSystemConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_ANALYTICS_SYSTEM_CONFIG, ...config };
    this.logger = logger || defaultLogger;

    // Initialize sub-systems
    this.metricsCollector = createMetricsCollector(this.config.metricsCollection, this.logger);
    this.visualizationEngine = createVisualizationEngine(this.config.visualization, this.logger);
    this.reportGenerator = createReportGenerator(this.config.reportGeneration, this.logger);
    this.insightsSummarizer = createInsightsSummarizer(this.config.insights, this.logger);
  }

  /**
   * Initialize the dashboard
   */
  async initialize(): Promise<void> {
    if (this.isRunning) {
      this.logger.warn('Dashboard is already running');
      return;
    }

    this.logger.info('Initializing dashboard');

    // Initialize metrics collector
    await this.metricsCollector.initialize();

    // Initialize report generator
    await this.reportGenerator.initialize();

    // Initialize insights summarizer
    await this.insightsSummarizer.initialize();

    // Set up query function for report generator
    this.reportGenerator.setQueryFn((query) => this.metricsCollector.queryMetrics(query));

    this.isRunning = true;
    this.logger.info('Dashboard initialized');
  }

  /**
   * Start the dashboard
   */
  async start(): Promise<void> {
    if (!this.isRunning) {
      await this.initialize();
    }

    this.logger.info('Starting dashboard');

    await this.metricsCollector.start();
    await this.reportGenerator.start();
    await this.insightsSummarizer.start();

    this.logger.info('Dashboard started');
  }

  /**
   * Stop the dashboard
   */
  async stop(): Promise<void> {
    if (!this.isRunning) return;

    this.logger.info('Stopping dashboard');

    await this.metricsCollector.stop();
    await this.reportGenerator.stop();
    await this.insightsSummarizer.stop();

    this.isRunning = false;
    this.logger.info('Dashboard stopped');
  }

  /**
   * Register metric definitions
   * 
   * @param definitions - Array of metric definitions
   */
  registerMetrics(definitions: MetricDefinition[]): void {
    for (const def of definitions) {
      this.metricsCollector.registerMetric(def);
    }
    this.logger.info('Metrics registered', { count: definitions.length });
  }

  /**
   * Collect a metric data point
   * 
   * @param metricId - Metric ID
   * @param value - Metric value
   * @param metadata - Optional metadata
   */
  async collectMetric(metricId: string, value: number, metadata?: Record<string, unknown>): Promise<void> {
    await this.metricsCollector.collectMetric(metricId, value, metadata);
  }

  /**
   * Query metrics
   * 
   * @param query - Analytics query
   */
  async queryMetrics(query: AnalyticsQuery): Promise<AnalyticsQueryResult> {
    return this.metricsCollector.queryMetrics(query);
  }

  /**
   * Create a dashboard configuration
   * 
   * @param config - Dashboard configuration
   */
  createDashboard(config: DashboardConfig): void {
    this.dashboards.set(config.id, config);
    this.logger.info('Dashboard created', { dashboardId: config.id, name: config.name });
  }

  /**
   * Get a dashboard configuration
   * 
   * @param dashboardId - Dashboard ID
   */
  getDashboard(dashboardId: string): DashboardConfig | undefined {
    return this.dashboards.get(dashboardId);
  }

  /**
   * Get all dashboards
   */
  getAllDashboards(): DashboardConfig[] {
    return Array.from(this.dashboards.values());
  }

  /**
   * Generate chart configuration for a widget
   * 
   * @param widget - Widget configuration
   * @param series - Metric series data
   */
  generateWidgetChart(widget: WidgetConfig, series: MetricSeries[]): ChartConfig {
    return this.visualizationEngine.generateChartConfig(widget.title, series, widget.type);
  }

  /**
   * Generate KPI card data
   * 
   * @param series - Metric series
   */
  generateKPICard(series: MetricSeries): {
    title: string;
    value: number;
    unit: string;
    trend?: 'up' | 'down' | 'stable';
    changePercent?: number;
  } {
    return this.visualizationEngine.generateKPICard(series);
  }

  /**
   * Generate a report
   * 
   * @param reportConfig - Report configuration
   * @param periodStart - Period start
   * @param periodEnd - Period end
   */
  async generateReport(reportConfig: any, periodStart: Date, periodEnd: Date): Promise<any> {
    return this.reportGenerator.generateReport(reportConfig, periodStart, periodEnd);
  }

  /**
   * Analyze metrics and generate insights
   * 
   * @param series - Metric series
   * @param userId - User ID
   */
  async generateInsights(series: MetricSeries, userId: string): Promise<InsightSummary[]> {
    return this.insightsSummarizer.analyzeSeries(series, userId);
  }

  /**
   * Get insights
   * 
   * @param limit - Maximum insights to return
   */
  getInsights(limit: number = 50): InsightSummary[] {
    return this.insightsSummarizer.getInsights(limit);
  }

  /**
   * Get dashboard statistics
   */
  getStats(): DashboardStats {
    const metricsStats = this.metricsCollector.getStats();
    const reportStats = this.reportGenerator.getStats();
    const insightsStats = this.insightsSummarizer.getStats();

    let totalWidgets = 0;
    for (const dashboard of this.dashboards.values()) {
      totalWidgets += dashboard.widgets.length;
    }

    return {
      totalDashboards: this.dashboards.size,
      totalWidgets,
      totalMetrics: metricsStats.totalMetrics,
      activeUsers: 0, // Would need user tracking
      reportsGenerated: reportStats.totalGenerated,
      insightsGenerated: insightsStats.totalGenerated,
      lastUpdated: new Date()
    };
  }

  /**
   * Get metrics collector
   */
  getMetricsCollector(): MetricsCollector {
    return this.metricsCollector;
  }

  /**
   * Get visualization engine
   */
  getVisualizationEngine(): VisualizationEngine {
    return this.visualizationEngine;
  }

  /**
   * Get report generator
   */
  getReportGenerator(): ReportGenerator {
    return this.reportGenerator;
  }

  /**
   * Get insights summarizer
   */
  getInsightsSummarizer(): InsightsSummarizer {
    return this.insightsSummarizer;
  }
}

/**
 * Factory function to create a dashboard
 * 
 * @param config - Dashboard configuration
 * @param logger - Optional logger
 * @returns Dashboard instance
 */
export function createDashboard(config?: Partial<AnalyticsSystemConfig>, logger?: ServiceLogger): Dashboard {
  return new Dashboard(config, logger);
}

export default Dashboard;
