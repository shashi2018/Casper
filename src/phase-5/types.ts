/**
 * Phase 5 Type Definitions
 * 
 * Type definitions for Phase 5 orchestrator and related components.
 * 
 * @module @casper/phase-5/types
 */

/**
 * Phase 5 component status
 */
export enum Phase5ComponentStatus {
  INITIALIZING = 'initializing',
  READY = 'ready',
  RUNNING = 'running',
  DEGRADED = 'degraded',
  STOPPED = 'stopped',
  ERROR = 'error'
}

/**
 * Phase 5 component health
 */
export interface Phase5ComponentHealth {
  name: string;
  status: Phase5ComponentStatus;
  lastChecked: Date;
  details?: string;
}

/**
 * Phase 5 system status
 */
export interface Phase5SystemStatus {
  overallStatus: Phase5ComponentStatus;
  components: Phase5ComponentHealth[];
  uptimeMs: number;
  startedAt: Date;
}

/**
 * Phase 5 initialization options
 */
export interface Phase5InitOptions {
  environment?: 'development' | 'staging' | 'production';
  enablePipeline?: boolean;
  enableMLModels?: boolean;
  enableRealtime?: boolean;
  enableMobile?: boolean;
  enableMonitoring?: boolean;
}

/**
 * Phase 5 orchestrator state
 */
export interface Phase5OrchestratorState {
  initialized: boolean;
  running: boolean;
  components: Record<string, Phase5ComponentStatus>;
  errors: string[];
}
