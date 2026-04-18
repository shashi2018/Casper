/**
 * Casper Load Balancing System
 * 
 * Main entry point for the load balancing module.
 * Provides intelligent load balancing with multiple strategies,
 * health checking, and circuit breaker support.
 * 
 * @module @casper/load-balancer
 */

// Types
export {
  LoadBalancingStrategy,
  BackendStatus,
  CircuitState,
  BackendServer,
  LoadBalancerConfig,
  HealthCheckConfig,
  CircuitBreakerConfig,
  LoadBalancerMetrics,
  BackendMetrics,
  RequestContext,
  RoutingResult,
  DEFAULT_BACKEND_SERVER,
  DEFAULT_HEALTH_CHECK_CONFIG,
  DEFAULT_CIRCUIT_BREAKER_CONFIG,
  DEFAULT_LOAD_BALANCER_CONFIG
} from './types';

// Configuration
export {
  buildLoadBalancerConfig,
  validateLoadBalancerConfig,
  LoadBalancerEnvironmentPresets
} from './config';

// Balancer
export {
  LoadBalancer,
  createLoadBalancer
} from './balancer';

// Strategies
export {
  LoadBalancingStrategyImpl,
  RoundRobinStrategy,
  WeightedStrategy,
  LeastConnectionsStrategy,
  RandomStrategy,
  IpHashStrategy,
  createStrategy
} from './strategies';

// Health Checker
export {
  HealthChecker,
  createHealthChecker
} from './health-checker';

// Circuit Breaker
export {
  CircuitBreaker,
  createCircuitBreaker
} from './circuit-breaker';
