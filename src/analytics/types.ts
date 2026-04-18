/**
 * Casper Analytics Dashboard System - Type Definitions
 * 
 * Comprehensive TypeScript interfaces for the analytics dashboard system,
 * metrics collection, visualization, report generation, and insights.
 * 
 * @module @casper/analytics/types
 */

import { DataDomain } from '../pipeline/types';

/**
 * Dashboard widget types
 */
export enum WidgetType {
  /** Line chart */
  LINE_CHART = 'line_chart',
  /** Bar chart */
  BAR_CHART = 'bar_chart',
  /** Pie chart */
  PIE_CHART = 'pie_chart',
  /** Area chart */
  AREA_CHART = 'area_chart',
  /** Scatter plot */
  SCATTER_PLOT = 'scatter_plot',
  /** Heat map */
  HEAT_MAP = 'heat_map',
  /** Gauge */
  GAUGE = 'gauge',
  /** KPI card */
  KPI_CARD = 'kpi_card',
  /** Table */
  TABLE = 'table',
  /** Stat summary */
  STAT_SUMMARY = 'stat_summary'
}

/**
 * Time range for analytics
 */
export enum TimeRange {
  /** Last hour */
  LAST_HOUR = 'last_hour',
  /** Last 6 hours */
  LAST_6_HOURS = 'last_6_hours',
  /** Last 24 hours */
  LAST_24_HOURS = 'last_24_hours',
  /** Last 7 days */
  LAST_7_DAYS = 'last_7_days',
  /** Last 30 days */
  LAST_30_DAYS = 'last_30_days',
  /** Last 90 days */
  LAST_90_DAYS = 'last_90_days',
  /** Last year */
  LAST_YEAR = 'last_year',
  /** Custom range */
  CUSTOM = 'custom'
}

/**
 * Aggregation methods
 */
export enum AggregationMethod {
  /** Sum */
  SUM = 'sum',
  /** Average */
  AVG = 'avg',
  /** Minimum */
  MIN = 'min',
  /** Maximum */
  MAX = 'max',
  /** Count */
  COUNT = 'count',
  /** Distinct count */
  DISTINCT_COUNT = 'distinct_count',
  /** Median */
  MEDIAN = 'median',
  /** Percentile 95 */
  P95 = 'p95',
  /** Percentile 99 */
  P99 = 'p99',
  /** Standard deviation */
  STD_DEV = 'std_dev'
}

/**
 * Metric data point
 */
export interface MetricDataPoint {
  /** Timestamp */
  timestamp: Date;
  /** Metric value */
  value: number;
  /** Optional label */
  label?: string;
  /** Optional metadata */
  metadata?: Record<string, unknown>;
}

/**
 * Metric definition
 */
export interface MetricDefinition {
  /** Metric ID */
  id: string;
  /** Metric name */
  name: string;
  /** Metric description */
  description: string;
  /** Source domain */
  domain: DataDomain;
  /** Metric unit */
  unit: string;
  /** Aggregation method */
  aggregation: AggregationMethod;
  /** Collection interval (ms) */
  collectionIntervalMs: number;
  /** Retention period (days) */
  retentionDays: number;
  /** Is metric enabled */
  enabled: boolean;
  /** Metric tags */
  tags?: string[];
}

/**
 * Metric series data
 */
export interface MetricSeries {
  /** Metric ID */
  metricId: string;
  /** Metric name */
  metricName: string;
  /** Data points */
  dataPoints: MetricDataPoint[];
  /** Time range */
  timeRange: TimeRange;
  /** Start time */
  startTime: Date;
  /** End time */
  endTime: Date;
  /** Aggregated value */
  aggregatedValue?: number;
  /** Trend direction */
  trend?: 'up' | 'down' | 'stable' | 'volatile';
  /** Change percentage */
  changePercent?: number;
}

/**
 * Dashboard widget configuration
 */
export interface WidgetConfig {
  /** Widget ID */
  id: string;
  /** Widget title */
  title: string;
  /** Widget type */
  type: WidgetType;
  /** Metrics to display */
  metricIds: string[];
  /** Widget position */
  position: {
    row: number;
    col: number;
    width: number;
    height: number;
  };
  /** Widget-specific options */
  options?: Record<string, unknown>;
  /** Refresh interval (ms, 0 = no auto-refresh) */
  refreshIntervalMs: number;
  /** Is widget visible */
  visible: boolean;
}

/**
 * Dashboard configuration
 */
export interface DashboardConfig {
  /** Dashboard ID */
  id: string;
  /** Dashboard name */
  name: string;
  /** Dashboard description */
  description: string;
  /** Dashboard owner user ID */
  ownerId: string;
  /** Widgets */
  widgets: WidgetConfig[];
  /** Default time range */
  defaultTimeRange: TimeRange;
  /** Auto-refresh interval (ms) */
  autoRefreshIntervalMs: number;
  /** Is dashboard public */
  isPublic: boolean;
  /** Created at */
  createdAt: Date;
  /** Updated at */
  updatedAt: Date;
}

/**
 * Chart data series
 */
export interface ChartDataSeries {
  /** Series name */
  name: string;
  /** Data points */
  data: Array<{ x: Date | string | number; y: number; label?: string }>;
  /** Series color */
  color?: string;
  /** Line type (for line charts) */
  lineType?: 'solid' | 'dashed' | 'dotted';
  /** Show markers */
  showMarkers?: boolean;
}

/**
 * Chart configuration
 */
export interface ChartConfig {
  /** Chart title */
  title: string;
  /** Chart type */
  type: WidgetType;
  /** X-axis label */
  xLabel?: string;
  /** Y-axis label */
  yLabel?: string;
  /** Data series */
  series: ChartDataSeries[];
  /** Show legend */
  showLegend: boolean;
  /** Show grid */
  showGrid: boolean;
  /** Chart width */
  width?: number;
  /** Chart height */
  height?: number;
  /** Additional options */
  options?: Record<string, unknown>;
}

/**
 * Report configuration
 */
export interface ReportConfig {
  /** Report ID */
  id: string;
  /** Report name */
  name: string;
  /** Report description */
  description: string;
  /** Report type */
  type: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual' | 'custom';
  /** Metrics to include */
  metricIds: string[];
  /** Dashboard IDs to include */
  dashboardIds: string[];
  /** Recipients */
  recipients: string[];
  /** Schedule (cron expression) */
  schedule?: string;
  /** Output format */
  format: 'pdf' | 'csv' | 'json' | 'html';
  /** Is report enabled */
  enabled: boolean;
  /** Last generated at */
  lastGeneratedAt?: Date;
  /** Next scheduled at */
  nextScheduledAt?: Date;
}

/**
 * Generated report
 */
export interface GeneratedReport {
  /** Report ID */
  id: string;
  /** Report config ID */
  configId: string;
  /** Report name */
  name: string;
  /** Generated at */
  generatedAt: Date;
  /** Report period start */
  periodStart: Date;
  /** Report period end */
  periodEnd: Date;
  /** Report data */
  data: Record<string, unknown>;
  /** Report format */
  format: string;
  /** File size (bytes) */
  fileSize?: number;
  /** Download URL */
  downloadUrl?: string;
}

/**
 * Insight summary
 */
export interface InsightSummary {
  /** Insight ID */
  id: string;
  /** Insight title */
  title: string;
  /** Insight description */
  description: string;
  /** Insight category */
  category: string;
  /** Source domain */
  domain: DataDomain;
  /** Confidence score (0-1) */
  confidence: number;
  /** Impact level */
  impactLevel: 'low' | 'medium' | 'high' | 'critical';
  /** Recommended actions */
  actions: string[];
  /** Supporting metrics */
  supportingMetrics: Array<{ metricId: string; value: number; change: number }>;
  /** Generated at */
  generatedAt: Date;
  /** Is insight acknowledged */
  acknowledged: boolean;
}

/**
 * Analytics query
 */
export interface AnalyticsQuery {
  /** Query ID */
  id: string;
  /** Metric IDs to query */
  metricIds: string[];
  /** Time range */
  timeRange: TimeRange;
  /** Custom start time (for CUSTOM range) */
  startTime?: Date;
  /** Custom end time (for CUSTOM range) */
  endTime?: Date;
  /** Aggregation method override */
  aggregation?: AggregationMethod;
  /** Group by field */
  groupBy?: string;
  /** Filter conditions */
  filters?: Array<{ field: string; operator: string; value: unknown }>;
  /** Limit results */
  limit?: number;
  /** Order by */
  orderBy?: { field: string; direction: 'asc' | 'desc' };
}

/**
 * Analytics query result
 */
export interface AnalyticsQueryResult {
  /** Query ID */
  queryId: string;
  /** Query execution time (ms) */
  executionTimeMs: number;
  /** Result series */
  series: MetricSeries[];
  /** Total data points */
  totalDataPoints: number;
  /** Aggregated results */
  aggregations?: Record<string, number>;
  /** Error message if failed */
  error?: string;
}

/**
 * Dashboard statistics
 */
export interface DashboardStats {
  /** Total dashboards */
  totalDashboards: number;
  /** Total widgets */
  totalWidgets: number;
  /** Total metrics tracked */
  totalMetrics: number;
  /** Active users */
  activeUsers: number;
  /** Reports generated */
  reportsGenerated: number;
  /** Insights generated */
  insightsGenerated: number;
  /** Last updated */
  lastUpdated: Date;
}

/**
 * Analytics system configuration
 */
export interface AnalyticsSystemConfig {
  /** Metrics collection configuration */
  metricsCollection: MetricsCollectionConfig;
  /** Visualization configuration */
  visualization: VisualizationConfig;
  /** Report generation configuration */
  reportGeneration: ReportGenerationConfig;
  /** Insights configuration */
  insights: InsightsConfig;
}

/**
 * Metrics collection configuration
 */
export interface MetricsCollectionConfig {
  /** Collection enabled */
  enabled: boolean;
  /** Collection interval (ms) */
  collectionIntervalMs: number;
  /** Maximum metrics per domain */
  maxMetricsPerDomain: number;
  /** Data retention (days) */
  retentionDays: number;
  /** Batch size for storage */
  batchSize: number;
  /** Enable compression */
  enableCompression: boolean;
}

/**
 * Visualization configuration
 */
export interface VisualizationConfig {
  /** Default chart width */
  defaultChartWidth: number;
  /** Default chart height */
  defaultChartHeight: number;
  /** Color palette */
  colorPalette: string[];
  /** Enable animations */
  enableAnimations: boolean;
  /** Animation duration (ms) */
  animationDurationMs: number;
  /** Max data points per chart */
  maxDataPointsPerChart: number;
}

/**
 * Report generation configuration
 */
export interface ReportGenerationConfig {
  /** Report generation enabled */
  enabled: boolean;
  /** Maximum concurrent report generations */
  maxConcurrentGenerations: number;
  /** Report generation timeout (ms) */
  generationTimeoutMs: number;
  /** Default output format */
  defaultFormat: 'pdf' | 'csv' | 'json' | 'html';
  /** Storage path for reports */
  storagePath: string;
}

/**
 * Insights configuration
 */
export interface InsightsConfig {
  /** Insights generation enabled */
  enabled: boolean;
  /** Generation interval (ms) */
  generationIntervalMs: number;
  /** Minimum confidence threshold */
  minConfidence: number;
  /** Maximum insights per user per day */
  maxInsightsPerUserPerDay: number;
  /** Enable AI-powered summarization */
  enableAISummarization: boolean;
}

/**
 * Default metrics collection configuration
 */
export const DEFAULT_METRICS_COLLECTION_CONFIG: MetricsCollectionConfig = {
  enabled: true,
  collectionIntervalMs: 60000,
  maxMetricsPerDomain: 100,
  retentionDays: 90,
  batchSize: 1000,
  enableCompression: true
};

/**
 * Default visualization configuration
 */
export const DEFAULT_VISUALIZATION_CONFIG: VisualizationConfig = {
  defaultChartWidth: 800,
  defaultChartHeight: 400,
  colorPalette: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'],
  enableAnimations: true,
  animationDurationMs: 300,
  maxDataPointsPerChart: 1000
};

/**
 * Default report generation configuration
 */
export const DEFAULT_REPORT_GENERATION_CONFIG: ReportGenerationConfig = {
  enabled: true,
  maxConcurrentGenerations: 5,
  generationTimeoutMs: 60000,
  defaultFormat: 'pdf',
  storagePath: './reports'
};

/**
 * Default insights configuration
 */
export const DEFAULT_INSIGHTS_CONFIG: InsightsConfig = {
  enabled: true,
  generationIntervalMs: 300000,
  minConfidence: 0.7,
  maxInsightsPerUserPerDay: 50,
  enableAISummarization: true
};

/**
 * Default analytics system configuration
 */
export const DEFAULT_ANALYTICS_SYSTEM_CONFIG: AnalyticsSystemConfig = {
  metricsCollection: DEFAULT_METRICS_COLLECTION_CONFIG,
  visualization: DEFAULT_VISUALIZATION_CONFIG,
  reportGeneration: DEFAULT_REPORT_GENERATION_CONFIG,
  insights: DEFAULT_INSIGHTS_CONFIG
};
