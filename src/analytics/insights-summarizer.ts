/**
 * Casper Analytics Dashboard System - Insights Summarizer
 * 
 * AI-powered insights summarization system for generating
 * actionable insights from analytics data.
 * 
 * @module @casper/analytics/insights-summarizer
 */

import {
  InsightSummary,
  MetricSeries,
  InsightsConfig,
  DEFAULT_INSIGHTS_CONFIG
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
 * Insight pattern types
 */
enum InsightPattern {
  SIGNIFICANT_INCREASE = 'significant_increase',
  SIGNIFICANT_DECREASE = 'significant_decrease',
  ANOMALY_DETECTED = 'anomaly_detected',
  TREND_REVERSAL = 'trend_reversal',
  CONSISTENT_PATTERN = 'consistent_pattern',
  THRESHOLD_BREACH = 'threshold_breach',
  CORRELATION_FOUND = 'correlation_found'
}

/**
 * Insights Summarizer - Generates AI-powered insights from metric data
 */
export class InsightsSummarizer {
  private readonly config: InsightsConfig;
  private readonly logger: ServiceLogger;
  private readonly insights: InsightSummary[] = [];
  private isRunning: boolean = false;
  private generationInterval: NodeJS.Timeout | null = null;
  private totalGenerated: number = 0;
  private insightsToday: Map<string, number> = new Map(); // userId -> count

  /**
   * Callback for new insights
   */
  private onInsightGenerated?: (insight: InsightSummary) => void;

  constructor(config?: Partial<InsightsConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_INSIGHTS_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Initialize the insights summarizer
   */
  async initialize(): Promise<void> {
    this.logger.info('Initializing insights summarizer');
    this.isRunning = true;
  }

  /**
   * Start the insights summarizer
   */
  async start(): Promise<void> {
    if (!this.isRunning) {
      await this.initialize();
    }

    this.logger.info('Starting insights summarizer');
    this.startGeneration();
  }

  /**
   * Stop the insights summarizer
   */
  async stop(): Promise<void> {
    if (this.generationInterval) {
      clearInterval(this.generationInterval);
      this.generationInterval = null;
    }
    this.isRunning = false;
    this.logger.info('Insights summarizer stopped');
  }

  /**
   * Analyze metric series and generate insights
   * 
   * @param series - Metric series to analyze
   * @param userId - User ID for the insights
   */
  async analyzeSeries(series: MetricSeries, userId: string): Promise<InsightSummary[]> {
    if (!this.config.enabled) {
      return [];
    }

    // Check daily limit
    const todayCount = this.insightsToday.get(userId) || 0;
    if (todayCount >= this.config.maxInsightsPerUserPerDay) {
      this.logger.warn('Daily insights limit reached for user', { userId });
      return [];
    }

    const generatedInsights: InsightSummary[] = [];

    // Analyze for patterns
    const patterns = this.detectPatterns(series);

    for (const pattern of patterns) {
      const insight = this.generateInsight(series, pattern, userId);
      if (insight && insight.confidence >= this.config.minConfidence) {
        generatedInsights.push(insight);
        this.insights.push(insight);
        this.totalGenerated++;
        this.insightsToday.set(userId, todayCount + 1);

        if (this.onInsightGenerated) {
          this.onInsightGenerated(insight);
        }
      }
    }

    return generatedInsights;
  }

  /**
   * Detect patterns in metric series
   */
  private detectPatterns(series: MetricSeries): InsightPattern[] {
    const patterns: InsightPattern[] = [];
    const dataPoints = series.dataPoints;

    if (dataPoints.length < 2) return patterns;

    // Check for significant changes
    const changePercent = series.changePercent || 0;
    if (Math.abs(changePercent) > 20) {
      patterns.push(changePercent > 0
        ? InsightPattern.SIGNIFICANT_INCREASE
        : InsightPattern.SIGNIFICANT_DECREASE
      );
    }

    // Check for trend reversal
    if (series.trend) {
      const firstHalf = dataPoints.slice(0, Math.floor(dataPoints.length / 2));
      const secondHalf = dataPoints.slice(Math.floor(dataPoints.length / 2));

      const firstTrend = this.calculateLocalTrend(firstHalf);
      const secondTrend = this.calculateLocalTrend(secondHalf);

      if (firstTrend && secondTrend && firstTrend !== secondTrend) {
        patterns.push(InsightPattern.TREND_REVERSAL);
      }
    }

    // Check for anomalies
    if (this.detectAnomalies(dataPoints)) {
      patterns.push(InsightPattern.ANOMALY_DETECTED);
    }

    // Check for consistent patterns
    if (series.trend === 'stable' && dataPoints.length > 10) {
      patterns.push(InsightPattern.CONSISTENT_PATTERN);
    }

    return patterns;
  }

  /**
   * Calculate local trend
   */
  private calculateLocalTrend(dataPoints: Array<{ value: number }>): 'up' | 'down' | 'stable' | null {
    if (dataPoints.length < 2) return null;

    const first = dataPoints[0].value;
    const last = dataPoints[dataPoints.length - 1].value;
    const change = ((last - first) / first) * 100;

    if (Math.abs(change) < 5) return 'stable';
    return change > 0 ? 'up' : 'down';
  }

  /**
   * Detect anomalies in data
   */
  private detectAnomalies(dataPoints: Array<{ value: number }>): boolean {
    if (dataPoints.length < 5) return false;

    const values = dataPoints.map(dp => dp.value);
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    const stdDev = Math.sqrt(
      values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length
    );

    // Check for values more than 2 standard deviations from mean
    for (const value of values) {
      if (Math.abs(value - mean) > 2 * stdDev) {
        return true;
      }
    }

    return false;
  }

  /**
   * Generate insight from pattern
   */
  private generateInsight(
    series: MetricSeries,
    pattern: InsightPattern,
    userId: string
  ): InsightSummary | null {
    const { title, description, category, impactLevel, actions } = this.generateInsightContent(series, pattern);

    return {
      id: `insight-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      title,
      description,
      category,
      domain: this.getDomainFromMetric(series.metricId),
      confidence: this.calculateConfidence(series, pattern),
      impactLevel,
      actions,
      supportingMetrics: [{
        metricId: series.metricId,
        value: series.aggregatedValue || 0,
        change: series.changePercent || 0
      }],
      generatedAt: new Date(),
      acknowledged: false
    };
  }

  /**
   * Generate insight content based on pattern
   */
  private generateInsightContent(
    series: MetricSeries,
    pattern: InsightPattern
  ): { title: string; description: string; category: string; impactLevel: 'low' | 'medium' | 'high' | 'critical'; actions: string[] } {
    const changePercent = series.changePercent || 0;

    switch (pattern) {
      case InsightPattern.SIGNIFICANT_INCREASE:
        return {
          title: `${series.metricName} Increased Significantly`,
          description: `${series.metricName} has increased by ${changePercent.toFixed(1)}% over the analyzed period.`,
          category: 'trend',
          impactLevel: Math.abs(changePercent) > 50 ? 'high' : 'medium',
          actions: ['Review contributing factors', 'Consider adjusting targets']
        };

      case InsightPattern.SIGNIFICANT_DECREASE:
        return {
          title: `${series.metricName} Decreased Significantly`,
          description: `${series.metricName} has decreased by ${Math.abs(changePercent).toFixed(1)}% over the analyzed period.`,
          category: 'trend',
          impactLevel: Math.abs(changePercent) > 50 ? 'high' : 'medium',
          actions: ['Investigate root causes', 'Implement corrective measures']
        };

      case InsightPattern.ANOMALY_DETECTED:
        return {
          title: `Anomaly Detected in ${series.metricName}`,
          description: `Unusual patterns detected in ${series.metricName} data that deviate from normal behavior.`,
          category: 'anomaly',
          impactLevel: 'high',
          actions: ['Review data for errors', 'Investigate unusual events']
        };

      case InsightPattern.TREND_REVERSAL:
        return {
          title: `Trend Reversal in ${series.metricName}`,
          description: `${series.metricName} has shown a reversal in its previous trend direction.`,
          category: 'trend',
          impactLevel: 'medium',
          actions: ['Analyze reversal triggers', 'Update forecasts']
        };

      case InsightPattern.CONSISTENT_PATTERN:
        return {
          title: `Consistent Pattern in ${series.metricName}`,
          description: `${series.metricName} has maintained a stable pattern over the analyzed period.`,
          category: 'pattern',
          impactLevel: 'low',
          actions: ['Use as baseline for future comparisons']
        };

      default:
        return {
          title: `Insight for ${series.metricName}`,
          description: `New pattern detected in ${series.metricName}.`,
          category: 'general',
          impactLevel: 'low',
          actions: ['Review details']
        };
    }
  }

  /**
   * Calculate confidence score for insight
   */
  private calculateConfidence(series: MetricSeries, pattern: InsightPattern): number {
    let confidence = 0.5;

    // More data points = higher confidence
    if (series.dataPoints.length > 30) confidence += 0.2;
    else if (series.dataPoints.length > 10) confidence += 0.1;

    // Stronger trends = higher confidence
    if (Math.abs(series.changePercent || 0) > 30) confidence += 0.2;
    else if (Math.abs(series.changePercent || 0) > 15) confidence += 0.1;

    // Pattern-specific adjustments
    if (pattern === InsightPattern.ANOMALY_DETECTED) confidence += 0.1;
    if (pattern === InsightPattern.TREND_REVERSAL) confidence += 0.05;

    return Math.min(confidence, 1.0);
  }

  /**
   * Get domain from metric ID
   */
  private getDomainFromMetric(metricId: string): DataDomain {
    if (metricId.startsWith('health')) return DataDomain.HEALTH;
    if (metricId.startsWith('fin')) return DataDomain.FINANCIAL;
    if (metricId.startsWith('travel')) return DataDomain.TRAVEL;
    if (metricId.startsWith('news')) return DataDomain.NEWS;
    if (metricId.startsWith('calendar')) return DataDomain.CALENDAR;
    return DataDomain.SYSTEM;
  }

  /**
   * Start insight generation
   */
  private startGeneration(): void {
    this.generationInterval = setInterval(() => {
      // Reset daily counts at midnight
      this.resetDailyCounts();
    }, this.config.generationIntervalMs);
  }

  /**
   * Reset daily insight counts
   */
  private resetDailyCounts(): void {
    this.insightsToday.clear();
  }

  /**
   * Get generated insights
   * 
   * @param limit - Maximum insights to return
   * @param userId - Optional user filter
   */
  getInsights(limit: number = 50, userId?: string): InsightSummary[] {
    let filtered = this.insights;
    if (userId) {
      // In a real implementation, insights would have userId
      filtered = this.insights;
    }
    return filtered.slice(-limit).reverse();
  }

  /**
   * Acknowledge an insight
   * 
   * @param insightId - Insight ID
   */
  acknowledgeInsight(insightId: string): boolean {
    const insight = this.insights.find(i => i.id === insightId);
    if (insight) {
      insight.acknowledged = true;
      return true;
    }
    return false;
  }

  /**
   * Get summarizer statistics
   */
  getStats(): {
    totalInsights: number;
    totalGenerated: number;
    isRunning: boolean;
  } {
    return {
      totalInsights: this.insights.length,
      totalGenerated: this.totalGenerated,
      isRunning: this.isRunning
    };
  }

  /**
   * Set insight callback
   */
  setOnInsightGenerated(callback: (insight: InsightSummary) => void): void {
    this.onInsightGenerated = callback;
  }
}

/**
 * Factory function to create an insights summarizer
 * 
 * @param config - Summarizer configuration
 * @param logger - Optional logger
 * @returns Insights summarizer instance
 */
export function createInsightsSummarizer(config?: Partial<InsightsConfig>, logger?: ServiceLogger): InsightsSummarizer {
  return new InsightsSummarizer(config, logger);
}

export default InsightsSummarizer;
