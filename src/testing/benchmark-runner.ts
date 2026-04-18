/**
 * Casper Testing and Validation Framework - Benchmark Runner
 * 
 * Benchmarking system for measuring and comparing performance.
 * 
 * @module @casper/testing/benchmark-runner
 */

import {
  BenchmarkConfig,
  BenchmarkResult,
  TestStatus,
  DEFAULT_BENCHMARK_CONFIG
} from './types';

/**
 * Benchmark Runner - Benchmarking system
 */
export class BenchmarkRunner {
  private config: BenchmarkConfig;
  private results: BenchmarkResult[];

  constructor(config?: Partial<BenchmarkConfig>) {
    this.config = { ...DEFAULT_BENCHMARK_CONFIG, ...config };
    this.results = [];
  }

  /**
   * Run a benchmark
   */
  async runBenchmark(name: string, fn: () => Promise<void>): Promise<BenchmarkResult> {
    const latencies: number[] = [];

    // Warmup
    for (let i = 0; i < this.config.warmupIterations; i++) {
      await fn();
    }

    const startTime = Date.now();

    // Run iterations
    for (let i = 0; i < this.config.iterations; i++) {
      const iterStart = Date.now();
      await fn();
      latencies.push(Date.now() - iterStart);
    }

    const durationMs = Date.now() - startTime;
    const sorted = [...latencies].sort((a, b) => a - b);
    const avgLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;
    const opsPerSecond = this.config.iterations / (durationMs / 1000);

    const result: BenchmarkResult = {
      name,
      status: avgLatency <= this.config.maxLatencyMs ? TestStatus.PASSED : TestStatus.FAILED,
      durationMs,
      iterationsCompleted: this.config.iterations,
      avgOpsPerSecond: opsPerSecond,
      avgLatencyMs: avgLatency,
      p95LatencyMs: sorted[Math.floor(sorted.length * 0.95)] || 0,
      p99LatencyMs: sorted[Math.floor(sorted.length * 0.99)] || 0,
      minLatencyMs: sorted[0] || 0,
      maxLatencyMs: sorted[sorted.length - 1] || 0,
      timestamp: new Date()
    };

    this.results.push(result);
    return result;
  }

  /**
   * Compare multiple benchmarks
   */
  async compare(benchmarks: Array<{ name: string; fn: () => Promise<void> }>): Promise<BenchmarkResult[]> {
    const results: BenchmarkResult[] = [];

    for (const benchmark of benchmarks) {
      const result = await this.runBenchmark(benchmark.name, benchmark.fn);
      results.push(result);
    }

    return results;
  }

  /**
   * Get results
   */
  getResults(): BenchmarkResult[] {
    return [...this.results];
  }

  /**
   * Get best result
   */
  getBestResult(): BenchmarkResult | undefined {
    if (this.results.length === 0) return undefined;
    return this.results.reduce((best, r) => r.avgOpsPerSecond > best.avgOpsPerSecond ? r : best);
  }
}

/**
 * Create a new BenchmarkRunner instance
 */
export function createBenchmarkRunner(config?: Partial<BenchmarkConfig>): BenchmarkRunner {
  return new BenchmarkRunner(config);
}
