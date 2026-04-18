/**
 * Casper Testing and Validation Framework - Performance Tester
 * 
 * Performance testing suite for measuring and validating system performance.
 * 
 * @module @casper/testing/performance-tester
 */

import {
  PerformanceTestResult,
  TestStatus
} from './types';

/**
 * Performance test options
 */
export interface PerformanceTestOptions {
  /** Test name */
  name: string;
  /** Number of iterations */
  iterations: number;
  /** Concurrent requests */
  concurrency: number;
  /** Target URL */
  targetUrl: string;
  /** Request method */
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** Request payload */
  payload?: Record<string, unknown>;
  /** Headers */
  headers?: Record<string, string>;
}

/**
 * Performance Tester - Performance testing suite
 */
export class PerformanceTester {
  private results: PerformanceTestResult[];

  constructor() {
    this.results = [];
  }

  /**
   * Run a performance test
   */
  async runTest(options: PerformanceTestOptions): Promise<PerformanceTestResult> {
    const startTime = Date.now();
    const latencies: number[] = [];
    let errors = 0;
    let successful = 0;

    for (let i = 0; i < options.iterations; i++) {
      const reqStart = Date.now();
      try {
        // Simulate request
        await this.simulateRequest(options);
        latencies.push(Date.now() - reqStart);
        successful++;
      } catch {
        errors++;
      }
    }

    const durationMs = Date.now() - startTime;
    const sorted = latencies.sort((a, b) => a - b);

    const result: PerformanceTestResult = {
      name: options.name,
      status: errors === 0 ? TestStatus.PASSED : TestStatus.FAILED,
      durationMs,
      avgLatencyMs: latencies.reduce((a, b) => a + b, 0) / latencies.length,
      p95LatencyMs: sorted[Math.floor(sorted.length * 0.95)] || 0,
      p99LatencyMs: sorted[Math.floor(sorted.length * 0.99)] || 0,
      requestsPerSecond: (successful / durationMs) * 1000,
      errorRate: (errors / options.iterations) * 100,
      memoryUsageBytes: 0,
      cpuUsagePercent: 0,
      timestamp: new Date()
    };

    this.results.push(result);
    return result;
  }

  /**
   * Get all results
   */
  getResults(): PerformanceTestResult[] {
    return [...this.results];
  }

  /**
   * Clear results
   */
  clearResults(): void {
    this.results = [];
  }

  /**
   * Simulate a request
   */
  private async simulateRequest(_options: PerformanceTestOptions): Promise<void> {
    // Simulate network latency
    await new Promise(resolve => setTimeout(resolve, Math.random() * 50));
  }
}

/**
 * Create a new PerformanceTester instance
 */
export function createPerformanceTester(): PerformanceTester {
  return new PerformanceTester();
}
