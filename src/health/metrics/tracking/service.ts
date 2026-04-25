/**
 * Casper Health Module - Metrics Tracking Service
 * 
 * Health metrics tracking, trend analysis, and alert system.
 * 
 * @module @casper/health/metrics/service
 */

import {
  HealthMetricDataPoint,
  HealthMetricType,
  HealthAlert,
  HealthAlertType,
  AlertSeverity,
  NormalRange,
  HealthTrend,
  TrendDirection,
  TrendDataPoint,
  ActivitySource,
  HealthError,
  HealthErrorType
} from '../../types';

/**
 * Default normal ranges for health metrics
 */
const DEFAULT_NORMAL_RANGES: NormalRange[] = [
  {
    metricType: HealthMetricType.HEART_RATE,
    unit: 'bpm',
    min: 60,
    max: 100
  },
  {
    metricType: HealthMetricType.RESTING_HEART_RATE,
    unit: 'bpm',
    min: 40,
    max: 80
  },
  {
    metricType: HealthMetricType.BLOOD_OXYGEN,
    unit: '%',
    min: 95,
    max: 100
  },
  {
    metricType: HealthMetricType.BODY_TEMPERATURE,
    unit: '°C',
    min: 36.1,
    max: 37.2
  },
  {
    metricType: HealthMetricType.RESPIRATORY_RATE,
    unit: 'breaths/min',
    min: 12,
    max: 20
  },
  {
    metricType: HealthMetricType.BLOOD_GLUCOSE,
    unit: 'mg/dL',
    min: 70,
    max: 100
  },
  {
    metricType: HealthMetricType.WEIGHT,
    unit: 'kg',
    min: 40,
    max: 200
  },
  {
    metricType: HealthMetricType.BMI,
    unit: 'kg/m²',
    min: 18.5,
    max: 24.9
  },
  {
    metricType: HealthMetricType.BODY_FAT,
    unit: '%',
    min: 6,
    max: 24,
    genderRanges: [
      { gender: 'male', min: 6, max: 24 },
      { gender: 'female', min: 14, max: 31 }
    ]
  }
];

/**
 * Metrics tracking service
 */
export class MetricsTrackingService {
  /** Metric data points by user */
  private dataPoints: Map<string, HealthMetricDataPoint[]> = new Map();
  
  /** Health alerts by user */
  private alerts: Map<string, HealthAlert[]> = new Map();
  
  /** Normal ranges */
  private normalRanges: NormalRange[] = [...DEFAULT_NORMAL_RANGES];
  
  /** Logger */
  private logger?: (message: string, context?: Record<string, unknown>) => void;
  
  /**
   * Constructor
   * @param logger - Optional logger
   */
  constructor(logger?: (message: string, context?: Record<string, unknown>) => void) {
    this.logger = logger;
  }
  
  /**
   * Log a health metric
   * @param userId - User ID
   * @param metricType - Metric type
   * @param value - Metric value
   * @param unit - Unit of measurement
   * @param source - Data source
   * @param secondaryValue - Optional secondary value
   * @param notes - Optional notes
   * @returns Created data point
   */
  async logMetric(
    userId: string,
    metricType: HealthMetricType,
    value: number,
    unit: string,
    source: ActivitySource | 'manual' = 'manual',
    secondaryValue?: number,
    notes?: string
  ): Promise<HealthMetricDataPoint> {
    const dataPoint: HealthMetricDataPoint = {
      id: this.generateId(),
      userId,
      metricType,
      value,
      secondaryValue,
      unit,
      source,
      timestamp: new Date(),
      notes,
      createdAt: new Date()
    };
    
    // Store data point
    if (!this.dataPoints.has(userId)) {
      this.dataPoints.set(userId, []);
    }
    this.dataPoints.get(userId)!.push(dataPoint);
    
    // Check for alerts
    const alerts = this.checkForAlerts(userId, dataPoint);
    for (const alert of alerts) {
      if (!this.alerts.has(userId)) {
        this.alerts.set(userId, []);
      }
      this.alerts.get(userId)!.push(alert);
    }
    
    this.log('Metric logged', { userId, metricType, value, alerts: alerts.length });
    
    return dataPoint;
  }
  
  /**
   * Get metric history for a user
   * @param userId - User ID
   * @param metricType - Metric type
   * @param startDate - Start date
   * @param endDate - End date
   * @returns Metric data points
   */
  getMetricHistory(
    userId: string,
    metricType: HealthMetricType,
    startDate: Date,
    endDate: Date
  ): HealthMetricDataPoint[] {
    const points = this.dataPoints.get(userId) || [];
    
    return points
      .filter(p => 
        p.metricType === metricType &&
        p.timestamp >= startDate &&
        p.timestamp <= endDate
      )
      .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  }
  
  /**
   * Get latest metric value
   * @param userId - User ID
   * @param metricType - Metric type
   * @returns Latest data point or null
   */
  getLatestMetric(userId: string, metricType: HealthMetricType): HealthMetricDataPoint | null {
    const points = this.dataPoints.get(userId) || [];
    const metricPoints = points
      .filter(p => p.metricType === metricType)
      .map((p, _i, arr) => ({ p, idx: points.indexOf(p) }))
      .sort((a, b) => {
        const timeDiff = b.p.timestamp.getTime() - a.p.timestamp.getTime();
        return timeDiff !== 0 ? timeDiff : b.idx - a.idx;
      });

    return metricPoints[0]?.p || null;
  }
  
  /**
   * Check for alerts based on metric value
   * @param userId - User ID
   * @param dataPoint - New data point
   * @returns Array of alerts
   */
  checkForAlerts(userId: string, dataPoint: HealthMetricDataPoint): HealthAlert[] {
    const alerts: HealthAlert[] = [];
    const range = this.normalRanges.find(r => r.metricType === dataPoint.metricType);
    
    if (!range) return alerts;
    
    // Check if value is outside normal range
    if (dataPoint.value > range.max) {
      alerts.push({
        id: this.generateId(),
        userId,
        type: HealthAlertType.ABOVE_RANGE,
        severity: this.calculateSeverity(dataPoint.value, range.max, range.min),
        metricType: dataPoint.metricType,
        message: `${dataPoint.metricType} above normal range`,
        description: `Value ${dataPoint.value} ${dataPoint.unit} exceeds normal maximum of ${range.max}`,
        currentValue: dataPoint.value,
        normalRangeMin: range.min,
        normalRangeMax: range.max,
        acknowledged: false,
        resolved: false,
        createdAt: new Date()
      });
    } else if (dataPoint.value < range.min) {
      alerts.push({
        id: this.generateId(),
        userId,
        type: HealthAlertType.BELOW_RANGE,
        severity: this.calculateSeverity(range.min, dataPoint.value, range.max),
        metricType: dataPoint.metricType,
        message: `${dataPoint.metricType} below normal range`,
        description: `Value ${dataPoint.value} ${dataPoint.unit} is below normal minimum of ${range.min}`,
        currentValue: dataPoint.value,
        normalRangeMin: range.min,
        normalRangeMax: range.max,
        acknowledged: false,
        resolved: false,
        createdAt: new Date()
      });
    }
    
    // Check for sudden changes
    const history = this.getMetricHistory(
      userId,
      dataPoint.metricType,
      new Date(Date.now() - 24 * 60 * 60 * 1000),
      new Date()
    );
    
    if (history.length >= 2) {
      const previous = history[history.length - 2];
      const changePercent = Math.abs((dataPoint.value - previous.value) / previous.value) * 100;
      
      if (changePercent > 20) {
        alerts.push({
          id: this.generateId(),
          userId,
          type: HealthAlertType.SUDDEN_CHANGE,
          severity: AlertSeverity.WARNING,
          metricType: dataPoint.metricType,
          message: `Sudden change in ${dataPoint.metricType}`,
          description: `Value changed by ${changePercent.toFixed(1)}% from previous reading`,
          currentValue: dataPoint.value,
          acknowledged: false,
          resolved: false,
          createdAt: new Date()
        });
      }
    }
    
    return alerts;
  }
  
  /**
   * Get alerts for a user
   * @param userId - User ID
   * @param includeResolved - Include resolved alerts
   * @returns Array of alerts
   */
  getAlerts(userId: string, includeResolved: boolean = false): HealthAlert[] {
    const alerts = this.alerts.get(userId) || [];
    
    if (includeResolved) return alerts;
    
    return alerts.filter(a => !a.resolved);
  }
  
  /**
   * Acknowledge an alert
   * @param userId - User ID
   * @param alertId - Alert ID
   */
  acknowledgeAlert(userId: string, alertId: string): void {
    const alerts = this.alerts.get(userId) || [];
    const alert = alerts.find(a => a.id === alertId);
    
    if (alert) {
      alert.acknowledged = true;
      alert.acknowledgedAt = new Date();
    }
  }
  
  /**
   * Resolve an alert
   * @param userId - User ID
   * @param alertId - Alert ID
   */
  resolveAlert(userId: string, alertId: string): void {
    const alerts = this.alerts.get(userId) || [];
    const alert = alerts.find(a => a.id === alertId);
    
    if (alert) {
      alert.resolved = true;
      alert.resolvedAt = new Date();
    }
  }
  
  /**
   * Calculate health trend for a metric
   * @param userId - User ID
   * @param metricType - Metric type
   * @param startDate - Start date
   * @param endDate - End date
   * @returns Health trend
   */
  calculateTrend(
    userId: string,
    metricType: HealthMetricType,
    startDate: Date,
    endDate: Date
  ): HealthTrend | null {
    const history = this.getMetricHistory(userId, metricType, startDate, endDate);
    
    if (history.length < 2) return null;
    
    const values = history.map(h => h.value);
    const average = values.reduce((a, b) => a + b, 0) / values.length;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const stdDev = this.calculateStdDev(values, average);
    
    // Calculate trend direction using linear regression
    const direction = this.calculateTrendDirection(values);
    const strength = this.calculateTrendStrength(values, direction);
    
    // Generate trend line
    const trendLine: TrendDataPoint[] = history.map((h, i) => ({
      timestamp: h.timestamp,
      value: h.value,
      predicted: average + (direction === 'increasing' ? 1 : direction === 'decreasing' ? -1 : 0) * stdDev * (i / values.length)
    }));
    
    return {
      userId,
      metricType,
      startDate,
      endDate,
      direction,
      strength,
      average,
      min,
      max,
      stdDev,
      dataPoints: history.length,
      trendLine,
      generatedAt: new Date()
    };
  }
  
  /**
   * Calculate standard deviation
   */
  private calculateStdDev(values: number[], mean: number): number {
    const squaredDiffs = values.map(v => Math.pow(v - mean, 2));
    return Math.sqrt(squaredDiffs.reduce((a, b) => a + b, 0) / values.length);
  }
  
  /**
   * Calculate trend direction
   */
  private calculateTrendDirection(values: number[]): TrendDirection {
    if (values.length < 2) return TrendDirection.STABLE;
    
    let increases = 0;
    let decreases = 0;
    
    for (let i = 1; i < values.length; i++) {
      if (values[i] > values[i - 1]) increases++;
      else if (values[i] < values[i - 1]) decreases++;
    }
    
    const total = increases + decreases;
    if (total === 0) return TrendDirection.STABLE;
    
    const increaseRatio = increases / total;
    
    if (increaseRatio > 0.7) return TrendDirection.INCREASING;
    if (increaseRatio < 0.3) return TrendDirection.DECREASING;
    
    // Check for volatility
    const stdDev = this.calculateStdDev(values, values.reduce((a, b) => a + b, 0) / values.length);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const cv = stdDev / mean; // Coefficient of variation
    
    if (cv > 0.2) return TrendDirection.VOLATILE;
    
    return TrendDirection.STABLE;
  }
  
  /**
   * Calculate trend strength
   */
  private calculateTrendStrength(values: number[], direction: TrendDirection): number {
    if (direction === TrendDirection.STABLE || direction === TrendDirection.VOLATILE) {
      return 0;
    }
    
    if (values.length < 2) return 0;
    
    let consistent = 0;
    const isIncreasing = direction === TrendDirection.INCREASING;
    
    for (let i = 1; i < values.length; i++) {
      if (isIncreasing && values[i] >= values[i - 1]) consistent++;
      if (!isIncreasing && values[i] <= values[i - 1]) consistent++;
    }
    
    return consistent / (values.length - 1);
  }
  
  /**
   * Calculate alert severity
   */
  private calculateSeverity(value: number, threshold: number, normalValue: number): AlertSeverity {
    const deviation = Math.abs(value - threshold) / Math.abs(threshold - normalValue);
    
    if (deviation > 0.5) return AlertSeverity.CRITICAL;
    if (deviation > 0.25) return AlertSeverity.WARNING;
    return AlertSeverity.INFO;
  }
  
  /**
   * Generate unique ID
   */
  private generateId(): string {
    return `met_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
  
  /**
   * Log a message
   */
  private log(message: string, context?: Record<string, unknown>): void {
    if (this.logger) {
      this.logger(`[Metrics] ${message}`, context);
    }
  }
}
