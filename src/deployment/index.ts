/**
 * Casper Deployment Orchestration System
 * 
 * Main entry point for the deployment orchestration module.
 * Provides deployment orchestration, auto-scaling, health monitoring,
 * rollback management, and configuration management.
 * 
 * @module @casper/deployment
 */

// Types
export {
  DeploymentStatus,
  DeploymentStrategy,
  DeploymentHealthStatus,
  ScalingDirection,
  RollbackReason,
  DeploymentConfig,
  HealthCheckConfig,
  RollbackConfig,
  AutoScalingConfig,
  DeploymentRecord,
  HealthCheckResult,
  ScalingEvent,
  DeploymentMetrics,
  DEFAULT_DEPLOYMENT_CONFIG,
  DEFAULT_AUTO_SCALING_CONFIG,
  DEFAULT_ROLLBACK_CONFIG
} from './types';

// Configuration
export {
  buildDeploymentConfig,
  buildAutoScalingConfig,
  buildRollbackConfig,
  validateDeploymentConfig,
  DeploymentEnvironmentPresets
} from './config';

// Orchestrator
export {
  DeploymentOrchestrator,
  createDeploymentOrchestrator,
  DeploymentEvent
} from './orchestrator';

// Auto Scaler
export {
  AutoScaler,
  createAutoScaler
} from './auto-scaler';

// Health Monitor
export {
  HealthMonitor,
  createHealthMonitor
} from './health-monitor';

// Rollback Manager
export {
  RollbackManager,
  createRollbackManager,
  RollbackRecord
} from './rollback-manager';

// Config Manager
export {
  ConfigManager,
  createConfigManager
} from './config-manager';
