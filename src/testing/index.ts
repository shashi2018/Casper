/**
 * Casper Testing and Validation Framework
 * 
 * Main entry point for the testing module.
 * Provides performance testing, load testing, integration testing,
 * mobile testing, and benchmarking capabilities.
 * 
 * @module @casper/testing
 */

// Types
export {
  TestStatus,
  TestSeverity,
  TestResult,
  PerformanceTestResult,
  LoadTestConfig,
  LoadTestResult,
  IntegrationTestConfig,
  BenchmarkConfig,
  BenchmarkResult,
  MobileTestConfig,
  TestSuiteConfig,
  TestSuiteResult,
  DEFAULT_LOAD_TEST_CONFIG,
  DEFAULT_BENCHMARK_CONFIG,
  DEFAULT_INTEGRATION_TEST_CONFIG,
  DEFAULT_MOBILE_TEST_CONFIG
} from './types';

// Configuration
export {
  buildTestSuiteConfig,
  buildLoadTestConfig,
  buildBenchmarkConfig,
  buildIntegrationTestConfig,
  buildMobileTestConfig,
  validateTestSuiteConfig,
  TestEnvironmentPresets
} from './config';

// Performance Tester
export {
  PerformanceTester,
  createPerformanceTester,
  PerformanceTestOptions
} from './performance-tester';

// Load Tester
export {
  LoadTester,
  createLoadTester
} from './load-tester';

// Integration Tester
export {
  IntegrationTester,
  createIntegrationTester,
  TestCase
} from './integration-tester';

// Mobile Tester
export {
  MobileTester,
  createMobileTester
} from './mobile-tester';

// Benchmark Runner
export {
  BenchmarkRunner,
  createBenchmarkRunner
} from './benchmark-runner';
