/**
 * Casper Performance Monitoring System - Health Checker
 * 
 * System health monitoring with component-level health checks,
 * status tracking, and health summary generation.
 * 
 * @module @casper/monitoring/health-checker
 */

import {
  HealthCheckResult,
  HealthStatus,
  SystemHealthSummary,
  HealthCheckerConfig,
  DEFAULT_HEALTH_CHECKER_CONFIG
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
 * Health check function type
 */
export type HealthCheckFn = () => Promise<{ healthy: boolean; details?: string }>;

/**
 * Health Checker - Monitors system component health
 */
export class HealthChecker {
  private readonly config: HealthCheckerConfig;
  private readonly logger: ServiceLogger;
  private readonly healthChecks: Map<string, HealthCheckFn> = new Map();
  private readonly healthResults: Map<string, HealthCheckResult[]> = new Map();
  private isRunning: boolean = false;
  private checkInterval: NodeJS.Timeout | null = null;
  private startTime: Date | null = null;
  private unhealthySince: Date | null = null;

  constructor(config?: Partial<HealthCheckerConfig>, logger?: ServiceLogger) {
    this.config = { ...DEFAULT_HEALTH_CHECKER_CONFIG, ...config };
    this.logger = logger || defaultLogger;
  }

  /**
   * Initialize the health checker
   */
  async initialize(): Promise<void> {
    this.logger.info('Initializing health checker');
    this.isRunning = true;
    this.startTime = new Date();
  }

  /**
   * Start health checking
   */
  async start(): Promise<void> {
    if (!this.isRunning) {
      await this.initialize();
    }

    this.logger.info('Starting health checker');
    this.startCheckInterval();
  }

  /**
   * Stop health checking
   */
  async stop(): Promise<void> {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
    this.isRunning = false;
    this.logger.info('Health checker stopped');
  }

  /**
   * Register a health check
   * 
   * @param componentName - Component name
   * @param checkFn - Health check function
   */
  registerHealthCheck(componentName: string, checkFn: HealthCheckFn): void {
    this.healthChecks.set(componentName, checkFn);
    this.healthResults.set(componentName, []);
    this.logger.info('Health check registered', { componentName });
  }

  /**
   * Unregister a health check
   * 
   * @param componentName - Component name
   */
  unregisterHealthCheck(componentName: string): boolean {
    const removed = this.healthChecks.delete(componentName);
    if (removed) {
      this.healthResults.delete(componentName);
    }
    return removed;
  }

  /**
   * Run health checks for all components
   */
  async runHealthChecks(): Promise<SystemHealthSummary> {
    const results: HealthCheckResult[] = [];

    for (const [componentName, checkFn] of this.healthChecks.entries()) {
      const result = await this.runSingleCheck(componentName, checkFn);
      results.push(result);
    }

    // Update results history
    for (const result of results) {
      const history = this.healthResults.get(result.component) || [];
      history.push(result);
      // Keep only last 100 results
      if (history.length > 100) history.shift();
      this.healthResults.set(result.component, history);
    }

    // Calculate overall status
    const overallStatus = this.calculateOverallStatus(results);

    // Update unhealthy timestamp
    if (overallStatus !== HealthStatus.HEALTHY) {
      if (!this.unhealthySince) {
        this.unhealthySince = new Date();
      }
    } else {
      this.unhealthySince = null;
    }

    return {
      overallStatus,
      components: results,
      lastCheckTime: new Date(),
      uptimePercent: this.calculateUptimePercent()
    };
  }

  /**
   * Run a single health check
   */
  private async runSingleCheck(componentName: string, checkFn: HealthCheckFn): Promise<HealthCheckResult> {
    const startTime = Date.now();

    try {
      const timeoutPromise = new Promise<{ healthy: boolean; details?: string }>((_, reject) => {
        setTimeout(() => reject(new Error('Health check timeout')), this.config.checkTimeoutMs);
      });

      const result = await Promise.race([checkFn(), timeoutPromise]);
      const durationMs = Date.now() - startTime;

      return {
        component: componentName,
        status: result.healthy ? HealthStatus.HEALTHY : HealthStatus.UNHEALTHY,
        checkDurationMs: durationMs,
        details: result.details,
        lastChecked: new Date()
      };
    } catch (error) {
      const durationMs = Date.now() - startTime;

      return {
        component: componentName,
        status: HealthStatus.UNHEALTHY,
        checkDurationMs: durationMs,
        errorMessage: (error as Error).message,
        lastChecked: new Date()
      };
    }
  }

  /**
   * Calculate overall health status
   */
  private calculateOverallStatus(results: HealthCheckResult[]): HealthStatus {
    const unhealthyCount = results.filter(r => r.status === HealthStatus.UNHEALTHY).length;
    const degradedCount = results.filter(r => r.status === HealthStatus.DEGRADED).length;

    if (unhealthyCount > 0) return HealthStatus.UNHEALTHY;
    if (degradedCount > 0) return HealthStatus.DEGRADED;
    return HealthStatus.HEALTHY;
  }

  /**
   * Calculate uptime percentage
   */
  private calculateUptimePercent(): number {
    if (!this.startTime) return 100;

    // Simple calculation based on current status
    if (this.unhealthySince) {
      const totalMs = Date.now() - this.startTime.getTime();
      const unhealthyMs = Date.now() - this.unhealthySince.getTime();
      return Math.max(0, ((totalMs - unhealthyMs) / totalMs) * 100);
    }

    return 100;
  }

  /**
   * Start check interval
   */
  private startCheckInterval(): void {
    this.checkInterval = setInterval(async () => {
      try {
        await this.runHealthChecks();
      } catch (error) {
        this.logger.error('Health check loop error', { error: (error as Error).message });
      }
    }, this.config.checkIntervalMs);
  }

  /**
   * Get current health summary
   */
  async getCurrentHealth(): Promise<SystemHealthSummary> {
    return this.runHealthChecks();
  }

  /**
   * Get checker statistics
   */
  getStats(): {
    registeredChecks: number;
    isRunning: boolean;
    uptimePercent: number;
  } {
    return {
      registeredChecks: this.healthChecks.size,
      isRunning: this.isRunning,
      uptimePercent: this.calculateUptimePercent()
    };
  }
}

/**
 * Factory function to create a health checker
 * 
 * @param config - Checker configuration
 * @param logger - Optional logger
 * @returns Health checker instance
 */
export function createHealthChecker(config?: Partial<HealthCheckerConfig>, logger?: ServiceLogger): HealthChecker {
  return new HealthChecker(config, logger);
}

export default HealthChecker;
