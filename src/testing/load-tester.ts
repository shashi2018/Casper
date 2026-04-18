/**
 * Casper Testing and Validation Framework - Load Tester
 * 
 * Load testing framework for simulating high traffic scenarios.
 * 
 * @module @casper/testing/load-tester
 */

import {
  LoadTestConfig,
  LoadTestResult,
  TestStatus,
  DEFAULT_LOAD_TEST_CONFIG
} from './types';

/**
 * Load Tester - Load testing framework
 */
export class LoadTester {
  private config: LoadTestConfig;
  private results: LoadTestResult[];

  constructor(config?: Partial<LoadTestConfig>) {
    this.config = { ...DEFAULT_LOAD_TEST_CONFIG, ...config };
    this.results = [];
  }

  /**
   * Run a load test
   */
  async runTest(name: string, config?: Partial<LoadTestConfig>): Promise<LoadTestResult> {
    const testConfig = { ...this.config, ...config };
    const startTime = Date.now();
    const responseTimes: number[] = [];
    let errors = 0;
    let successful = 0;
    const errorMessages = new Map<string, number>();

    const totalRequests = testConfig.virtualUsers * Math.floor(testConfig.durationSeconds / (testConfig.durationSeconds / testConfig.virtualUsers));

    // Simulate virtual users
    const promises: Promise<void>[] = [];
    for (let i = 0; i < testConfig.virtualUsers; i++) {
      promises.push(this.simulateUser(testConfig, responseTimes, errorMessages, () => successful++, () => errors++));
    }

    await Promise.allSettled(promises);

    const durationMs = Date.now() - startTime;
    const sorted = responseTimes.sort((a, b) => a - b);

    const result: LoadTestResult = {
      name,
      status: errors === 0 ? TestStatus.PASSED : TestStatus.FAILED,
      durationMs,
      totalRequests: successful + errors,
      successfulRequests: successful,
      failedRequests: errors,
      avgResponseTimeMs: responseTimes.length > 0 ? responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length : 0,
      p95ResponseTimeMs: sorted[Math.floor(sorted.length * 0.95)] || 0,
      p99ResponseTimeMs: sorted[Math.floor(sorted.length * 0.99)] || 0,
      requestsPerSecond: (successful / durationMs) * 1000,
      errorRate: (errors / (successful + errors)) * 100,
      errors: Array.from(errorMessages.entries()).map(([message, count]) => ({ message, count })),
      timestamp: new Date()
    };

    this.results.push(result);
    return result;
  }

  /**
   * Get all results
   */
  getResults(): LoadTestResult[] {
    return [...this.results];
  }

  /**
   * Simulate a virtual user
   */
  private async simulateUser(
    config: LoadTestConfig,
    responseTimes: number[],
    errorMessages: Map<string, number>,
    onSuccess: () => void,
    onError: () => void
  ): Promise<void> {
    const requestCount = Math.floor(config.durationSeconds / (config.durationSeconds / config.virtualUsers));
    
    for (let i = 0; i < requestCount; i++) {
      const reqStart = Date.now();
      try {
        await this.makeRequest(config);
        responseTimes.push(Date.now() - reqStart);
        onSuccess();
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Unknown error';
        errorMessages.set(msg, (errorMessages.get(msg) || 0) + 1);
        onError();
      }
      
      // Wait between requests
      await new Promise(resolve => setTimeout(resolve, 1000 / config.requestsPerSecond));
    }
  }

  /**
   * Make a request
   */
  private async makeRequest(_config: LoadTestConfig): Promise<void> {
    // Simulate request
    await new Promise(resolve => setTimeout(resolve, Math.random() * 100));
  }
}

/**
 * Create a new LoadTester instance
 */
export function createLoadTester(config?: Partial<LoadTestConfig>): LoadTester {
  return new LoadTester(config);
}
