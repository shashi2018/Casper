/**
 * Casper Analytics Dashboard System - Visualization Engine
 * 
 * Data visualization generation system for creating charts,
 * graphs, and visual representations of analytics data.
 * 
 * @module @casper/analytics/visualization-engine
 */

import {
  ChartConfig,
  ChartDataSeries,
  WidgetType,
  VisualizationConfig,
  MetricSeries,
  DEFAULT_VISUALIZATION_CONFIG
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
 * Visualization Engine - Generates chart configurations from metric data
 */
export class VisualizationEngine {
  private readonly config: VisualizationConfig;
  private readonly logger: ServiceLogger;
  private colorIndex: number = 0;

  constructor(config?: Partial<VisualizationConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_VISUALIZATION_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Generate chart configuration from metric series
   * 
   * @param title - Chart title
   * @param series - Metric series data
   * @param chartType - Chart type
   * @returns Chart configuration
   */
  generateChartConfig(
    title: string,
    series: MetricSeries[],
    chartType: WidgetType = WidgetType.LINE_CHART
  ): ChartConfig {
    const chartSeries: ChartDataSeries[] = series.map(s => this.createChartSeries(s));

    return {
      title,
      type: chartType,
      xLabel: 'Time',
      yLabel: series.length > 0 ? series[0].metricName : 'Value',
      series: chartSeries,
      showLegend: series.length > 1,
      showGrid: true,
      width: this.config.defaultChartWidth,
      height: this.config.defaultChartHeight,
      options: {
        animation: this.config.enableAnimations,
        animationDuration: this.config.animationDurationMs,
        maxDataPoints: this.config.maxDataPointsPerChart
      }
    };
  }

  /**
   * Create chart data series from metric series
   */
  private createChartSeries(metricSeries: MetricSeries): ChartDataSeries {
    const color = this.getNextColor();
    const maxPoints = this.config.maxDataPointsPerChart;
    let dataPoints = metricSeries.dataPoints;

    // Downsample if too many points
    if (dataPoints.length > maxPoints) {
      dataPoints = this.downsampleData(dataPoints, maxPoints);
    }

    return {
      name: metricSeries.metricName,
      data: dataPoints.map(dp => ({
        x: dp.timestamp,
        y: dp.value,
        label: dp.label
      })),
      color,
      lineType: 'solid',
      showMarkers: dataPoints.length < 50
    };
  }

  /**
   * Downsample data to fit within max points limit
   */
  private downsampleData(dataPoints: Array<{ timestamp: Date; value: number }>, maxPoints: number): Array<{ timestamp: Date; value: number }> {
    if (dataPoints.length <= maxPoints) return dataPoints;

    const step = Math.ceil(dataPoints.length / maxPoints);
    const result: Array<{ timestamp: Date; value: number }> = [];

    for (let i = 0; i < dataPoints.length; i += step) {
      result.push(dataPoints[i]);
    }

    // Always include the last point
    if (result[result.length - 1] !== dataPoints[dataPoints.length - 1]) {
      result.push(dataPoints[dataPoints.length - 1]);
    }

    return result;
  }

  /**
   * Generate KPI card data from metric series
   * 
   * @param series - Metric series
   * @returns KPI card data
   */
  generateKPICard(series: MetricSeries): {
    title: string;
    value: number;
    unit: string;
    trend?: 'up' | 'down' | 'stable';
    changePercent?: number;
  } {
    const currentValue = series.dataPoints.length > 0
      ? series.dataPoints[series.dataPoints.length - 1].value
      : 0;

    return {
      title: series.metricName,
      value: currentValue,
      unit: '',
      trend: series.trend === 'volatile' ? 'stable' : series.trend,
      changePercent: series.changePercent
    };
  }

  /**
   * Generate table data from multiple metric series
   * 
   * @param series - Array of metric series
   * @returns Table configuration
   */
  generateTableConfig(series: MetricSeries[]): {
    columns: Array<{ key: string; label: string; type: string }>;
    rows: Record<string, unknown>[];
  } {
    const columns = [
      { key: 'timestamp', label: 'Time', type: 'date' },
      ...series.map(s => ({ key: s.metricId, label: s.metricName, type: 'number' }))
    ];

    // Align data by timestamp
    const allTimestamps = new Set<Date>();
    for (const s of series) {
      for (const dp of s.dataPoints) {
        allTimestamps.add(dp.timestamp);
      }
    }

    const rows = Array.from(allTimestamps).map(ts => {
      const row: Record<string, unknown> = { timestamp: ts };
      for (const s of series) {
        const point = s.dataPoints.find(dp => dp.timestamp.getTime() === ts.getTime());
        row[s.metricId] = point?.value ?? null;
      }
      return row;
    });

    return { columns, rows };
  }

  /**
   * Generate heat map data from metric series
   * 
   * @param series - Metric series
   * @returns Heat map configuration
   */
  generateHeatMapConfig(series: MetricSeries): {
    title: string;
    data: Array<{ x: string; y: string; value: number }>;
    xLabels: string[];
    yLabels: string[];
  } {
    // Group data by day of week and hour
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const hours = Array.from({ length: 24 }, (_, i) => `${i}:00`);

    const data: Array<{ x: string; y: string; value: number }> = [];

    for (const dp of series.dataPoints) {
      const day = dayNames[dp.timestamp.getDay()];
      const hour = `${dp.timestamp.getHours()}:00`;
      data.push({ x: day, y: hour, value: dp.value });
    }

    // Aggregate values
    const aggregated = new Map<string, { sum: number; count: number }>();
    for (const d of data) {
      const key = `${d.x}-${d.y}`;
      const existing = aggregated.get(key) || { sum: 0, count: 0 };
      existing.sum += d.value;
      existing.count++;
      aggregated.set(key, existing);
    }

    const finalData = Array.from(aggregated.entries()).map(([key, val]) => {
      const [x, y] = key.split('-');
      return { x, y, value: val.sum / val.count };
    });

    return {
      title: series.metricName,
      data: finalData,
      xLabels: dayNames,
      yLabels: hours
    };
  }

  /**
   * Generate gauge data from current metric value
   * 
   * @param series - Metric series
   * @param min - Minimum value for gauge
   * @param max - Maximum value for gauge
   * @returns Gauge configuration
   */
  generateGaugeConfig(series: MetricSeries, min: number = 0, max: number = 100): {
    title: string;
    value: number;
    min: number;
    max: number;
    unit: string;
    thresholds?: { warning: number; critical: number };
  } {
    const currentValue = series.dataPoints.length > 0
      ? series.dataPoints[series.dataPoints.length - 1].value
      : 0;

    return {
      title: series.metricName,
      value: currentValue,
      min,
      max,
      unit: '',
      thresholds: {
        warning: max * 0.7,
        critical: max * 0.9
      }
    };
  }

  /**
   * Get next color from palette
   */
  private getNextColor(): string {
    const color = this.config.colorPalette[this.colorIndex % this.config.colorPalette.length];
    this.colorIndex++;
    return color;
  }

  /**
   * Reset color index
   */
  resetColorIndex(): void {
    this.colorIndex = 0;
  }

  /**
   * Get visualization engine config
   */
  getConfig(): VisualizationConfig {
    return { ...this.config };
  }
}

/**
 * Factory function to create a visualization engine
 * 
 * @param config - Engine configuration
 * @param logger - Optional logger
 * @returns Visualization engine instance
 */
export function createVisualizationEngine(config?: Partial<VisualizationConfig>, logger?: ServiceLogger): VisualizationEngine {
  return new VisualizationEngine(config, logger);
}

export default VisualizationEngine;
