/**
 * Casper Analytics Dashboard System - Configuration
 * 
 * Configuration management for the analytics dashboard system including
 * environment-based configuration, validation, and presets.
 * 
 * @module @casper/analytics/config
 */

import {
  AnalyticsSystemConfig,
  MetricsCollectionConfig,
  VisualizationConfig,
  ReportGenerationConfig,
  InsightsConfig,
  DEFAULT_ANALYTICS_SYSTEM_CONFIG,
  DEFAULT_METRICS_COLLECTION_CONFIG,
  DEFAULT_VISUALIZATION_CONFIG,
  DEFAULT_REPORT_GENERATION_CONFIG,
  DEFAULT_INSIGHTS_CONFIG
} from './types';
import { DataDomain } from '../pipeline/types';

/**
 * Environment type
 */
export type Environment = 'development' | 'staging' | 'production';

/**
 * Build analytics system configuration from environment
 * 
 * @param environment - Target environment
 * @returns Analytics system configuration
 */
export function buildAnalyticsSystemConfig(environment: Environment = 'development'): AnalyticsSystemConfig {
  const config: AnalyticsSystemConfig = {
    metricsCollection: { ...DEFAULT_METRICS_COLLECTION_CONFIG },
    visualization: { ...DEFAULT_VISUALIZATION_CONFIG },
    reportGeneration: { ...DEFAULT_REPORT_GENERATION_CONFIG },
    insights: { ...DEFAULT_INSIGHTS_CONFIG }
  };

  // Apply environment-specific overrides
  switch (environment) {
    case 'development':
      config.metricsCollection.collectionIntervalMs = 10000; // 10 seconds
      config.metricsCollection.retentionDays = 7;
      config.insights.generationIntervalMs = 60000; // 1 minute
      config.insights.maxInsightsPerUserPerDay = 100;
      break;

    case 'staging':
      config.metricsCollection.collectionIntervalMs = 30000; // 30 seconds
      config.metricsCollection.retentionDays = 30;
      config.insights.generationIntervalMs = 180000; // 3 minutes
      config.insights.maxInsightsPerUserPerDay = 75;
      break;

    case 'production':
      config.metricsCollection.collectionIntervalMs = 60000; // 1 minute
      config.metricsCollection.retentionDays = 365;
      config.metricsCollection.enableCompression = true;
      config.insights.generationIntervalMs = 300000; // 5 minutes
      config.insights.maxInsightsPerUserPerDay = 50;
      break;
  }

  return config;
}

/**
 * Validate analytics system configuration
 * 
 * @param config - Configuration to validate
 * @returns Array of validation errors (empty if valid)
 */
export function validateAnalyticsSystemConfig(config: AnalyticsSystemConfig): string[] {
  const errors: string[] = [];

  // Validate metrics collection config
  if (config.metricsCollection.collectionIntervalMs < 1000) {
    errors.push('metricsCollection.collectionIntervalMs must be at least 1000ms');
  }
  if (config.metricsCollection.maxMetricsPerDomain < 1) {
    errors.push('metricsCollection.maxMetricsPerDomain must be at least 1');
  }
  if (config.metricsCollection.retentionDays < 1) {
    errors.push('metricsCollection.retentionDays must be at least 1');
  }
  if (config.metricsCollection.batchSize < 1) {
    errors.push('metricsCollection.batchSize must be at least 1');
  }

  // Validate visualization config
  if (config.visualization.defaultChartWidth < 100) {
    errors.push('visualization.defaultChartWidth must be at least 100');
  }
  if (config.visualization.defaultChartHeight < 100) {
    errors.push('visualization.defaultChartHeight must be at least 100');
  }
  if (config.visualization.colorPalette.length < 1) {
    errors.push('visualization.colorPalette must have at least one color');
  }
  if (config.visualization.maxDataPointsPerChart < 10) {
    errors.push('visualization.maxDataPointsPerChart must be at least 10');
  }

  // Validate report generation config
  if (config.reportGeneration.maxConcurrentGenerations < 1) {
    errors.push('reportGeneration.maxConcurrentGenerations must be at least 1');
  }
  if (config.reportGeneration.generationTimeoutMs < 1000) {
    errors.push('reportGeneration.generationTimeoutMs must be at least 1000ms');
  }

  // Validate insights config
  if (config.insights.generationIntervalMs < 10000) {
    errors.push('insights.generationIntervalMs must be at least 10000ms');
  }
  if (config.insights.minConfidence < 0 || config.insights.minConfidence > 1) {
    errors.push('insights.minConfidence must be between 0 and 1');
  }
  if (config.insights.maxInsightsPerUserPerDay < 1) {
    errors.push('insights.maxInsightsPerUserPerDay must be at least 1');
  }

  return errors;
}

/**
 * Create high-frequency collection preset
 * 
 * @param environment - Target environment
 * @returns High-frequency configuration
 */
export function createHighFrequencyPreset(environment: Environment = 'production'): AnalyticsSystemConfig {
  const config = buildAnalyticsSystemConfig(environment);
  
  config.metricsCollection.collectionIntervalMs = 5000; // 5 seconds
  config.metricsCollection.batchSize = 500;
  config.insights.generationIntervalMs = 60000; // 1 minute
  
  return config;
}

/**
 * Create low-overhead preset (minimal collection)
 * 
 * @param environment - Target environment
 * @returns Low-overhead configuration
 */
export function createLowOverheadPreset(environment: Environment = 'production'): AnalyticsSystemConfig {
  const config = buildAnalyticsSystemConfig(environment);
  
  config.metricsCollection.collectionIntervalMs = 300000; // 5 minutes
  config.metricsCollection.retentionDays = 30;
  config.metricsCollection.batchSize = 5000;
  config.insights.enabled = false;
  
  return config;
}

/**
 * Create balanced preset (default)
 * 
 * @param environment - Target environment
 * @returns Balanced configuration
 */
export function createBalancedPreset(environment: Environment = 'production'): AnalyticsSystemConfig {
  return buildAnalyticsSystemConfig(environment);
}

/**
 * Create default metric definitions for all domains
 * 
 * @returns Array of metric definitions
 */
export function createDefaultMetricDefinitions(): Array<{
  id: string;
  name: string;
  description: string;
  domain: DataDomain;
  unit: string;
  aggregation: 'sum' | 'avg' | 'min' | 'max' | 'count';
  collectionIntervalMs: number;
  retentionDays: number;
  enabled: boolean;
}> {
  return [
    // Health metrics
    {
      id: 'health_heart_rate',
      name: 'Heart Rate',
      description: 'Average heart rate in BPM',
      domain: DataDomain.HEALTH,
      unit: 'bpm',
      aggregation: 'avg',
      collectionIntervalMs: 60000,
      retentionDays: 90,
      enabled: true
    },
    {
      id: 'health_sleep_quality',
      name: 'Sleep Quality',
      description: 'Sleep quality score (0-100)',
      domain: DataDomain.HEALTH,
      unit: 'score',
      aggregation: 'avg',
      collectionIntervalMs: 3600000,
      retentionDays: 365,
      enabled: true
    },
    {
      id: 'health_stress_level',
      name: 'Stress Level',
      description: 'Stress level score (0-100)',
      domain: DataDomain.HEALTH,
      unit: 'score',
      aggregation: 'avg',
      collectionIntervalMs: 300000,
      retentionDays: 90,
      enabled: true
    },
    // Financial metrics
    {
      id: 'fin_daily_spending',
      name: 'Daily Spending',
      description: 'Total daily spending amount',
      domain: DataDomain.FINANCIAL,
      unit: 'currency',
      aggregation: 'sum',
      collectionIntervalMs: 3600000,
      retentionDays: 365,
      enabled: true
    },
    {
      id: 'fin_savings_rate',
      name: 'Savings Rate',
      description: 'Monthly savings rate percentage',
      domain: DataDomain.FINANCIAL,
      unit: 'percent',
      aggregation: 'avg',
      collectionIntervalMs: 86400000,
      retentionDays: 730,
      enabled: true
    },
    {
      id: 'fin_investment_return',
      name: 'Investment Return',
      description: 'Portfolio return percentage',
      domain: DataDomain.FINANCIAL,
      unit: 'percent',
      aggregation: 'avg',
      collectionIntervalMs: 3600000,
      retentionDays: 730,
      enabled: true
    },
    // Travel metrics
    {
      id: 'travel_trip_count',
      name: 'Trip Count',
      description: 'Number of trips taken',
      domain: DataDomain.TRAVEL,
      unit: 'count',
      aggregation: 'count',
      collectionIntervalMs: 86400000,
      retentionDays: 365,
      enabled: true
    },
    {
      id: 'travel_avg_cost',
      name: 'Average Trip Cost',
      description: 'Average cost per trip',
      domain: DataDomain.TRAVEL,
      unit: 'currency',
      aggregation: 'avg',
      collectionIntervalMs: 86400000,
      retentionDays: 365,
      enabled: true
    },
    // News metrics
    {
      id: 'news_sentiment',
      name: 'News Sentiment',
      description: 'Average news sentiment score (-1 to 1)',
      domain: DataDomain.NEWS,
      unit: 'score',
      aggregation: 'avg',
      collectionIntervalMs: 3600000,
      retentionDays: 90,
      enabled: true
    },
    // Calendar metrics
    {
      id: 'calendar_meeting_hours',
      name: 'Meeting Hours',
      description: 'Total hours spent in meetings',
      domain: DataDomain.CALENDAR,
      unit: 'hours',
      aggregation: 'sum',
      collectionIntervalMs: 3600000,
      retentionDays: 90,
      enabled: true
    },
    {
      id: 'calendar_focus_time',
      name: 'Focus Time',
      description: 'Hours of uninterrupted focus time',
      domain: DataDomain.CALENDAR,
      unit: 'hours',
      aggregation: 'sum',
      collectionIntervalMs: 3600000,
      retentionDays: 90,
      enabled: true
    }
  ];
}
