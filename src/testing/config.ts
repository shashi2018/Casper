/**
 * Casper Testing and Validation Framework - Configuration
 * 
 * Configuration builder and validation utilities for the testing framework.
 * 
 * @module @casper/testing/config
 */

import {
  TestSuiteConfig,
  LoadTestConfig,
  BenchmarkConfig,
  IntegrationTestConfig,
  MobileTestConfig,
  TestSeverity,
  DEFAULT_LOAD_TEST_CONFIG,
  DEFAULT_BENCHMARK_CONFIG,
  DEFAULT_INTEGRATION_TEST_CONFIG,
  DEFAULT_MOBILE_TEST_CONFIG
} from './types';

// Shim for process.env when @types/node is not available
declare const process: { env: Record<string, string | undefined> };

/**
 * Environment variable names for testing configuration
 */
const ENV_VARS = {
  TEST_ENVIRONMENT: 'TEST_ENVIRONMENT',
  TEST_TIMEOUT: 'TEST_TIMEOUT',
  TEST_PARALLEL: 'TEST_PARALLEL',
  LOAD_TEST_VUS: 'LOAD_TEST_VUS',
  LOAD_TEST_DURATION: 'LOAD_TEST_DURATION',
  BENCHMARK_ITERATIONS: 'BENCHMARK_ITERATIONS',
  MOBILE_PLATFORM: 'MOBILE_PLATFORM'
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
 * Build test suite configuration
 */
export function buildTestSuiteConfig(
  overrides?: Partial<TestSuiteConfig>
): TestSuiteConfig {
  return {
    name: 'casper-test-suite',
    tests: [],
    timeoutMs: parseInt_(ENV_VARS.TEST_TIMEOUT, 300000),
    parallel: parseBool(ENV_VARS.TEST_PARALLEL, true),
    environment: getEnv(ENV_VARS.TEST_ENVIRONMENT) || 'test',
    ...overrides
  };
}

/**
 * Build load test configuration
 */
export function buildLoadTestConfig(
  overrides?: Partial<LoadTestConfig>
): LoadTestConfig {
  const base = DEFAULT_LOAD_TEST_CONFIG;
  
  return {
    targetUrl: base.targetUrl,
    virtualUsers: parseInt_(ENV_VARS.LOAD_TEST_VUS, base.virtualUsers),
    durationSeconds: parseInt_(ENV_VARS.LOAD_TEST_DURATION, base.durationSeconds),
    rampUpSeconds: base.rampUpSeconds,
    requestsPerSecond: base.requestsPerSecond,
    method: base.method,
    ...overrides
  };
}

/**
 * Build benchmark configuration
 */
export function buildBenchmarkConfig(
  overrides?: Partial<BenchmarkConfig>
): BenchmarkConfig {
  const base = DEFAULT_BENCHMARK_CONFIG;
  
  return {
    iterations: parseInt_(ENV_VARS.BENCHMARK_ITERATIONS, base.iterations),
    warmupIterations: base.warmupIterations,
    targetOpsPerSecond: base.targetOpsPerSecond,
    maxLatencyMs: base.maxLatencyMs,
    metrics: base.metrics,
    ...overrides
  };
}

/**
 * Build integration test configuration
 */
export function buildIntegrationTestConfig(
  overrides?: Partial<IntegrationTestConfig>
): IntegrationTestConfig {
  return {
    ...DEFAULT_INTEGRATION_TEST_CONFIG,
    ...overrides
  };
}

/**
 * Build mobile test configuration
 */
export function buildMobileTestConfig(
  overrides?: Partial<MobileTestConfig>
): MobileTestConfig {
  const base = DEFAULT_MOBILE_TEST_CONFIG;
  
  return {
    platform: (getEnv(ENV_VARS.MOBILE_PLATFORM) as MobileTestConfig['platform']) || base.platform,
    deviceModel: base.deviceModel,
    osVersion: base.osVersion,
    networkCondition: base.networkCondition,
    timeoutMs: base.timeoutMs,
    ...overrides
  };
}

/**
 * Validate test suite configuration
 */
export function validateTestSuiteConfig(config: TestSuiteConfig): string[] {
  const errors: string[] = [];

  if (!config.name) {
    errors.push('name is required');
  }

  if (config.timeoutMs < 1000) {
    errors.push('timeoutMs must be at least 1000ms');
  }

  if (config.tests.length === 0) {
    errors.push('At least one test is required');
  }

  return errors;
}

/**
 * Environment presets
 */
export const TestEnvironmentPresets = {
  development: (): TestSuiteConfig => ({
    name: 'dev-test-suite',
    tests: [],
    timeoutMs: 600000,
    parallel: false,
    environment: 'development'
  }),

  staging: (): TestSuiteConfig => ({
    name: 'staging-test-suite',
    tests: [],
    timeoutMs: 300000,
    parallel: true,
    environment: 'staging'
  }),

  production: (): TestSuiteConfig => ({
    name: 'production-test-suite',
    tests: [],
    timeoutMs: 120000,
    parallel: true,
    environment: 'production'
  })
};
