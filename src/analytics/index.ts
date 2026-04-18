/**
 * Casper Analytics Dashboard System
 * 
 * Main entry point for the analytics dashboard system.
 * Re-exports all modules for convenient imports.
 * 
 * @module @casper/analytics
 * 
 * @example
 * ```typescript
 * import {
 *   Dashboard,
 *   createDashboard,
 *   MetricsCollector,
 *   VisualizationEngine,
 *   ReportGenerator,
 *   InsightsSummarizer,
 *   WidgetType,
 *   TimeRange,
 *   AggregationMethod
 * } from '@casper/analytics';
 * 
 * const dashboard = createDashboard();
 * await dashboard.initialize();
 * await dashboard.start();
 * ```
 */

// Types
export {
  WidgetType,
  TimeRange,
  AggregationMethod,
  MetricDataPoint,
  MetricDefinition,
  MetricSeries,
  WidgetConfig,
  DashboardConfig,
  ChartDataSeries,
  ChartConfig,
  ReportConfig,
  GeneratedReport,
  InsightSummary,
  AnalyticsQuery,
  AnalyticsQueryResult,
  DashboardStats,
  AnalyticsSystemConfig,
  MetricsCollectionConfig,
  VisualizationConfig,
  ReportGenerationConfig,
  InsightsConfig,
  DEFAULT_METRICS_COLLECTION_CONFIG,
  DEFAULT_VISUALIZATION_CONFIG,
  DEFAULT_REPORT_GENERATION_CONFIG,
  DEFAULT_INSIGHTS_CONFIG,
  DEFAULT_ANALYTICS_SYSTEM_CONFIG
} from './types';

// Configuration
export {
  buildAnalyticsSystemConfig,
  validateAnalyticsSystemConfig,
  createHighFrequencyPreset,
  createLowOverheadPreset,
  createBalancedPreset,
  createDefaultMetricDefinitions,
  Environment
} from './config';

// Metrics Collector
export {
  MetricsCollector,
  createMetricsCollector
} from './metrics-collector';

// Visualization Engine
export {
  VisualizationEngine,
  createVisualizationEngine
} from './visualization-engine';

// Report Generator
export {
  ReportGenerator,
  createReportGenerator
} from './report-generator';

// Insights Summarizer
export {
  InsightsSummarizer,
  createInsightsSummarizer
} from './insights-summarizer';

// Dashboard
export {
  Dashboard,
  createDashboard
} from './dashboard';
