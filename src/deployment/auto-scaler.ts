/**
 * Casper Deployment Orchestration System - Auto Scaler
 * 
 * Auto-scaling management for deployment orchestration.
 * 
 * @module @casper/deployment/auto-scaler
 */

import {
  AutoScalingConfig,
  ScalingEvent,
  ScalingDirection,
  DeploymentMetrics,
  DEFAULT_AUTO_SCALING_CONFIG
} from './types';
import { getLogger } from '../bot/utils/logger';
const _logger = getLogger();

/**
 * Auto Scaler - Auto-scaling management
 */
export class AutoScaler {
  private config: AutoScalingConfig;
  private scalingEvents: ScalingEvent[];
  private isRunning: boolean;
  private metrics: Map<string, DeploymentMetrics>;
  private checkInterval: NodeJS.Timeout | null;

  constructor(config?: Partial<AutoScalingConfig>) {
    this.config = { ...DEFAULT_AUTO_SCALING_CONFIG, ...config };
    this.scalingEvents = [];
    this.isRunning = false;
    this.metrics = new Map();
    this.checkInterval = null;
  }

  /**
   * Start auto-scaling for a deployment
   */
  async start(deploymentId: string): Promise<void> {
    if (!this.config.enabled) return;
    this.isRunning = true;

    this.checkInterval = setInterval(() => {
      this.evaluateScaling(deploymentId).catch(err => {
        _logger.error('[AutoScaler] Evaluation error:', err);
      });
    }, this.config.metricsIntervalSeconds * 1000);

    _logger.info(`[AutoScaler] Started for deployment ${deploymentId}`);
  }

  /**
   * Stop auto-scaling
   */
  async stop(): Promise<void> {
    if (!this.isRunning) return;
    this.isRunning = false;

    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }

  /**
   * Evaluate scaling needs
   */
  private async evaluateScaling(deploymentId: string): Promise<void> {
    const metrics = this.metrics.get(deploymentId);
    if (!metrics) return;

    // Check CPU utilization
    if (metrics.cpuUtilization > this.config.targetCpuUtilization) {
      await this.scale(deploymentId, ScalingDirection.SCALE_UP, 'CPU utilization exceeded');
    } else if (metrics.cpuUtilization < this.config.targetCpuUtilization * 0.5) {
      await this.scale(deploymentId, ScalingDirection.SCALE_DOWN, 'CPU utilization low');
    }
  }

  /**
   * Execute scaling
   */
  private async scale(deploymentId: string, direction: ScalingDirection, reason: string): Promise<void> {
    const metrics = this.metrics.get(deploymentId);
    if (!metrics) return;

    const currentReplicas = metrics.replicaCount;
    let newReplicas: number;

    if (direction === ScalingDirection.SCALE_UP) {
      newReplicas = Math.min(currentReplicas + 1, this.config.maxReplicas);
    } else {
      newReplicas = Math.max(currentReplicas - 1, this.config.minReplicas);
    }

    if (newReplicas === currentReplicas) return;

    const event: ScalingEvent = {
      id: `scale-${Date.now()}`,
      deploymentId,
      direction,
      previousReplicas: currentReplicas,
      newReplicas,
      reason,
      timestamp: new Date()
    };

    this.scalingEvents.push(event);
    _logger.info(`[AutoScaler] Scaling ${direction}: ${currentReplicas} -> ${newReplicas} (${reason})`);
  }

  /**
   * Update metrics
   */
  updateMetrics(deploymentId: string, metrics: DeploymentMetrics): void {
    this.metrics.set(deploymentId, metrics);
  }

  /**
   * Get scaling events
   */
  getScalingEvents(): ScalingEvent[] {
    return [...this.scalingEvents];
  }
}

/**
 * Create a new AutoScaler instance
 */
export function createAutoScaler(config?: Partial<AutoScalingConfig>): AutoScaler {
  return new AutoScaler(config);
}
