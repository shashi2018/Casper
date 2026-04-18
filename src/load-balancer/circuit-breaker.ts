/**
 * Casper Load Balancing System - Circuit Breaker
 * 
 * Circuit breaker implementation for load balancing system.
 * 
 * @module @casper/load-balancer/circuit-breaker
 */

import { CircuitState, CircuitBreakerConfig, DEFAULT_CIRCUIT_BREAKER_CONFIG } from './types';

/**
 * Circuit breaker state tracking
 */
interface CircuitBreakerState {
  state: CircuitState;
  failureCount: number;
  successCount: number;
  lastFailureTime: number;
  lastStateChange: number;
}

/**
 * Circuit Breaker - Circuit breaker implementation
 * 
 * Provides circuit breaker functionality:
 * - Failure threshold detection
 * - Automatic circuit opening
 * - Half-open recovery testing
 * - Automatic circuit closing on recovery
 */
export class CircuitBreaker {
  private config: CircuitBreakerConfig;
  private circuits: Map<string, CircuitBreakerState>;

  constructor(config?: Partial<CircuitBreakerConfig>) {
    this.config = { ...DEFAULT_CIRCUIT_BREAKER_CONFIG, ...config };
    this.circuits = new Map();
  }

  /**
   * Check if request should be allowed
   */
  canExecute(backendId: string): boolean {
    if (!this.config.enabled) return true;

    const state = this.getOrCreateState(backendId);

    switch (state.state) {
      case CircuitState.CLOSED:
        return true;
      case CircuitState.OPEN:
        // Check if timeout has elapsed
        if (Date.now() - state.lastStateChange >= this.config.timeoutMs) {
          state.state = CircuitState.HALF_OPEN;
          state.lastStateChange = Date.now();
          state.successCount = 0;
          return true;
        }
        return false;
      case CircuitState.HALF_OPEN:
        return true;
      default:
        return true;
    }
  }

  /**
   * Record a successful execution
   */
  recordSuccess(backendId: string): void {
    if (!this.config.enabled) return;

    const state = this.getOrCreateState(backendId);
    state.failureCount = 0;
    state.successCount++;

    if (state.state === CircuitState.HALF_OPEN && state.successCount >= this.config.successThreshold) {
      state.state = CircuitState.CLOSED;
      state.lastStateChange = Date.now();
      state.successCount = 0;
    }
  }

  /**
   * Record a failed execution
   */
  recordFailure(backendId: string): void {
    if (!this.config.enabled) return;

    const state = this.getOrCreateState(backendId);
    state.failureCount++;
    state.lastFailureTime = Date.now();
    state.successCount = 0;

    if (state.state === CircuitState.HALF_OPEN) {
      state.state = CircuitState.OPEN;
      state.lastStateChange = Date.now();
    } else if (state.failureCount >= this.config.failureThreshold) {
      state.state = CircuitState.OPEN;
      state.lastStateChange = Date.now();
    }
  }

  /**
   * Get circuit state
   */
  getState(backendId: string): CircuitState {
    const state = this.circuits.get(backendId);
    return state?.state ?? CircuitState.CLOSED;
  }

  /**
   * Reset circuit breaker
   */
  reset(backendId: string): void {
    this.circuits.delete(backendId);
  }

  /**
   * Get or create circuit breaker state
   */
  private getOrCreateState(backendId: string): CircuitBreakerState {
    let state = this.circuits.get(backendId);
    if (!state) {
      state = {
        state: CircuitState.CLOSED,
        failureCount: 0,
        successCount: 0,
        lastFailureTime: 0,
        lastStateChange: Date.now()
      };
      this.circuits.set(backendId, state);
    }
    return state;
  }
}

/**
 * Create a new CircuitBreaker instance
 */
export function createCircuitBreaker(config?: Partial<CircuitBreakerConfig>): CircuitBreaker {
  return new CircuitBreaker(config);
}
