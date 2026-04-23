/**
 * Casper Load Balancing System - Balancer
 * 
 * Main load balancing engine that orchestrates strategy selection,
 * health checking, and circuit breaker integration.
 * 
 * @module @casper/load-balancer/balancer
 */

import {
  LoadBalancerConfig,
  LoadBalancerMetrics,
  BackendServer,
  BackendStatus,
  RequestContext,
  RoutingResult,
  LoadBalancingStrategy,
  DEFAULT_LOAD_BALANCER_CONFIG
} from './types';
import { createStrategy, LoadBalancingStrategyImpl } from './strategies';
import { HealthChecker } from './health-checker';
import { CircuitBreaker } from './circuit-breaker';
import { getLogger } from '../bot/utils/logger';
const _logger = getLogger();

/**
 * Load Balancer - Main load balancing engine
 * 
 * Provides intelligent load balancing:
 * - Multiple strategy support
 * - Health checking integration
 * - Circuit breaker integration
 * - Sticky session support
 * - Metrics collection
 */
export class LoadBalancer {
  private config: LoadBalancerConfig;
  private strategy: LoadBalancingStrategyImpl;
  private healthChecker: HealthChecker;
  private circuitBreaker: CircuitBreaker;
  private metrics: LoadBalancerMetrics;
  private stickySessions: Map<string, string>;
  private responseTimes: number[];

  constructor(config?: Partial<LoadBalancerConfig>) {
    this.config = { ...DEFAULT_LOAD_BALANCER_CONFIG, ...config };
    this.strategy = createStrategy(this.config.strategy);
    this.healthChecker = new HealthChecker(this.config.healthCheck);
    this.circuitBreaker = new CircuitBreaker(this.config.circuitBreaker);
    this.metrics = this.initializeMetrics();
    this.stickySessions = new Map();
    this.responseTimes = [];
  }

  /**
   * Initialize metrics
   */
  private initializeMetrics(): LoadBalancerMetrics {
    return {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      avgResponseTimeMs: 0,
      p95ResponseTimeMs: 0,
      p99ResponseTimeMs: 0,
      activeConnections: 0,
      requestsPerSecond: 0,
      backendMetrics: {},
      timestamp: new Date()
    };
  }

  /**
   * Start the load balancer
   */
  async start(): Promise<void> {
    this.healthChecker.start(this.config.backends);
    _logger.info('[LoadBalancer] Started');
  }

  /**
   * Stop the load balancer
   */
  async stop(): Promise<void> {
    this.healthChecker.stop();
    _logger.info('[LoadBalancer] Stopped');
  }

  /**
   * Route a request to a backend
   */
  async route(context: RequestContext): Promise<RoutingResult | null> {
    // Check sticky session
    if (this.config.stickySessions) {
      const stickyBackend = this.stickySessions.get(context.clientIp);
      if (stickyBackend) {
        const backend = this.config.backends.find(b => b.id === stickyBackend);
        if (backend && backend.status !== BackendStatus.DOWN) {
          return { backend, strategy: this.strategy.name, timestamp: new Date() };
        }
      }
    }

    // Try to select a backend with retries
    for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
      const backend = this.strategy.select(this.config.backends, context);
      
      if (!backend) {
        return null;
      }

      // Check circuit breaker
      if (!this.circuitBreaker.canExecute(backend.id)) {
        continue;
      }

      // Update sticky session
      if (this.config.stickySessions) {
        this.stickySessions.set(context.clientIp, backend.id);
      }

      backend.activeConnections++;
      backend.totalRequests++;
      this.metrics.totalRequests++;
      this.metrics.activeConnections++;

      return { backend, strategy: this.strategy.name, timestamp: new Date() };
    }

    return null;
  }

  /**
   * Record request completion
   */
  recordCompletion(backendId: string, responseTimeMs: number, success: boolean): void {
    const backend = this.config.backends.find(b => b.id === backendId);
    if (!backend) return;

    backend.activeConnections = Math.max(0, backend.activeConnections - 1);
    this.metrics.activeConnections = Math.max(0, this.metrics.activeConnections - 1);

    if (success) {
      this.metrics.successfulRequests++;
      this.circuitBreaker.recordSuccess(backendId);
    } else {
      this.metrics.failedRequests++;
      backend.failedRequests++;
      this.circuitBreaker.recordFailure(backendId);
    }

    // Update response time metrics
    backend.avgResponseTimeMs = (backend.avgResponseTimeMs + responseTimeMs) / 2;
    this.responseTimes.push(responseTimeMs);
    
    if (this.responseTimes.length > 1000) {
      this.responseTimes.shift();
    }

    this.metrics.avgResponseTimeMs = this.responseTimes.reduce((a, b) => a + b, 0) / this.responseTimes.length;
    
    const sorted = [...this.responseTimes].sort((a, b) => a - b);
    this.metrics.p95ResponseTimeMs = sorted[Math.floor(sorted.length * 0.95)] || 0;
    this.metrics.p99ResponseTimeMs = sorted[Math.floor(sorted.length * 0.99)] || 0;
  }

  /**
   * Add a backend server
   */
  addBackend(backend: BackendServer): void {
    this.config.backends.push(backend);
  }

  /**
   * Remove a backend server
   */
  removeBackend(backendId: string): boolean {
    const idx = this.config.backends.findIndex(b => b.id === backendId);
    if (idx !== -1) {
      this.config.backends.splice(idx, 1);
      return true;
    }
    return false;
  }

  /**
   * Update strategy
   */
  updateStrategy(strategy: LoadBalancingStrategy): void {
    this.config.strategy = strategy;
    this.strategy = createStrategy(strategy);
  }

  /**
   * Get metrics
   */
  getMetrics(): LoadBalancerMetrics {
    return { ...this.metrics };
  }

  /**
   * Get backends
   */
  getBackends(): BackendServer[] {
    return [...this.config.backends];
  }

  /**
   * Get healthy backends
   */
  getHealthyBackends(): BackendServer[] {
    return this.config.backends.filter(b => b.status === BackendStatus.HEALTHY || b.status === BackendStatus.DEGRADED);
  }
}

/**
 * Create a new LoadBalancer instance
 */
export function createLoadBalancer(config?: Partial<LoadBalancerConfig>): LoadBalancer {
  return new LoadBalancer(config);
}
