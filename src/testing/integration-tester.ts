/**
 * Casper Testing and Validation Framework - Integration Tester
 * 
 * Integration testing for validating module interactions.
 * 
 * @module @casper/testing/integration-tester
 */

import {
  IntegrationTestConfig,
  TestResult,
  TestStatus,
  DEFAULT_INTEGRATION_TEST_CONFIG
} from './types';

/**
 * Test case definition
 */
export interface TestCase {
  /** Test name */
  name: string;
  /** Test function */
  fn: () => Promise<void>;
  /** Setup function */
  setup?: () => Promise<void>;
  /** Teardown function */
  teardown?: () => Promise<void>;
}

/**
 * Integration Tester - Integration testing framework
 */
export class IntegrationTester {
  private config: IntegrationTestConfig;
  private testCases: TestCase[];
  private results: TestResult[];

  constructor(config?: Partial<IntegrationTestConfig>) {
    this.config = { ...DEFAULT_INTEGRATION_TEST_CONFIG, ...config };
    this.testCases = [];
    this.results = [];
  }

  /**
   * Add a test case
   */
  addTestCase(testCase: TestCase): void {
    this.testCases.push(testCase);
  }

  /**
   * Run all test cases
   */
  async runAll(): Promise<TestResult[]> {
    this.results = [];

    for (const testCase of this.testCases) {
      const result = await this.runTestCase(testCase);
      this.results.push(result);
    }

    return this.results;
  }

  /**
   * Run a single test case
   */
  private async runTestCase(testCase: TestCase): Promise<TestResult> {
    const startTime = Date.now();

    try {
      // Run setup
      if (testCase.setup) {
        await testCase.setup();
      }

      // Run test with timeout
      await Promise.race([
        testCase.fn(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Test timeout')), this.config.timeoutMs)
        )
      ]);

      // Run teardown
      if (testCase.teardown) {
        await testCase.teardown();
      }

      return {
        name: testCase.name,
        status: TestStatus.PASSED,
        durationMs: Date.now() - startTime,
        timestamp: new Date()
      };
    } catch (error) {
      return {
        name: testCase.name,
        status: TestStatus.FAILED,
        durationMs: Date.now() - startTime,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date()
      };
    }
  }

  /**
   * Get results
   */
  getResults(): TestResult[] {
    return [...this.results];
  }

  /**
   * Get summary
   */
  getSummary(): { total: number; passed: number; failed: number } {
    return {
      total: this.results.length,
      passed: this.results.filter(r => r.status === TestStatus.PASSED).length,
      failed: this.results.filter(r => r.status === TestStatus.FAILED).length
    };
  }
}

/**
 * Create a new IntegrationTester instance
 */
export function createIntegrationTester(config?: Partial<IntegrationTestConfig>): IntegrationTester {
  return new IntegrationTester(config);
}
