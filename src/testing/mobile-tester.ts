/**
 * Casper Testing and Validation Framework - Mobile Tester
 * 
 * Mobile-specific testing for validating mobile API performance.
 * 
 * @module @casper/testing/mobile-tester
 */

import {
  MobileTestConfig,
  TestResult,
  TestStatus,
  DEFAULT_MOBILE_TEST_CONFIG
} from './types';

/**
 * Network condition simulation
 */
const NETWORK_CONDITIONS = {
  excellent: { latency: 10, bandwidth: 10000, packetLoss: 0 },
  good: { latency: 50, bandwidth: 5000, packetLoss: 0.01 },
  moderate: { latency: 150, bandwidth: 1000, packetLoss: 0.05 },
  poor: { latency: 500, bandwidth: 200, packetLoss: 0.1 },
  offline: { latency: 0, bandwidth: 0, packetLoss: 1 }
};

/**
 * Mobile Tester - Mobile-specific testing
 */
export class MobileTester {
  private config: MobileTestConfig;
  private results: TestResult[];

  constructor(config?: Partial<MobileTestConfig>) {
    this.config = { ...DEFAULT_MOBILE_TEST_CONFIG, ...config };
    this.results = [];
  }

  /**
   * Run a mobile test
   */
  async runTest(name: string, testFn: () => Promise<void>): Promise<TestResult> {
    const startTime = Date.now();
    const network = NETWORK_CONDITIONS[this.config.networkCondition];

    try {
      // Simulate network conditions
      await this.simulateNetwork(network);

      // Run test
      await Promise.race([
        testFn(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Test timeout')), this.config.timeoutMs)
        )
      ]);

      const result: TestResult = {
        name,
        status: TestStatus.PASSED,
        durationMs: Date.now() - startTime,
        metadata: {
          platform: this.config.platform,
          deviceModel: this.config.deviceModel,
          networkCondition: this.config.networkCondition
        },
        timestamp: new Date()
      };

      this.results.push(result);
      return result;
    } catch (error) {
      const result: TestResult = {
        name,
        status: TestStatus.FAILED,
        durationMs: Date.now() - startTime,
        error: error instanceof Error ? error.message : 'Unknown error',
        metadata: {
          platform: this.config.platform,
          deviceModel: this.config.deviceModel,
          networkCondition: this.config.networkCondition
        },
        timestamp: new Date()
      };

      this.results.push(result);
      return result;
    }
  }

  /**
   * Get results
   */
  getResults(): TestResult[] {
    return [...this.results];
  }

  /**
   * Simulate network conditions
   */
  private async simulateNetwork(network: typeof NETWORK_CONDITIONS.excellent): Promise<void> {
    if (network.latency > 0) {
      await new Promise(resolve => setTimeout(resolve, network.latency));
    }
  }
}

/**
 * Create a new MobileTester instance
 */
export function createMobileTester(config?: Partial<MobileTestConfig>): MobileTester {
  return new MobileTester(config);
}
