/**
 * Casper Load Balancing System - Health Checker
 * 
 * Backend health checking for load balancing system.
 * 
 * @module @casper/load-balancer/health-checker
 */

import { BackendServer, BackendStatus, HealthCheckConfig, DEFAULT_HEALTH_CHECK_CONFIG } from './types';

/**
 * Health Checker - Backend health checking
 */
export class HealthChecker {
  private config: HealthCheckConfig;
  private failureCounts: Map<string, number>;
  private successCounts: Map<string, number>;
  private interval: NodeJS.Timeout | null;

  constructor(config?: Partial<HealthCheckConfig>) {
    this.config = { ...DEFAULT_HEALTH_CHECK_CONFIG, ...config };
    this.failureCounts = new Map();
    this.successCounts = new Map();
    this.interval = null;
  }

  /**
   * Start health checking
   */
  start(backends: BackendServer[], checkFn?: (backend: BackendServer) => Promise<boolean>): void {
    if (!this.config.enabled) return;

    this.interval = setInterval(async () => {
      for (const backend of backends) {
        await this.checkHealth(backend, checkFn);
      }
    }, this.config.intervalMs);
  }

  /**
   * Stop health checking
   */
  stop(): void {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }

  /**
   * Check health of a backend
   */
  async checkHealth(backend: BackendServer, checkFn?: (backend: BackendServer) => Promise<boolean>): Promise<void> {
    try {
      const isHealthy = checkFn ? await checkFn(backend) : true;
      
      if (isHealthy) {
        this.recordSuccess(backend);
      } else {
        this.recordFailure(backend);
      }
    } catch {
      this.recordFailure(backend);
    }
  }

  /**
   * Record a success
   */
  private recordSuccess(backend: BackendServer): void {
    const count = this.successCounts.get(backend.id) || 0;
    this.successCounts.set(backend.id, count + 1);
    this.failureCounts.set(backend.id, 0);

    if (count + 1 >= this.config.healthyThreshold && backend.status !== BackendStatus.HEALTHY) {
      backend.status = BackendStatus.HEALTHY;
    }

    backend.lastHealthCheck = new Date();
  }

  /**
   * Record a failure
   */
  private recordFailure(backend: BackendServer): void {
    const count = this.failureCounts.get(backend.id) || 0;
    this.failureCounts.set(backend.id, count + 1);
    this.successCounts.set(backend.id, 0);

    if (count + 1 >= this.config.unhealthyThreshold && backend.status !== BackendStatus.UNHEALTHY) {
      backend.status = BackendStatus.UNHEALTHY;
    }

    backend.lastHealthCheck = new Date();
  }

  /**
   * Get failure count for a backend
   */
  getFailureCount(backendId: string): number {
    return this.failureCounts.get(backendId) || 0;
  }

  /**
   * Get success count for a backend
   */
  getSuccessCount(backendId: string): number {
    return this.successCounts.get(backendId) || 0;
  }
}

/**
 * Create a new HealthChecker instance
 */
export function createHealthChecker(config?: Partial<HealthCheckConfig>): HealthChecker {
  return new HealthChecker(config);
}
