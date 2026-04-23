/**
 * Casper Real-Time Intelligence System - Alert Generator
 * 
 * Generates proactive alerts based on real-time data streams,
 * threshold breaches, and pattern detection.
 * 
 * @module @casper/ml/models/real-time/alert-generator
 */

import {
  RealTimeEvent,
  ProactiveAlert,
  AlertType,
  AlertSeverity,
  AlertRule,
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
 * Alert cooldown tracking
 */
interface AlertCooldown {
  userId: string;
  ruleId: string;
  lastAlertTime: Date;
}

/**
 * Alert Generator
 * 
 * Monitors real-time events and generates proactive alerts based on
 * configured rules, thresholds, and pattern detection.
 */
export class AlertGenerator {
  private readonly config: RealTimeModelConfig;
  private readonly logger: ServiceLogger;
  private readonly alerts: Map<string, ProactiveAlert> = new Map();
  private readonly cooldowns: AlertCooldown[] = [];
  private readonly userAlertCounts: Map<string, { count: number; resetTime: Date }> = new Map();

  /**
   * Create a new alert generator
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
   * Process an event and check for alert conditions
   * 
   * @param event - Event to process
   * @returns Generated alerts (if any)
   */
  processEvent(event: RealTimeEvent): ProactiveAlert[] {
    if (!this.config.alertGenerator.enabled) {
      return [];
    }

    const generatedAlerts: ProactiveAlert[] = [];

    // Check user alert rate limit
    if (!this.canGenerateAlertForUser(event.userId)) {
      this.logger.debug('User alert rate limit reached', { userId: event.userId });
      return [];
    }

    // Check each alert rule
    for (const rule of this.config.alertGenerator.alertRules) {
      if (!rule.enabled) continue;
      if (rule.domain !== event.domain) continue;

      const alert = this.evaluateRule(event, rule);
      if (alert) {
        // Check cooldown
        if (this.isInCooldown(event.userId, rule.id, rule.cooldownMs)) {
          continue;
        }

        generatedAlerts.push(alert);
        this.alerts.set(alert.id, alert);
        this.setCooldown(event.userId, rule.id);
        this.incrementUserAlertCount(event.userId);
      }
    }

    return generatedAlerts;
  }

  /**
   * Add a custom alert rule
   * 
   * @param rule - Alert rule to add
   */
  addAlertRule(rule: AlertRule): void {
    this.config.alertGenerator.alertRules.push(rule);
    this.logger.debug('Alert rule added', { ruleId: rule.id, ruleName: rule.name });
  }

  /**
   * Remove an alert rule
   * 
   * @param ruleId - Rule ID to remove
   */
  removeAlertRule(ruleId: string): void {
    const index = this.config.alertGenerator.alertRules.findIndex(r => r.id === ruleId);
    if (index !== -1) {
      this.config.alertGenerator.alertRules.splice(index, 1);
      this.logger.debug('Alert rule removed', { ruleId });
    }
  }

  /**
   * Get alerts for a user
   * 
   * @param userId - User identifier
   * @param includeResolved - Include resolved alerts
   * @returns Array of alerts
   */
  getAlerts(userId: string, includeResolved: boolean = false): ProactiveAlert[] {
    return Array.from(this.alerts.values())
      .filter(a => a.userId === userId && (includeResolved || !a.resolved));
  }

  /**
   * Acknowledge an alert
   * 
   * @param alertId - Alert ID
   * @returns True if alert was found and acknowledged
   */
  acknowledgeAlert(alertId: string): boolean {
    const alert = this.alerts.get(alertId);
    if (alert) {
      alert.acknowledged = true;
      alert.acknowledgedAt = new Date();
      return true;
    }
    return false;
  }

  /**
   * Resolve an alert
   * 
   * @param alertId - Alert ID
   * @returns True if alert was found and resolved
   */
  resolveAlert(alertId: string): boolean {
    const alert = this.alerts.get(alertId);
    if (alert) {
      alert.resolved = true;
      alert.resolvedAt = new Date();
      return true;
    }
    return false;
  }

  /**
   * Evaluate an alert rule against an event
   */
  private evaluateRule(event: RealTimeEvent, rule: AlertRule): ProactiveAlert | null {
    const value = (event.data as Record<string, unknown>)[rule.metricName] as number;
    if (typeof value !== 'number') return null;

    let triggered = false;

    switch (rule.condition) {
      case 'above':
        triggered = value > rule.threshold;
        break;
      case 'below':
        triggered = value < rule.threshold;
        break;
      case 'equals':
        triggered = value === rule.threshold;
        break;
      case 'change_percent':
        // Would need historical context - simplified here
        triggered = false;
        break;
      case 'rate_of_change':
        // Would need historical context - simplified here
        triggered = false;
        break;
    }

    if (!triggered) return null;

    // Check severity threshold
    if (this.severityValue(rule.severity) < this.severityValue(this.config.alertGenerator.minSeverity)) {
      return null;
    }

    // Generate alert
    return {
      id: `alert-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      userId: event.userId,
      type: rule.alertType,
      severity: rule.severity,
      title: this.interpolateTemplate(rule.titleTemplate, event, value, rule),
      description: this.interpolateTemplate(rule.descriptionTemplate, event, value, rule),
      domain: rule.domain,
      metricName: rule.metricName,
      currentValue: value,
      threshold: rule.threshold,
      recommendedAction: this.getRecommendedAction(rule),
      relatedEventIds: [event.id],
      acknowledged: false,
      resolved: false,
      createdAt: new Date(),
      metadata: {
        ruleId: rule.id,
        ruleName: rule.name
      }
    };
  }

  /**
   * Interpolate template variables
   */
  private interpolateTemplate(
    template: string,
    event: RealTimeEvent,
    value: number,
    rule: AlertRule
  ): string {
    return template
      .replace(/\{metricName\}/g, rule.metricName)
      .replace(/\{value\}/g, value.toFixed(2))
      .replace(/\{threshold\}/g, rule.threshold.toFixed(2))
      .replace(/\{domain\}/g, event.domain)
      .replace(/\{userId\}/g, event.userId);
  }

  /**
   * Get recommended action for a rule
   */
  private getRecommendedAction(rule: AlertRule): string {
    return `Review ${rule.metricName} in ${rule.domain} domain. Current value has ${rule.condition} the threshold of ${rule.threshold}.`;
  }

  /**
   * Get numeric severity value
   */
  private severityValue(severity: AlertSeverity): number {
    switch (severity) {
      case AlertSeverity.EMERGENCY: return 4;
      case AlertSeverity.CRITICAL: return 3;
      case AlertSeverity.WARNING: return 2;
      case AlertSeverity.INFO: return 1;
      default: return 0;
    }
  }

  /**
   * Check if user is in cooldown for a rule
   */
  private isInCooldown(userId: string, ruleId: string, cooldownMs?: number): boolean {
    const cooldown = this.cooldowns.find(c => c.userId === userId && c.ruleId === ruleId);
    if (!cooldown) return false;

    const ms = cooldownMs || this.config.alertGenerator.cooldownMs;
    return Date.now() - cooldown.lastAlertTime.getTime() < ms;
  }

  /**
   * Set cooldown for a user-rule pair
   */
  private setCooldown(userId: string, ruleId: string): void {
    const existing = this.cooldowns.findIndex(c => c.userId === userId && c.ruleId === ruleId);
    if (existing !== -1) {
      this.cooldowns[existing].lastAlertTime = new Date();
    } else {
      this.cooldowns.push({
        userId,
        ruleId,
        lastAlertTime: new Date()
      });
    }
  }

  /**
   * Check if user can receive more alerts
   */
  private canGenerateAlertForUser(userId: string): boolean {
    const userCount = this.userAlertCounts.get(userId);
    if (!userCount) return true;

    // Reset if hour has passed
    if (Date.now() > userCount.resetTime.getTime()) {
      this.userAlertCounts.set(userId, { count: 0, resetTime: new Date(Date.now() + 60 * 60 * 1000) });
      return true;
    }

    return userCount.count < this.config.alertGenerator.maxAlertsPerUserPerHour;
  }

  /**
   * Increment user alert count
   */
  private incrementUserAlertCount(userId: string): void {
    const userCount = this.userAlertCounts.get(userId);
    if (userCount) {
      userCount.count++;
    } else {
      this.userAlertCounts.set(userId, {
        count: 1,
        resetTime: new Date(Date.now() + 60 * 60 * 1000)
      });
    }
  }
}

/**
 * Factory function to create alert generator
 * 
 * @param config - Optional configuration
 * @param logger - Optional logger
 * @returns AlertGenerator instance
 */
export function createAlertGenerator(
  config?: Partial<RealTimeModelConfig>,
  logger?: ServiceLogger
): AlertGenerator {
  return new AlertGenerator(config, logger);
}
