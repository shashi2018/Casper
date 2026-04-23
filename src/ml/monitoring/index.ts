/**
 * Casper Vertex AI ML Infrastructure - Monitoring
 *
 * Implementation of model monitoring for data drift, performance degradation,
 * alert systems, and automated retraining triggers.
 *
 * @module @casper/ml/monitoring
 */

import {
  ModelType,
  ModelMonitoringConfig,
  DataDriftConfig,
  PerformanceMonitoringConfig,
  ModelMonitoringAlert,
  AlertType,
  AlertSeverity,
  AlertChannel,
  MetricType,
  VertexAIConfig,
  TrainingMetrics,
  PerformanceThreshold
} from '../types';

/**
 * Data drift detection result
 */
export interface DriftDetectionResult {
  /** Model type */
  modelType: ModelType;
  /** Detection timestamp */
  detectedAt: Date;
  /** Overall drift score */
  driftScore: number;
  /** Whether drift exceeds threshold */
  isDrifting: boolean;
  /** Per-feature drift scores */
  featureDriftScores: Record<string, number>;
  /** Sample size used for detection */
  sampleSize: number;
  /** Baseline dataset URI */
  baselineDatasetUri: string;
  /** Current dataset URI */
  currentDatasetUri: string;
}

/**
 * Data drift detector interface
 */
export interface DataDriftDetector {
  /** Initialize the detector */
  initialize(): Promise<void>;
  /** Detect data drift for a model type */
  detectDrift(modelType: ModelType): Promise<DriftDetectionResult>;
  /** Get drift history for a model type */
  getDriftHistory(modelType: ModelType, limit?: number): Promise<DriftDetectionResult[]>;
  /** Close the detector */
  close(): Promise<void>;
}

/**
 * Performance degradation detail
 */
export interface DegradationDetail {
  /** Metric name */
  metricName: string;
  /** Current value */
  currentValue: number;
  /** Baseline value */
  baselineValue: number;
  /** Degradation percentage */
  degradationPercentage: number;
  /** Threshold that was breached */
  threshold: number;
}

/**
 * Performance check result
 */
export interface PerformanceCheckResult {
  /** Model ID */
  modelId: string;
  /** Check timestamp */
  checkedAt: Date;
  /** Current metrics */
  currentMetrics: TrainingMetrics;
  /** Baseline metrics */
  baselineMetrics: TrainingMetrics;
  /** Whether performance has degraded */
  isDegraded: boolean;
  /** Degradation details */
  degradationDetails: DegradationDetail[];
}

/**
 * Performance monitor interface
 */
export interface PerformanceMonitor {
  /** Initialize the monitor */
  initialize(): Promise<void>;
  /** Get current performance metrics for a model */
  getPerformanceMetrics(modelId: string): Promise<TrainingMetrics | null>;
  /** Check if model performance has degraded */
  checkPerformanceDegradation(modelId: string): Promise<PerformanceCheckResult>;
  /** Close the monitor */
  close(): Promise<void>;
}
import { DEFAULT_MONITORING_CONFIGS } from '../config';
import { getLogger } from '../../bot/utils/logger';
const _logger = getLogger();

/**
 * Logger interface for monitoring operations
 */
export interface MonitoringLogger {
  info(message: string, metadata?: Record<string, unknown>): void;
  warn(message: string, metadata?: Record<string, unknown>): void;
  error(message: string, metadata?: Record<string, unknown>): void;
  debug(message: string, metadata?: Record<string, unknown>): void;
}

/**
 * Alert handler interface
 */
export interface AlertHandler {
  /** Send an alert */
  sendAlert(alert: ModelMonitoringAlert): Promise<void>;
  /** Acknowledge an alert */
  acknowledgeAlert(alertId: string, acknowledgedBy: string): Promise<void>;
  /** Resolve an alert */
  resolveAlert(alertId: string, resolutionNotes: string): Promise<void>;
  /** List active alerts */
  listActiveAlerts(modelType?: ModelType): Promise<ModelMonitoringAlert[]>;
}

/**
 * Model monitoring service interface
 */
export interface ModelMonitoringService {
  /** Initialize the monitoring service */
  initialize(): Promise<void>;
  
  /** Configure monitoring for a model type */
  configureMonitoring(
    modelType: ModelType,
    config: Partial<ModelMonitoringConfig>
  ): Promise<void>;
  
  /** Get monitoring configuration */
  getMonitoringConfig(modelType: ModelType): Promise<ModelMonitoringConfig | null>;
  
  /** Start monitoring for all configured models */
  startMonitoring(): Promise<void>;
  
  /** Stop monitoring */
  stopMonitoring(): Promise<void>;
  
  /** Get current monitoring status */
  getMonitoringStatus(): Promise<MonitoringStatus>;
  
  /** Get alerts */
  getAlerts(modelType?: ModelType, limit?: number): Promise<ModelMonitoringAlert[]>;
  
  /** Acknowledge an alert */
  acknowledgeAlert(alertId: string, acknowledgedBy: string): Promise<void>;
  
  /** Close the service */
  close(): Promise<void>;
}

/**
 * Monitoring status
 */
export interface MonitoringStatus {
  /** Is monitoring running */
  isRunning: boolean;
  /** Per-model monitoring status */
  modelStatuses: Record<ModelType, ModelMonitoringStatus>;
  /** Active alert count */
  activeAlertCount: number;
  /** Last check timestamp */
  lastCheckAt: Date;
}

/**
 * Per-model monitoring status
 */
export interface ModelMonitoringStatus {
  /** Is monitoring enabled */
  enabled: boolean;
  /** Last drift check */
  lastDriftCheck?: Date;
  /** Last performance check */
  lastPerformanceCheck?: Date;
  /** Current drift score */
  currentDriftScore?: number;
  /** Current performance metrics */
  currentMetrics?: TrainingMetrics;
  /** Alert count */
  alertCount: number;
}

/**
 * Create default logger
 */
function createDefaultLogger(): MonitoringLogger {
  return {
    info: (message: string, metadata?: Record<string, unknown>) => {
      _logger.info(`[Monitoring INFO] ${message}`, metadata || '');
    },
    warn: (message: string, metadata?: Record<string, unknown>) => {
      _logger.warn(`[Monitoring WARN] ${message}`, metadata || '');
    },
    error: (message: string, metadata?: Record<string, unknown>) => {
      _logger.error(`[Monitoring ERROR] ${message}`, metadata || '');
    },
    debug: (message: string, metadata?: Record<string, unknown>) => {
      _logger.debug(`[Monitoring DEBUG] ${message}`, metadata || '');
    }
  };
}

/**
 * Create model monitoring service
 */
export function createModelMonitoringService(
  config: VertexAIConfig,
  driftDetector: DataDriftDetector,
  performanceMonitor: PerformanceMonitor,
  alertHandler: AlertHandler,
  logger?: MonitoringLogger
): ModelMonitoringService {
  const log = logger || createDefaultLogger();
  const monitoringConfigs = new Map<ModelType, ModelMonitoringConfig>();
  const alerts: ModelMonitoringAlert[] = [];
  let isRunning = false;
  let monitoringInterval: ReturnType<typeof setInterval> | null = null;
  let initialized = false;

  return {
    async initialize(): Promise<void> {
      log.info('Initializing Model Monitoring Service', {
        projectId: config.projectId,
        region: config.region
      });

      await driftDetector.initialize();
      await performanceMonitor.initialize();

      // Load default configs
      for (const [modelType, defaultConfig] of Object.entries(DEFAULT_MONITORING_CONFIGS)) {
        monitoringConfigs.set(modelType as ModelType, {
          enabled: true,
          monitoringIntervalSeconds: 3600,
          ...defaultConfig
        } as ModelMonitoringConfig);
      }

      initialized = true;
    },

    async configureMonitoring(
      modelType: ModelType,
      configOverrides: Partial<ModelMonitoringConfig>
    ): Promise<void> {
      if (!initialized) {
        throw new Error('Model Monitoring Service not initialized');
      }

      const existingConfig = monitoringConfigs.get(modelType);
      const newConfig: ModelMonitoringConfig = {
        enabled: true,
        monitoringIntervalSeconds: 3600,
        ...existingConfig,
        ...configOverrides
      };

      monitoringConfigs.set(modelType, newConfig);
      log.info('Configured monitoring', { modelType });
    },

    async getMonitoringConfig(modelType: ModelType): Promise<ModelMonitoringConfig | null> {
      if (!initialized) {
        throw new Error('Model Monitoring Service not initialized');
      }
      return monitoringConfigs.get(modelType) || null;
    },

    async startMonitoring(): Promise<void> {
      if (!initialized) {
        throw new Error('Model Monitoring Service not initialized');
      }

      if (isRunning) {
        log.warn('Monitoring is already running');
        return;
      }

      isRunning = true;
      log.info('Starting model monitoring');

      // Run initial checks
      await runAllChecks();

      // Set up periodic checks
      monitoringInterval = setInterval(async () => {
        try {
          await runAllChecks();
        } catch (error) {
          log.error('Error in monitoring loop', { error });
        }
      }, 60000); // Check every minute
    },

    async stopMonitoring(): Promise<void> {
      if (monitoringInterval) {
        clearInterval(monitoringInterval);
        monitoringInterval = null;
      }
      isRunning = false;
      log.info('Stopped model monitoring');
    },

    async getMonitoringStatus(): Promise<MonitoringStatus> {
      if (!initialized) {
        throw new Error('Model Monitoring Service not initialized');
      }

      const modelStatuses: Record<ModelType, ModelMonitoringStatus> = {} as Record<ModelType, ModelMonitoringStatus>;

      for (const modelType of Object.values(ModelType)) {
        const monitorConfig = monitoringConfigs.get(modelType);
        modelStatuses[modelType] = {
          enabled: monitorConfig?.enabled || false,
          alertCount: alerts.filter(a => 
            a.type !== AlertType.CUSTOM && 
            !a.acknowledged
          ).length
        };
      }

      return {
        isRunning,
        modelStatuses,
        activeAlertCount: alerts.filter(a => !a.acknowledged).length,
        lastCheckAt: new Date()
      };
    },

    async getAlerts(modelType?: ModelType, limit: number = 50): Promise<ModelMonitoringAlert[]> {
      if (!initialized) {
        throw new Error('Model Monitoring Service not initialized');
      }

      let filteredAlerts = alerts;
      if (modelType) {
        filteredAlerts = filteredAlerts.filter(a => 
          a.modelId.includes(modelType)
        );
      }

      return filteredAlerts
        .sort((a, b) => b.triggeredAt.getTime() - a.triggeredAt.getTime())
        .slice(0, limit);
    },

    async acknowledgeAlert(alertId: string, acknowledgedBy: string): Promise<void> {
      if (!initialized) {
        throw new Error('Model Monitoring Service not initialized');
      }

      const alert = alerts.find(a => a.id === alertId);
      if (!alert) {
        throw new Error(`Alert ${alertId} not found`);
      }

      alert.acknowledged = true;
      alert.acknowledgedBy = acknowledgedBy;
      alert.acknowledgedAt = new Date();

      await alertHandler.acknowledgeAlert(alertId, acknowledgedBy);
      log.info('Acknowledged alert', { alertId, acknowledgedBy });
    },

    async close(): Promise<void> {
      await this.stopMonitoring();
      await driftDetector.close();
      await performanceMonitor.close();
      log.info('Closed Model Monitoring Service');
      initialized = false;
    }
  };

  /**
   * Run all monitoring checks
   */
  async function runAllChecks(): Promise<void> {
    for (const [modelType, monitorConfig] of monitoringConfigs.entries()) {
      if (!monitorConfig.enabled) {
        continue;
      }

      try {
        // Run drift detection
        if (monitorConfig.dataDriftConfig?.enabled) {
          await runDriftCheck(modelType, monitorConfig.dataDriftConfig);
        }

        // Run performance check
        if (monitorConfig.performanceConfig?.enabled) {
          await runPerformanceCheck(modelType, monitorConfig.performanceConfig);
        }
      } catch (error) {
        log.error('Error running monitoring checks', {
          modelType,
          error
        });
      }
    }
  }

  /**
   * Run drift check for a model type
   */
  async function runDriftCheck(
    modelType: ModelType,
    driftConfig: DataDriftConfig
  ): Promise<void> {
    const result = await driftDetector.detectDrift(modelType);

    if (result.isDrifting && result.driftScore > driftConfig.threshold) {
      const alert: ModelMonitoringAlert = {
        id: `alert-drift-${Date.now()}`,
        type: AlertType.DATA_DRIFT,
        severity: AlertSeverity.WARNING,
        message: `Data drift detected for ${modelType} (score: ${result.driftScore.toFixed(3)})`,
        details: {
          driftScore: result.driftScore,
          threshold: driftConfig.threshold,
          featureDriftScores: result.featureDriftScores
        },
        modelId: `model-${modelType}`,
        triggeredAt: new Date(),
        acknowledged: false
      };

      alerts.push(alert);
      await alertHandler.sendAlert(alert);
      log.warn('Data drift alert triggered', {
        modelType,
        driftScore: result.driftScore
      });
    }
  }

  /**
   * Run performance check for a model type
   */
  async function runPerformanceCheck(
    modelType: ModelType,
    perfConfig: PerformanceMonitoringConfig
  ): Promise<void> {
    const modelId = `model-${modelType}`;
    const result = await performanceMonitor.checkPerformanceDegradation(modelId);

    if (result.isDegraded) {
      for (const detail of result.degradationDetails) {
        const threshold = perfConfig.thresholds[detail.metricName as MetricType];
        if (threshold) {
          const alert: ModelMonitoringAlert = {
            id: `alert-perf-${Date.now()}-${detail.metricName}`,
            type: AlertType.PERFORMANCE_DEGRADED,
            severity: threshold.alertSeverity,
            message: `Performance degradation for ${modelType}: ${detail.metricName} dropped to ${detail.currentValue.toFixed(3)}`,
            details: {
              metricName: detail.metricName,
              currentValue: detail.currentValue,
              baselineValue: detail.baselineValue,
              degradationPercentage: detail.degradationPercentage
            },
            modelId,
            triggeredAt: new Date(),
            acknowledged: false
          };

          alerts.push(alert);
          await alertHandler.sendAlert(alert);
          log.warn('Performance degradation alert triggered', {
            modelType,
            metric: detail.metricName,
            currentValue: detail.currentValue
          });
        }
      }
    }
  }
}

/**
 * Create email alert handler
 */
export function createEmailAlertHandler(
  recipients: string[],
  logger?: MonitoringLogger
): AlertHandler {
  const log = logger || createDefaultLogger();
  const sentAlerts: ModelMonitoringAlert[] = [];

  return {
    async sendAlert(alert: ModelMonitoringAlert): Promise<void> {
      log.info('Sending email alert', {
        alertId: alert.id,
        type: alert.type,
        recipients
      });

      // In production, send actual email via SendGrid, SES, etc.
      sentAlerts.push(alert);
    },

    async acknowledgeAlert(alertId: string, acknowledgedBy: string): Promise<void> {
      log.info('Acknowledging alert', { alertId, acknowledgedBy });
    },

    async resolveAlert(alertId: string, resolutionNotes: string): Promise<void> {
      log.info('Resolving alert', { alertId, resolutionNotes });
    },

    async listActiveAlerts(modelType?: ModelType): Promise<ModelMonitoringAlert[]> {
      let activeAlerts = sentAlerts.filter(a => !a.acknowledged);
      if (modelType) {
        activeAlerts = activeAlerts.filter(a => a.modelId.includes(modelType));
      }
      return activeAlerts;
    }
  };
}

/**
 * Create Pub/Sub alert handler
 */
export function createPubSubAlertHandler(
  topicName: string,
  projectId: string,
  logger?: MonitoringLogger
): AlertHandler {
  const log = logger || createDefaultLogger();
  const sentAlerts: ModelMonitoringAlert[] = [];

  return {
    async sendAlert(alert: ModelMonitoringAlert): Promise<void> {
      log.info('Publishing alert to Pub/Sub', {
        alertId: alert.id,
        topicName,
        projectId
      });

      // In production, publish to actual Pub/Sub topic
      sentAlerts.push(alert);
    },

    async acknowledgeAlert(alertId: string, acknowledgedBy: string): Promise<void> {
      log.info('Acknowledging alert', { alertId, acknowledgedBy });
    },

    async resolveAlert(alertId: string, resolutionNotes: string): Promise<void> {
      log.info('Resolving alert', { alertId, resolutionNotes });
    },

    async listActiveAlerts(modelType?: ModelType): Promise<ModelMonitoringAlert[]> {
      let activeAlerts = sentAlerts.filter(a => !a.acknowledged);
      if (modelType) {
        activeAlerts = activeAlerts.filter(a => a.modelId.includes(modelType));
      }
      return activeAlerts;
    }
  };
}

/**
 * Create Cloud Monitoring alert handler
 */
export function createCloudMonitoringAlertHandler(
  projectId: string,
  logger?: MonitoringLogger
): AlertHandler {
  const log = logger || createDefaultLogger();
  const sentAlerts: ModelMonitoringAlert[] = [];

  return {
    async sendAlert(alert: ModelMonitoringAlert): Promise<void> {
      log.info('Creating Cloud Monitoring alert', {
        alertId: alert.id,
        projectId,
        severity: alert.severity
      });

      // In production, create Cloud Monitoring alert policy
      sentAlerts.push(alert);
    },

    async acknowledgeAlert(alertId: string, acknowledgedBy: string): Promise<void> {
      log.info('Acknowledging alert', { alertId, acknowledgedBy });
    },

    async resolveAlert(alertId: string, resolutionNotes: string): Promise<void> {
      log.info('Resolving alert', { alertId, resolutionNotes });
    },

    async listActiveAlerts(modelType?: ModelType): Promise<ModelMonitoringAlert[]> {
      let activeAlerts = sentAlerts.filter(a => !a.acknowledged);
      if (modelType) {
        activeAlerts = activeAlerts.filter(a => a.modelId.includes(modelType));
      }
      return activeAlerts;
    }
  };
}

/**
 * Create composite alert handler that sends to multiple channels
 */
export function createCompositeAlertHandler(
  handlers: AlertHandler[],
  logger?: MonitoringLogger
): AlertHandler {
  const log = logger || createDefaultLogger();

  return {
    async sendAlert(alert: ModelMonitoringAlert): Promise<void> {
      log.info('Sending alert to multiple channels', {
        alertId: alert.id,
        channelCount: handlers.length
      });

      await Promise.allSettled(
        handlers.map(handler => handler.sendAlert(alert))
      );
    },

    async acknowledgeAlert(alertId: string, acknowledgedBy: string): Promise<void> {
      await Promise.allSettled(
        handlers.map(handler => handler.acknowledgeAlert(alertId, acknowledgedBy))
      );
    },

    async resolveAlert(alertId: string, resolutionNotes: string): Promise<void> {
      await Promise.allSettled(
        handlers.map(handler => handler.resolveAlert(alertId, resolutionNotes))
      );
    },

    async listActiveAlerts(modelType?: ModelType): Promise<ModelMonitoringAlert[]> {
      // Return from first handler
      if (handlers.length > 0) {
        return handlers[0].listActiveAlerts(modelType);
      }
      return [];
    }
  };
}

/**
 * Data drift detection utilities
 */
export class DataDriftDetectionUtils {
  /**
   * Compute Kolmogorov-Smirnov statistic
   */
  static computeKSStatistic(sample1: number[], sample2: number[]): number {
    const sorted1 = [...sample1].sort((a, b) => a - b);
    const sorted2 = [...sample2].sort((a, b) => a - b);

    const allValues = [...sorted1, ...sorted2].sort((a, b) => a - b);
    
    let maxDiff = 0;
    for (const value of allValues) {
      const cdf1 = sorted1.filter(v => v <= value).length / sorted1.length;
      const cdf2 = sorted2.filter(v => v <= value).length / sorted2.length;
      maxDiff = Math.max(maxDiff, Math.abs(cdf1 - cdf2));
    }

    return maxDiff;
  }

  /**
   * Compute Population Stability Index (PSI)
   */
  static computePSI(expected: number[], actual: number[], buckets: number = 10): number {
    const expectedPct = this.bucketize(expected, buckets);
    const actualPct = this.bucketize(actual, buckets);

    let psi = 0;
    for (let i = 0; i < buckets; i++) {
      const expectedVal = expectedPct[i] || 0.0001;
      const actualVal = actualPct[i] || 0.0001;
      psi += (actualVal - expectedVal) * Math.log(actualVal / expectedVal);
    }

    return psi;
  }

  /**
   * Compute Jensen-Shannon divergence
   */
  static computeJensenShannonDivergence(p: number[], q: number[]): number {
    const m = p.map((pi, i) => (pi + q[i]) / 2);
    
    const klPM = this.computeKLDivergence(p, m);
    const klQM = this.computeKLDivergence(q, m);
    
    return Math.sqrt((klPM + klQM) / 2);
  }

  /**
   * Compute KL divergence
   */
  private static computeKLDivergence(p: number[], q: number[]): number {
    let kl = 0;
    for (let i = 0; i < p.length; i++) {
      if (p[i] > 0 && q[i] > 0) {
        kl += p[i] * Math.log(p[i] / q[i]);
      }
    }
    return kl;
  }

  /**
   * Bucketize data into percentiles
   */
  private static bucketize(data: number[], buckets: number): number[] {
    if (data.length === 0) return [];
    
    const sorted = [...data].sort((a, b) => a - b);
    const bucketSize = Math.ceil(sorted.length / buckets);
    const result: number[] = [];

    for (let i = 0; i < buckets; i++) {
      const start = i * bucketSize;
      const end = Math.min(start + bucketSize, sorted.length);
      const bucket = sorted.slice(start, end);
      result.push(bucket.length / sorted.length);
    }

    return result;
  }
}

/**
 * Performance monitoring utilities
 */
export class PerformanceMonitoringUtils {
  /**
   * Compute accuracy from predictions and ground truth
   */
  static computeAccuracy(predictions: string[], groundTruth: string[]): number {
    if (predictions.length === 0) return 0;
    const correct = predictions.filter((p, i) => p === groundTruth[i]).length;
    return correct / predictions.length;
  }

  /**
   * Compute precision for a class
   */
  static computePrecision(
    predictions: string[],
    groundTruth: string[],
    targetClass: string
  ): number {
    const truePositives = predictions.filter((p, i) => p === targetClass && groundTruth[i] === targetClass).length;
    const falsePositives = predictions.filter((p, i) => p === targetClass && groundTruth[i] !== targetClass).length;
    
    const total = truePositives + falsePositives;
    return total > 0 ? truePositives / total : 0;
  }

  /**
   * Compute recall for a class
   */
  static computeRecall(
    predictions: string[],
    groundTruth: string[],
    targetClass: string
  ): number {
    const truePositives = predictions.filter((p, i) => p === targetClass && groundTruth[i] === targetClass).length;
    const falseNegatives = predictions.filter((p, i) => p !== targetClass && groundTruth[i] === targetClass).length;
    
    const total = truePositives + falseNegatives;
    return total > 0 ? truePositives / total : 0;
  }

  /**
   * Compute F1 score
   */
  static computeF1Score(precision: number, recall: number): number {
    if (precision + recall === 0) return 0;
    return 2 * (precision * recall) / (precision + recall);
  }

  /**
   * Compute RMSE
   */
  static computeRMSE(predictions: number[], actuals: number[]): number {
    if (predictions.length === 0) return 0;
    const squaredErrors = predictions.map((p, i) => Math.pow(p - actuals[i], 2));
    const mse = squaredErrors.reduce((sum, e) => sum + e, 0) / predictions.length;
    return Math.sqrt(mse);
  }

  /**
   * Compute MAE
   */
  static computeMAE(predictions: number[], actuals: number[]): number {
    if (predictions.length === 0) return 0;
    const absoluteErrors = predictions.map((p, i) => Math.abs(p - actuals[i]));
    return absoluteErrors.reduce((sum, e) => sum + e, 0) / predictions.length;
  }

  /**
   * Check if performance has degraded based on thresholds
   */
  static checkPerformanceDegradation(
    currentMetrics: TrainingMetrics,
    baselineMetrics: TrainingMetrics,
    thresholds: Record<MetricType, PerformanceThreshold>
  ): PerformanceCheckResult {
    const degradationDetails: DegradationDetail[] = [];
    let isDegraded = false;

    for (const [metricName, threshold] of Object.entries(thresholds)) {
      const currentValue = currentMetrics[metricName as keyof TrainingMetrics] as number;
      const baselineValue = baselineMetrics[metricName as keyof TrainingMetrics] as number;

      if (currentValue === undefined || baselineValue === undefined) {
        continue;
      }

      const degradationPercentage = baselineValue !== 0 
        ? Math.abs(currentValue - baselineValue) / Math.abs(baselineValue) * 100 
        : 0;

      let breached = false;
      if (threshold.lower !== undefined && currentValue < threshold.lower) {
        breached = true;
      }
      if (threshold.upper !== undefined && currentValue > threshold.upper) {
        breached = true;
      }

      if (breached) {
        isDegraded = true;
        degradationDetails.push({
          metricName,
          currentValue,
          baselineValue,
          degradationPercentage,
          threshold: threshold.lower ?? threshold.upper ?? 0
        });
      }
    }

    return {
      modelId: 'unknown',
      checkedAt: new Date(),
      currentMetrics,
      baselineMetrics,
      isDegraded,
      degradationDetails
    };
  }
}
