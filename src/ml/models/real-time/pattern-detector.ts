/**
 * Casper Real-Time Intelligence System - Pattern Detector
 * 
 * Detects patterns in real-time data streams including spikes, drops,
 * anomalies, recurring patterns, and threshold breaches.
 * 
 * @module @casper/ml/models/real-time/pattern-detector
 */

import {
  RealTimeEvent,
  DetectedPattern,
  PatternMetric,
  PatternType,
  RealTimeModelConfig,
  DEFAULT_REAL_TIME_CONFIG
} from './types';

import { DataDomain } from '../../../pipeline/types';
import { getLogger } from '../../../bot/utils/logger';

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
 * Metric history for pattern detection
 */
interface MetricHistory {
  userId: string;
  domain: DataDomain;
  metricName: string;
  values: { value: number; timestamp: Date }[];
}

/**
 * Real-Time Pattern Detector
 * 
 * Detects patterns in real-time data streams using statistical methods
 * and machine learning techniques.
 */
export class PatternDetector {
  private readonly config: RealTimeModelConfig;
  private readonly logger: ServiceLogger;
  private readonly metricHistories: Map<string, MetricHistory> = new Map();
  private readonly detectedPatterns: Map<string, DetectedPattern> = new Map();

  /**
   * Create a new pattern detector
   * 
   * @param config - Model configuration
   * @param logger - Optional logger
   */
  constructor(
    config?: Partial<RealTimeModelConfig>,
    logger?: ServiceLogger
  ) {
    this.config = { ...DEFAULT_REAL_TIME_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Process an event and detect patterns
   * 
   * @param event - Event to process
   * @returns Detected patterns (if any)
   */
  processEvent(event: RealTimeEvent): DetectedPattern[] {
    if (!this.config.patternDetector.enabled) {
      return [];
    }

    const detectedPatterns: DetectedPattern[] = [];

    // Extract numeric metrics from event data
    const metrics = this.extractNumericMetrics(event);

    for (const [metricName, value] of Object.entries(metrics)) {
      // Update history
      const history = this.getOrCreateHistory(event.userId, event.domain, metricName);
      history.values.push({ value, timestamp: event.timestamp });

      // Trim history to detection window
      const windowMs = this.config.patternDetector.detectionWindowMs;
      const cutoff = new Date(Date.now() - windowMs);
      history.values = history.values.filter(v => v.timestamp >= cutoff);

      // Check if we have enough data
      if (history.values.length < this.config.patternDetector.minDataPoints) {
        continue;
      }

      // Detect patterns
      const patterns = this.detectPatterns(event.userId, event.domain, metricName, history, value);
      detectedPatterns.push(...patterns);
    }

    // Store detected patterns
    for (const pattern of detectedPatterns) {
      this.detectedPatterns.set(pattern.id, pattern);
    }

    return detectedPatterns;
  }

  /**
   * Get detected patterns for a user
   * 
   * @param userId - User identifier
   * @param includeInactive - Include inactive patterns
   * @returns Array of detected patterns
   */
  getDetectedPatterns(userId: string, includeInactive: boolean = false): DetectedPattern[] {
    return Array.from(this.detectedPatterns.values())
      .filter(p => p.userId === userId && (includeInactive || p.isActive));
  }

  /**
   * Extract numeric metrics from event data
   */
  private extractNumericMetrics(event: RealTimeEvent): Record<string, number> {
    const metrics: Record<string, number> = {};
    const data = event.data as Record<string, unknown>;

    for (const [key, value] of Object.entries(data)) {
      if (typeof value === 'number' && !isNaN(value)) {
        metrics[key] = value;
      }
    }

    return metrics;
  }

  /**
   * Get or create metric history
   */
  private getOrCreateHistory(
    userId: string,
    domain: DataDomain,
    metricName: string
  ): MetricHistory {
    const key = `${userId}:${domain}:${metricName}`;
    let history = this.metricHistories.get(key);

    if (!history) {
      history = {
        userId,
        domain,
        metricName,
        values: []
      };
      this.metricHistories.set(key, history);
    }

    return history;
  }

  /**
   * Detect patterns in metric history
   */
  private detectPatterns(
    userId: string,
    domain: DataDomain,
    metricName: string,
    history: MetricHistory,
    currentValue: number
  ): DetectedPattern[] {
    const patterns: DetectedPattern[] = [];
    const values = history.values.map(v => v.value);

    // Calculate statistics
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const stdDev = Math.sqrt(values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / values.length);

    // Detect spike
    if (this.config.patternDetector.patternTypes.includes(PatternType.SPIKE)) {
      const spike = this.detectSpike(userId, domain, metricName, currentValue, mean, stdDev, history);
      if (spike) patterns.push(spike);
    }

    // Detect drop
    if (this.config.patternDetector.patternTypes.includes(PatternType.DROP)) {
      const drop = this.detectDrop(userId, domain, metricName, currentValue, mean, stdDev, history);
      if (drop) patterns.push(drop);
    }

    // Detect anomaly
    if (this.config.patternDetector.patternTypes.includes(PatternType.ANOMALY)) {
      const anomaly = this.detectAnomaly(userId, domain, metricName, currentValue, mean, stdDev, history);
      if (anomaly) patterns.push(anomaly);
    }

    // Detect trend change
    if (this.config.patternDetector.patternTypes.includes(PatternType.TREND_CHANGE)) {
      const trendChange = this.detectTrendChange(userId, domain, metricName, history);
      if (trendChange) patterns.push(trendChange);
    }

    return patterns;
  }

  /**
   * Detect spike pattern
   */
  private detectSpike(
    userId: string,
    domain: DataDomain,
    metricName: string,
    currentValue: number,
    mean: number,
    stdDev: number,
    history: MetricHistory
  ): DetectedPattern | null {
    if (stdDev === 0) return null;

    const zScore = (currentValue - mean) / stdDev;
    const sensitivity = 2 + (1 - this.config.patternDetector.anomalySensitivity) * 2;

    if (zScore > sensitivity) {
      return this.createPattern(
        userId,
        domain,
        metricName,
        PatternType.SPIKE,
        `Spike detected in ${metricName}`,
        `Value ${currentValue.toFixed(2)} is ${zScore.toFixed(1)} standard deviations above mean (${mean.toFixed(2)})`,
        Math.min(1, zScore / 5),
        history
      );
    }

    return null;
  }

  /**
   * Detect drop pattern
   */
  private detectDrop(
    userId: string,
    domain: DataDomain,
    metricName: string,
    currentValue: number,
    mean: number,
    stdDev: number,
    history: MetricHistory
  ): DetectedPattern | null {
    if (stdDev === 0) return null;

    const zScore = (currentValue - mean) / stdDev;
    const sensitivity = 2 + (1 - this.config.patternDetector.anomalySensitivity) * 2;

    if (zScore < -sensitivity) {
      return this.createPattern(
        userId,
        domain,
        metricName,
        PatternType.DROP,
        `Drop detected in ${metricName}`,
        `Value ${currentValue.toFixed(2)} is ${Math.abs(zScore).toFixed(1)} standard deviations below mean (${mean.toFixed(2)})`,
        Math.min(1, Math.abs(zScore) / 5),
        history
      );
    }

    return null;
  }

  /**
   * Detect anomaly pattern
   */
  private detectAnomaly(
    userId: string,
    domain: DataDomain,
    metricName: string,
    currentValue: number,
    mean: number,
    stdDev: number,
    history: MetricHistory
  ): DetectedPattern | null {
    if (stdDev === 0) return null;

    const zScore = Math.abs(currentValue - mean) / stdDev;
    const sensitivity = 1.5 + (1 - this.config.patternDetector.anomalySensitivity) * 2;

    if (zScore > sensitivity) {
      return this.createPattern(
        userId,
        domain,
        metricName,
        PatternType.ANOMALY,
        `Anomaly detected in ${metricName}`,
        `Value ${currentValue.toFixed(2)} deviates significantly from expected range`,
        Math.min(1, zScore / 5),
        history
      );
    }

    return null;
  }

  /**
   * Detect trend change pattern
   */
  private detectTrendChange(
    userId: string,
    domain: DataDomain,
    metricName: string,
    history: MetricHistory
  ): DetectedPattern | null {
    const values = history.values.map(v => v.value);
    if (values.length < 10) return null;

    // Compare first half trend to second half trend
    const mid = Math.floor(values.length / 2);
    const firstHalf = values.slice(0, mid);
    const secondHalf = values.slice(mid);

    const firstTrend = this.calculateTrend(firstHalf);
    const secondTrend = this.calculateTrend(secondHalf);

    // Check for significant trend change
    if (Math.abs(secondTrend - firstTrend) > 0.3) {
      const direction = secondTrend > firstTrend ? 'upward' : 'downward';
      return this.createPattern(
        userId,
        domain,
        metricName,
        PatternType.TREND_CHANGE,
        `Trend change detected in ${metricName}`,
        `Trend shifted from ${firstTrend > 0 ? 'upward' : 'downward'} to ${direction}`,
        Math.min(1, Math.abs(secondTrend - firstTrend)),
        history
      );
    }

    return null;
  }

  /**
   * Calculate trend slope
   */
  private calculateTrend(values: number[]): number {
    const n = values.length;
    if (n < 2) return 0;

    let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
    for (let i = 0; i < n; i++) {
      sumX += i;
      sumY += values[i];
      sumXY += i * values[i];
      sumXX += i * i;
    }

    const denominator = n * sumXX - sumX * sumX;
    return denominator !== 0 ? (n * sumXY - sumX * sumY) / denominator : 0;
  }

  /**
   * Create a detected pattern
   */
  private createPattern(
    userId: string,
    domain: DataDomain,
    metricName: string,
    type: PatternType,
    name: string,
    description: string,
    confidence: number,
    history: MetricHistory
  ): DetectedPattern {
    const values = history.values.map(v => v.value);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const currentValue = values[values.length - 1];

    const now = new Date();
    return {
      id: `pattern-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId,
      type,
      domain,
      name,
      description,
      confidence: Math.max(this.config.patternDetector.minConfidence, confidence),
      strength: confidence,
      metrics: [{
        name: metricName,
        value: currentValue,
        baseline: mean,
        changePercent: mean !== 0 ? ((currentValue - mean) / mean) * 100 : 0,
        trend: currentValue > mean ? 'up' : currentValue < mean ? 'down' : 'stable'
      }],
      timeWindow: {
        start: history.values[0].timestamp,
        end: history.values[history.values.length - 1].timestamp
      },
      detectedAt: now,
      isActive: true
    };
  }
}

/**
 * Factory function to create pattern detector
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns PatternDetector instance
 */
export function createPatternDetector(
  config?: Partial<RealTimeModelConfig>,
  logger?: ServiceLogger
): PatternDetector {
  return new PatternDetector(config, logger);
}
