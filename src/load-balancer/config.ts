/**
 * Casper Load Balancing System - Configuration
 * 
 * Configuration builder and validation utilities for the load balancing system.
 * 
 * @module @casper/load-balancer/config
 */

import {
  LoadBalancerConfig,
  HealthCheckConfig,
  CircuitBreakerConfig,
  LoadBalancingStrategy,
  DEFAULT_LOAD_BALANCER_CONFIG,
  DEFAULT_HEALTH_CHECK_CONFIG,
  DEFAULT_CIRCUIT_BREAKER_CONFIG
} from './types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Environment variable names for load balancer configuration
 */
const ENV_VARS = {
  LB_STRATEGY: 'LB_STRATEGY',
  LB_HEALTH_CHECK_ENABLED: 'LB_HEALTH_CHECK_ENABLED',
  LB_HEALTH_CHECK_INTERVAL: 'LB_HEALTH_CHECK_INTERVAL',
  LB_CIRCUIT_BREAKER_ENABLED: 'LB_CIRCUIT_BREAKER_ENABLED',
  LB_CIRCUIT_BREAKER_THRESHOLD: 'LB_CIRCUIT_BREAKER_THRESHOLD',
  LB_MAX_RETRIES: 'LB_MAX_RETRIES',
  LB_STICKY_SESSIONS: 'LB_STICKY_SESSIONS'
} as const;

/**
 * Get environment variable value safely
 */
function getEnv(name: string): string | undefined {
  try {
    if (typeof process !== 'undefined' && process.env) {
      return process.env[name];
    }
  } catch {
    // Ignore errors accessing process
  }
  return undefined;
}

/**
 * Parse environment variable as boolean
 */
function parseBool(name: string, def: boolean): boolean {
  const v = getEnv(name);
  if (v === undefined) return def;
  return v.toLowerCase() === 'true' || v === '1';
}

/**
 * Parse environment variable as integer
 */
function parseInt_(name: string, def: number): number {
  const v = getEnv(name);
  if (v === undefined) return def;
  const n = Number.parseInt(v, 10);
  return Number.isNaN(n) ? def : n;
}

/**
 * Parse load balancing strategy from string
 */
function parseStrategy(name: string, def: LoadBalancingStrategy): LoadBalancingStrategy {
  const v = getEnv(name);
  if (v === undefined) return def;
  const lower = v.toLowerCase();
  switch (lower) {
    case 'round-robin': return LoadBalancingStrategy.ROUND_ROBIN;
    case 'weighted': return LoadBalancingStrategy.WEIGHTED;
    case 'least-connections': return LoadBalancingStrategy.LEAST_CONNECTIONS;
    case 'random': return LoadBalancingStrategy.RANDOM;
    case 'ip-hash': return LoadBalancingStrategy.IP_HASH;
    default: return def;
  }
}

/**
 * Build load balancer configuration from environment variables and overrides
 */
export function buildLoadBalancerConfig(
  overrides?: Partial<LoadBalancerConfig>
): LoadBalancerConfig {
  const base = DEFAULT_LOAD_BALANCER_CONFIG;
  
  return {
    strategy: parseStrategy(ENV_VARS.LB_STRATEGY, base.strategy),
    backends: base.backends,
    healthCheck: {
      enabled: parseBool(ENV_VARS.LB_HEALTH_CHECK_ENABLED, base.healthCheck.enabled),
      intervalMs: parseInt_(ENV_VARS.LB_HEALTH_CHECK_INTERVAL, base.healthCheck.intervalMs),
      timeoutMs: base.healthCheck.timeoutMs,
      unhealthyThreshold: base.healthCheck.unhealthyThreshold,
      healthyThreshold: base.healthCheck.healthyThreshold,
      endpoint: base.healthCheck.endpoint,
      ...overrides?.healthCheck
    },
    circuitBreaker: {
      enabled: parseBool(ENV_VARS.LB_CIRCUIT_BREAKER_ENABLED, base.circuitBreaker.enabled),
      failureThreshold: parseInt_(ENV_VARS.LB_CIRCUIT_BREAKER_THRESHOLD, base.circuitBreaker.failureThreshold),
      successThreshold: base.circuitBreaker.successThreshold,
      timeoutMs: base.circuitBreaker.timeoutMs,
      monitoringWindowMs: base.circuitBreaker.monitoringWindowMs,
      ...overrides?.circuitBreaker
    },
    stickySessions: parseBool(ENV_VARS.LB_STICKY_SESSIONS, base.stickySessions),
    stickySessionTtlSeconds: base.stickySessionTtlSeconds,
    maxRetries: parseInt_(ENV_VARS.LB_MAX_RETRIES, base.maxRetries),
    retryTimeoutMs: base.retryTimeoutMs,
    connectionTimeoutMs: base.connectionTimeoutMs,
    ...overrides
  };
}

/**
 * Validate load balancer configuration
 */
export function validateLoadBalancerConfig(config: LoadBalancerConfig): string[] {
  const errors: string[] = [];

  if (config.backends.length === 0) {
    errors.push('At least one backend server is required');
  }

  if (config.healthCheck.intervalMs < 1000) {
    errors.push('healthCheck.intervalMs must be at least 1000ms');
  }

  if (config.healthCheck.timeoutMs >= config.healthCheck.intervalMs) {
    errors.push('healthCheck.timeoutMs must be less than healthCheck.intervalMs');
  }

  if (config.circuitBreaker.failureThreshold < 1) {
    errors.push('circuitBreaker.failureThreshold must be at least 1');
  }

  if (config.maxRetries < 0) {
    errors.push('maxRetries must be >= 0');
  }

  if (config.connectionTimeoutMs < 100) {
    errors.push('connectionTimeoutMs must be at least 100ms');
  }

  return errors;
}

/**
 * Environment presets
 */
export const LoadBalancerEnvironmentPresets = {
  development: (): LoadBalancerConfig => ({
    ...DEFAULT_LOAD_BALANCER_CONFIG,
    healthCheck: {
      ...DEFAULT_HEALTH_CHECK_CONFIG,
      enabled: false
    },
    circuitBreaker: {
      ...DEFAULT_CIRCUIT_BREAKER_CONFIG,
      enabled: false
    }
  }),

  staging: (): LoadBalancerConfig => ({
    ...DEFAULT_LOAD_BALANCER_CONFIG,
    healthCheck: {
      ...DEFAULT_HEALTH_CHECK_CONFIG,
      intervalMs: 5000
    }
  }),

  production: (): LoadBalancerConfig => ({
    ...DEFAULT_LOAD_BALANCER_CONFIG,
    healthCheck: {
      ...DEFAULT_HEALTH_CHECK_CONFIG,
      intervalMs: 10000
    },
    circuitBreaker: {
      ...DEFAULT_CIRCUIT_BREAKER_CONFIG,
      enabled: true
    },
    maxRetries: 3
  })
};
