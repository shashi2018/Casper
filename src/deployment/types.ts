/**
 * Casper Deployment Orchestration System - Type Definitions
 * 
 * Comprehensive type definitions for deployment orchestration including
 * auto-scaling, health monitoring, rollback management, and configuration management.
 * 
 * @module @casper/deployment/types
 */

/**
 * Deployment status
 */
export enum DeploymentStatus {
  /** Deployment is pending */
  PENDING = 'pending',
  /** Deployment is in progress */
  IN_PROGRESS = 'in_progress',
  /** Deployment completed successfully */
  SUCCESS = 'success',
  /** Deployment failed */
  FAILED = 'failed',
  /** Deployment was rolled back */
  ROLLED_BACK = 'rolled_back',
  /** Deployment was cancelled */
  CANCELLED = 'cancelled'
}

/**
 * Deployment strategy
 */
export enum DeploymentStrategy {
  /** Blue-green deployment */
  BLUE_GREEN = 'blue-green',
  /** Canary deployment */
  CANARY = 'canary',
  /** Rolling deployment */
  ROLLING = 'rolling',
  /** Recreate deployment */
  RECREATE = 'recreate'
}

/**
 * Health status
 */
export enum DeploymentHealthStatus {
  /** Healthy */
  HEALTHY = 'healthy',
  /** Degraded */
  DEGRADED = 'degraded',
  /** Unhealthy */
  UNHEALTHY = 'unhealthy',
  /** Unknown */
  UNKNOWN = 'unknown'
}

/**
 * Scaling direction
 */
export enum ScalingDirection {
  /** Scale up */
  SCALE_UP = 'scale_up',
  /** Scale down */
  SCALE_DOWN = 'scale_down'
}

/**
 * Rollback reason
 */
export enum RollbackReason {
  /** Health check failure */
  HEALTH_CHECK_FAILURE = 'health_check_failure',
  /** Error rate threshold exceeded */
  ERROR_RATE_EXCEEDED = 'error_rate_exceeded',
  /** Latency threshold exceeded */
  LATENCY_EXCEEDED = 'latency_exceeded',
  /** Manual rollback */
  MANUAL = 'manual',
  /** Custom rollback */
  CUSTOM = 'custom'
}

/**
 * Deployment configuration
 */
export interface DeploymentConfig {
  /** Deployment name */
  name: string;
  /** Deployment version */
  version: string;
  /** Deployment strategy */
  strategy: DeploymentStrategy;
  /** Target environment */
  environment: string;
  /** Region */
  region: string;
  /** Container image */
  image: string;
  /** Replica count */
  replicas: number;
  /** Minimum replicas */
  minReplicas: number;
  /** Maximum replicas */
  maxReplicas: number;
  /** Resource limits */
  resources: {
    cpu: string;
    memory: string;
  };
  /** Health check configuration */
  healthCheck: HealthCheckConfig;
  /** Rollback configuration */
  rollback: RollbackConfig;
  /** Environment variables */
  env: Record<string, string>;
  /** Labels */
  labels: Record<string, string>;
}

/**
 * Health check configuration
 */
export interface HealthCheckConfig {
  /** Health check endpoint */
  endpoint: string;
  /** Health check interval in seconds */
  intervalSeconds: number;
  /** Health check timeout in seconds */
  timeoutSeconds: number;
  /** Unhealthy threshold */
  unhealthyThreshold: number;
  /** Healthy threshold */
  healthyThreshold: number;
}

/**
 * Rollback configuration
 */
export interface RollbackConfig {
  /** Enable automatic rollback */
  enabled: boolean;
  /** Error rate threshold for rollback */
  errorRateThreshold: number;
  /** Latency threshold for rollback (ms) */
  latencyThresholdMs: number;
  /** Health check failure threshold */
  healthCheckFailureThreshold: number;
  /** Rollback timeout in seconds */
  timeoutSeconds: number;
}

/**
 * Auto-scaling configuration
 */
export interface AutoScalingConfig {
  /** Enable auto-scaling */
  enabled: boolean;
  /** Minimum replicas */
  minReplicas: number;
  /** Maximum replicas */
  maxReplicas: number;
  /** Target CPU utilization percentage */
  targetCpuUtilization: number;
  /** Target memory utilization percentage */
  targetMemoryUtilization: number;
  /** Scale up cooldown in seconds */
  scaleUpCooldownSeconds: number;
  /** Scale down cooldown in seconds */
  scaleDownCooldownSeconds: number;
  /** Metrics collection interval in seconds */
  metricsIntervalSeconds: number;
}

/**
 * Deployment record
 */
export interface DeploymentRecord {
  /** Deployment ID */
  id: string;
  /** Deployment name */
  name: string;
  /** Version */
  version: string;
  /** Status */
  status: DeploymentStatus;
  /** Strategy */
  strategy: DeploymentStrategy;
  /** Environment */
  environment: string;
  /** Region */
  region: string;
  /** Started at */
  startedAt: Date;
  /** Completed at */
  completedAt?: Date;
  /** Error message */
  error?: string;
  /** Rollback reason */
  rollbackReason?: RollbackReason;
  /** Previous version */
  previousVersion?: string;
}

/**
 * Health check result
 */
export interface HealthCheckResult {
  /** Component name */
  component: string;
  /** Health status */
  status: DeploymentHealthStatus;
  /** Response time in ms */
  responseTimeMs: number;
  /** Error message */
  error?: string;
  /** Timestamp */
  timestamp: Date;
}

/**
 * Scaling event
 */
export interface ScalingEvent {
  /** Event ID */
  id: string;
  /** Deployment ID */
  deploymentId: string;
  /** Direction */
  direction: ScalingDirection;
  /** Previous replica count */
  previousReplicas: number;
  /** New replica count */
  newReplicas: number;
  /** Reason */
  reason: string;
  /** Timestamp */
  timestamp: Date;
}

/**
 * Deployment metrics
 */
export interface DeploymentMetrics {
  /** Deployment ID */
  deploymentId: string;
  /** Current replica count */
  replicaCount: number;
  /** CPU utilization percentage */
  cpuUtilization: number;
  /** Memory utilization percentage */
  memoryUtilization: number;
  /** Request rate per second */
  requestRate: number;
  /** Error rate percentage */
  errorRate: number;
  /** Average latency in ms */
  avgLatencyMs: number;
  /** P95 latency in ms */
  p95LatencyMs: number;
  /** P99 latency in ms */
  p99LatencyMs: number;
  /** Health status */
  healthStatus: DeploymentHealthStatus;
  /** Timestamp */
  timestamp: Date;
}

/**
 * Default deployment configuration
 */
export const DEFAULT_DEPLOYMENT_CONFIG: DeploymentConfig = {
  name: 'casper-api',
  version: '1.0.0',
  strategy: DeploymentStrategy.ROLLING,
  environment: 'production',
  region: 'us-central1',
  image: 'gcr.io/casper-api:latest',
  replicas: 3,
  minReplicas: 2,
  maxReplicas: 10,
  resources: {
    cpu: '500m',
    memory: '512Mi'
  },
  healthCheck: {
    endpoint: '/health',
    intervalSeconds: 30,
    timeoutSeconds: 5,
    unhealthyThreshold: 3,
    healthyThreshold: 2
  },
  rollback: {
    enabled: true,
    errorRateThreshold: 5,
    latencyThresholdMs: 2000,
    healthCheckFailureThreshold: 5,
    timeoutSeconds: 300
  },
  env: {},
  labels: {}
};

/**
 * Default auto-scaling configuration
 */
export const DEFAULT_AUTO_SCALING_CONFIG: AutoScalingConfig = {
  enabled: true,
  minReplicas: 2,
  maxReplicas: 10,
  targetCpuUtilization: 70,
  targetMemoryUtilization: 80,
  scaleUpCooldownSeconds: 300,
  scaleDownCooldownSeconds: 600,
  metricsIntervalSeconds: 60
};

/**
 * Default rollback configuration
 */
export const DEFAULT_ROLLBACK_CONFIG: RollbackConfig = {
  enabled: true,
  errorRateThreshold: 5,
  latencyThresholdMs: 2000,
  healthCheckFailureThreshold: 5,
  timeoutSeconds: 300
};
