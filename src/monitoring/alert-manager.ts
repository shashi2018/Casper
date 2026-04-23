/**
 * Casper Performance Monitoring System - Alert Manager
 * 
 * Alert management and escalation system for monitoring alerts,
 * notification routing, and alert lifecycle management.
 * 
 * @module @casper/monitoring/alert-manager
 */

import {
  AlertDefinition,
  ActiveAlert,
  AlertStatus,
  AlertSeverity,
  AlertManagerConfig,
  DEFAULT_ALERT_MANAGER_CONFIG,
  PerformanceMetric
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
 * Alert notification callback
 */
export type AlertNotificationFn = (alert: ActiveAlert) => Promise<void>;

/**
 * Alert Manager - Manages alert lifecycle and notifications
 */
export class AlertManager {
  private readonly config: AlertManagerConfig;
  private readonly logger: ServiceLogger;
  private readonly activeAlerts: Map<string, ActiveAlert> = new Map();
  private readonly alertCooldowns: Map<string, Date> = new Map();
  private isRunning: boolean = false;
  private evaluationInterval: NodeJS.Timeout | null = null;
  private totalAlertsFired: number = 0;
  private totalAlertsResolved: number = 0;

  /**
   * Notification callback
   */
  private notificationFn?: AlertNotificationFn;

  constructor(config?: Partial<AlertManagerConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_ALERT_MANAGER_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Initialize the alert manager
   */
  async initialize(): Promise<void> {
    this.logger.info('Initializing alert manager', {
      alertDefinitionCount: this.config.alertDefinitions.length
    });
    this.isRunning = true;
  }

  /**
   * Start alert evaluation
   */
  async start(): Promise<void> {
    if (!this.isRunning) {
      await this.initialize();
    }

    this.logger.info('Starting alert manager');
    this.startEvaluation();
  }

  /**
   * Stop the alert manager
   */
  async stop(): Promise<void> {
    if (this.evaluationInterval) {
      clearInterval(this.evaluationInterval);
      this.evaluationInterval = null;
    }
    this.isRunning = false;
    this.logger.info('Alert manager stopped');
  }

  /**
   * Add an alert definition
   * 
   * @param definition - Alert definition
   */
  addAlertDefinition(definition: AlertDefinition): void {
    this.config.alertDefinitions.push(definition);
    this.logger.info('Alert definition added', { alertId: definition.id, name: definition.name });
  }

  /**
   * Remove an alert definition
   * 
   * @param alertId - Alert ID
   */
  removeAlertDefinition(alertId: string): boolean {
    const index = this.config.alertDefinitions.findIndex(d => d.id === alertId);
    if (index !== -1) {
      this.config.alertDefinitions.splice(index, 1);
      return true;
    }
    return false;
  }

  /**
   * Evaluate a metric against alert definitions
   * 
   * @param metric - Performance metric
   */
  async evaluateMetric(metric: PerformanceMetric): Promise<void> {
    if (!this.config.enabled) return;

    for (const definition of this.config.alertDefinitions) {
      if (!definition.enabled) continue;

      // Check if metric matches alert condition (simplified matching)
      if (this.matchesCondition(metric, definition)) {
        await this.handleAlertTrigger(definition, metric);
      } else {
        await this.handleAlertResolution(definition, metric);
      }
    }
  }

  /**
   * Check if metric matches alert condition
   */
  private matchesCondition(metric: PerformanceMetric, definition: AlertDefinition): boolean {
    // Simple threshold comparison
    return metric.value > definition.threshold;
  }

  /**
   * Handle alert trigger
   */
  private async handleAlertTrigger(definition: AlertDefinition, metric: PerformanceMetric): Promise<void> {
    const existingAlert = this.activeAlerts.get(definition.id);

    if (existingAlert) {
      // Alert already firing, check cooldown
      if (this.isInCooldown(definition.id)) {
        return;
      }

      // Update existing alert
      existingAlert.currentValue = metric.value;
      existingAlert.notificationCount++;
      existingAlert.lastNotificationAt = new Date();

      // Send notification
      await this.sendNotification(existingAlert);
    } else {
      // Check max active alerts
      if (this.activeAlerts.size >= this.config.maxActiveAlerts) {
        this.logger.warn('Maximum active alerts reached, alert not fired', { alertId: definition.id });
        return;
      }

      // Create new alert
      const alert: ActiveAlert = {
        alertId: definition.id,
        name: definition.name,
        severity: definition.severity,
        status: AlertStatus.FIRING,
        currentValue: metric.value,
        threshold: definition.threshold,
        startedAt: new Date(),
        notificationCount: 0,
        lastNotificationAt: undefined
      };

      this.activeAlerts.set(definition.id, alert);
      this.totalAlertsFired++;

      this.logger.warn('Alert fired', {
        alertId: definition.id,
        name: definition.name,
        value: metric.value,
        threshold: definition.threshold
      });

      // Send notification
      await this.sendNotification(alert);
    }
  }

  /**
   * Handle alert resolution
   */
  private async handleAlertResolution(definition: AlertDefinition, metric: PerformanceMetric): Promise<void> {
    const existingAlert = this.activeAlerts.get(definition.id);

    if (existingAlert && existingAlert.status === AlertStatus.FIRING) {
      existingAlert.status = AlertStatus.RESOLVED;
      existingAlert.resolvedAt = new Date();
      this.totalAlertsResolved++;

      this.logger.info('Alert resolved', {
        alertId: definition.id,
        name: definition.name
      });

      // Remove after a delay
      setTimeout(() => {
        this.activeAlerts.delete(definition.id);
      }, 60000);
    }
  }

  /**
   * Check if alert is in cooldown
   */
  private isInCooldown(alertId: string): boolean {
    const definition = this.config.alertDefinitions.find(d => d.id === alertId);
    if (!definition) return false;

    const lastNotification = this.alertCooldowns.get(alertId);
    if (!lastNotification) return false;

    const timeSinceLastNotification = Date.now() - lastNotification.getTime();
    return timeSinceLastNotification < definition.cooldownMs;
  }

  /**
   * Send notification for an alert
   */
  private async sendNotification(alert: ActiveAlert): Promise<void> {
    if (this.notificationFn) {
      try {
        await this.notificationFn(alert);
        this.alertCooldowns.set(alert.alertId, new Date());
      } catch (error) {
        this.logger.error('Failed to send alert notification', {
          alertId: alert.alertId,
          error: (error as Error).message
        });
      }
    }
  }

  /**
   * Start evaluation interval
   */
  private startEvaluation(): void {
    this.evaluationInterval = setInterval(() => {
      // Evaluation is triggered by metric submissions
    }, this.config.evaluationIntervalMs);
  }

  /**
   * Get active alerts
   */
  getActiveAlerts(): ActiveAlert[] {
    return Array.from(this.activeAlerts.values());
  }

  /**
   * Get alert by ID
   */
  getAlert(alertId: string): ActiveAlert | undefined {
    return this.activeAlerts.get(alertId);
  }

  /**
   * Silence an alert
   * 
   * @param alertId - Alert ID
   */
  silenceAlert(alertId: string): boolean {
    const alert = this.activeAlerts.get(alertId);
    if (alert) {
      alert.status = AlertStatus.SILENCED;
      return true;
    }
    return false;
  }

  /**
   * Set notification callback
   */
  setNotificationFn(fn: AlertNotificationFn): void {
    this.notificationFn = fn;
  }

  /**
   * Get manager statistics
   */
  getStats(): {
    activeAlerts: number;
    totalFired: number;
    totalResolved: number;
    isRunning: boolean;
  } {
    return {
      activeAlerts: this.activeAlerts.size,
      totalFired: this.totalAlertsFired,
      totalResolved: this.totalAlertsResolved,
      isRunning: this.isRunning
    };
  }
}

/**
 * Factory function to create an alert manager
 * 
 * @param config - Manager configuration
 * @param logger - Optional logger
 * @returns Alert manager instance
 */
export function createAlertManager(config?: Partial<AlertManagerConfig>, logger?: ServiceLogger): AlertManager {
  return new AlertManager(config, logger);
}

export default AlertManager;
