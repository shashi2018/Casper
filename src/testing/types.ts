/**
 * Casper Testing and Validation Framework - Type Definitions
 * 
 * Comprehensive type definitions for testing framework including
 * performance testing, load testing, integration testing, and benchmarking.
 * 
 * @module @casper/testing/types
 */

/**
 * Test status
 */
export enum TestStatus {
  /** Test passed */
  PASSED = 'passed',
  /** Test failed */
  FAILED = 'failed',
  /** Test skipped */
  SKIPPED = 'skipped',
  /** Test in progress */
  RUNNING = 'running'
}

/**
 * Test severity
 */
export enum TestSeverity {
  /** Critical test */
  CRITICAL = 'critical',
  /** High priority test */
  HIGH = 'high',
  /** Medium priority test */
  MEDIUM = 'medium',
  /** Low priority test */
  LOW = 'low'
}

/**
 * Test result
 */
export interface TestResult {
  /** Test name */
  name: string;
  /** Test status */
  status: TestStatus;
  /** Duration in ms */
  durationMs: number;
  /** Error message if failed */
  error?: string;
  /** Test metadata */
  metadata?: Record<string, unknown>;
  /** Timestamp */
  timestamp: Date;
}

/**
 * Performance test result
 */
export interface PerformanceTestResult extends TestResult {
  /** Average latency in ms */
  avgLatencyMs: number;
  /** P95 latency in ms */
  p95LatencyMs: number;
  /** P99 latency in ms */
  p99LatencyMs: number;
  /** Requests per second */
  requestsPerSecond: number;
  /** Error rate percentage */
  errorRate: number;
  /** Memory usage in bytes */
  memoryUsageBytes: number;
  /** CPU usage percentage */
  cpuUsagePercent: number;
}

/**
 * Load test configuration
 */
export interface LoadTestConfig {
  /** Target URL */
  targetUrl: string;
  /** Number of virtual users */
  virtualUsers: number;
  /** Test duration in seconds */
  durationSeconds: number;
  /** Ramp-up time in seconds */
  rampUpSeconds: number;
  /** Request rate per second */
  requestsPerSecond: number;
  /** Request payload */
  payload?: Record<string, unknown>;
  /** Headers */
  headers?: Record<string, string>;
  /** Method */
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
}

/**
 * Load test result
 */
export interface LoadTestResult {
  /** Test name */
  name: string;
  /** Test status */
  status: TestStatus;
  /** Duration in ms */
  durationMs: number;
  /** Total requests */
  totalRequests: number;
  /** Successful requests */
  successfulRequests: number;
  /** Failed requests */
  failedRequests: number;
  /** Average response time in ms */
  avgResponseTimeMs: number;
  /** P95 response time in ms */
  p95ResponseTimeMs: number;
  /** P99 response time in ms */
  p99ResponseTimeMs: number;
  /** Requests per second */
  requestsPerSecond: number;
  /** Error rate percentage */
  errorRate: number;
  /** Errors */
  errors: Array<{ message: string; count: number }>;
  /** Timestamp */
  timestamp: Date;
}

/**
 * Integration test configuration
 */
export interface IntegrationTestConfig {
  /** Test timeout in ms */
  timeoutMs: number;
  /** Retry count */
  retries: number;
  /** Environment */
  environment: string;
  /** Dependencies */
  dependencies: string[];
}

/**
 * Benchmark configuration
 */
export interface BenchmarkConfig {
  /** Number of iterations */
  iterations: number;
  /** Warm-up iterations */
  warmupIterations: number;
  /** Target operations per second */
  targetOpsPerSecond: number;
  /** Maximum acceptable latency in ms */
  maxLatencyMs: number;
  /** Metrics to collect */
  metrics: string[];
}

/**
 * Benchmark result
 */
export interface BenchmarkResult {
  /** Benchmark name */
  name: string;
  /** Status */
  status: TestStatus;
  /** Total duration in ms */
  durationMs: number;
  /** Iterations completed */
  iterationsCompleted: number;
  /** Average ops per second */
  avgOpsPerSecond: number;
  /** Average latency in ms */
  avgLatencyMs: number;
  /** P95 latency in ms */
  p95LatencyMs: number;
  /** P99 latency in ms */
  p99LatencyMs: number;
  /** Min latency in ms */
  minLatencyMs: number;
  /** Max latency in ms */
  maxLatencyMs: number;
  /** Error message */
  error?: string;
  /** Timestamp */
  timestamp: Date;
}

/**
 * Mobile test configuration
 */
export interface MobileTestConfig {
  /** Platform */
  platform: 'ios' | 'android' | 'web';
  /** Device model */
  deviceModel: string;
  /** OS version */
  osVersion: string;
  /** Network condition */
  networkCondition: 'excellent' | 'good' | 'moderate' | 'poor' | 'offline';
  /** Test timeout in ms */
  timeoutMs: number;
}

/**
 * Test suite configuration
 */
export interface TestSuiteConfig {
  /** Suite name */
  name: string;
  /** Test configurations */
  tests: Array<{
    name: string;
    type: 'performance' | 'load' | 'integration' | 'mobile' | 'benchmark';
    config: Record<string, unknown>;
    severity: TestSeverity;
  }>;
  /** Global timeout in ms */
  timeoutMs: number;
  /** Parallel execution */
  parallel: boolean;
  /** Environment */
  environment: string;
}

/**
 * Test suite result
 */
export interface TestSuiteResult {
  /** Suite name */
  name: string;
  /** Overall status */
  status: TestStatus;
  /** Total tests */
  totalTests: number;
  /** Passed tests */
  passedTests: number;
  /** Failed tests */
  failedTests: number;
  /** Skipped tests */
  skippedTests: number;
  /** Duration in ms */
  durationMs: number;
  /** Individual test results */
  results: TestResult[];
  /** Timestamp */
  timestamp: Date;
}

/**
 * Default load test configuration
 */
export const DEFAULT_LOAD_TEST_CONFIG: LoadTestConfig = {
  targetUrl: 'http://localhost:3000',
  virtualUsers: 10,
  durationSeconds: 60,
  rampUpSeconds: 10,
  requestsPerSecond: 100,
  method: 'GET'
};

/**
 * Default benchmark configuration
 */
export const DEFAULT_BENCHMARK_CONFIG: BenchmarkConfig = {
  iterations: 1000,
  warmupIterations: 100,
  targetOpsPerSecond: 1000,
  maxLatencyMs: 100,
  metrics: ['latency', 'throughput', 'memory', 'cpu']
};

/**
 * Default integration test configuration
 */
export const DEFAULT_INTEGRATION_TEST_CONFIG: IntegrationTestConfig = {
  timeoutMs: 30000,
  retries: 3,
  environment: 'test',
  dependencies: []
};

/**
 * Default mobile test configuration
 */
export const DEFAULT_MOBILE_TEST_CONFIG: MobileTestConfig = {
  platform: 'android',
  deviceModel: 'Pixel 5',
  osVersion: '12',
  networkCondition: 'good',
  timeoutMs: 60000
};
