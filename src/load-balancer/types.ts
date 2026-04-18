/**
 * Casper Load Balancing System - Type Definitions
 * 
 * Comprehensive type definitions for load balancing including
 * multiple strategies, health checking, and circuit breaker.
 * 
 * @module @casper/load-balancer/types
 */

/**
 * Load balancing strategy
 */
export enum LoadBalancingStrategy {
  /** Round-robin distribution */
  ROUND_ROBIN = 'round-robin',
  /** Weighted distribution */
  WEIGHTED = 'weighted',
  /** Least connections */
  LEAST_CONNECTIONS = 'least-connections',
  /** Random distribution */
  RANDOM = 'random',
  /** IP hash */
  IP_HASH = 'ip-hash'
}

/**
 * Backend server status
 */
export enum BackendStatus {
  /** Server is healthy */
  HEALTHY = 'healthy',
  /** Server is degraded */
  DEGRADED = 'degraded',
  /** Server is unhealthy */
  UNHEALTHY = 'unhealthy',
  /** Server is down */
  DOWN = 'down'
}

/**
 * Circuit breaker state
 */
export enum CircuitState {
  /** Circuit is closed, requests flow normally */
  CLOSED = 'closed',
  /** Circuit is open, requests are blocked */
  OPEN = 'open',
  /** Circuit is half-open, testing recovery */
  HALF_OPEN = 'half-open'
}

/**
 * Backend server definition
 */
export interface BackendServer {
  /** Server ID */
  id: string;
  /** Server address */
  address: string;
  /** Server port */
  port: number;
  /** Server weight (for weighted strategy) */
  weight: number;
  /** Current status */
  status: BackendStatus;
  /** Active connection count */
  activeConnections: number;
  /** Total requests served */
  totalRequests: number;
  /** Failed requests count */
  failedRequests: number;
  /** Average response time in ms */
  avgResponseTimeMs: number;
  /** Last health check time */
  lastHealthCheck?: Date;
  /** Tags for grouping */
  tags?: string[];
}

/**
 * Load balancer configuration
 */
export interface LoadBalancerConfig {
  /** Load balancing strategy */
  strategy: LoadBalancingStrategy;
  /** Backend servers */
  backends: BackendServer[];
  /** Health check configuration */
  healthCheck: HealthCheckConfig;
  /** Circuit breaker configuration */
  circuitBreaker: CircuitBreakerConfig;
  /** Sticky session enabled */
  stickySessions: boolean;
  /** Sticky session TTL in seconds */
  stickySessionTtlSeconds: number;
  /** Maximum retries on failure */
  maxRetries: number;
  /** Retry timeout in ms */
  retryTimeoutMs: number;
  /** Connection timeout in ms */
  connectionTimeoutMs: number;
}

/**
 * Health check configuration
 */
export interface HealthCheckConfig {
  /** Health check enabled */
  enabled: boolean;
  /** Health check interval in ms */
  intervalMs: number;
  /** Health check timeout in ms */
  timeoutMs: number;
  /** Unhealthy threshold (consecutive failures) */
  unhealthyThreshold: number;
  /** Healthy threshold (consecutive successes) */
  healthyThreshold: number;
  /** Health check endpoint */
  endpoint: string;
}

/**
 * Circuit breaker configuration
 */
export interface CircuitBreakerConfig {
  /** Circuit breaker enabled */
  enabled: boolean;
  /** Failure threshold to open circuit */
  failureThreshold: number;
  /** Success threshold to close circuit */
  successThreshold: number;
  /** Timeout before half-open in ms */
  timeoutMs: number;
  /** Monitoring window in ms */
  monitoringWindowMs: number;
}

/**
 * Load balancer metrics
 */
export interface LoadBalancerMetrics {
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
  /** Active connections */
  activeConnections: number;
  /** Requests per second */
  requestsPerSecond: number;
  /** Backend metrics */
  backendMetrics: Record<string, BackendMetrics>;
  /** Timestamp */
  timestamp: Date;
}

/**
 * Backend server metrics
 */
export interface BackendMetrics {
  /** Server ID */
  serverId: string;
  /** Total requests */
  totalRequests: number;
  /** Failed requests */
  failedRequests: number;
  /** Active connections */
  activeConnections: number;
  /** Average response time in ms */
  avgResponseTimeMs: number;
  /** Error rate percentage */
  errorRate: number;
}

/**
 * Request context
 */
export interface RequestContext {
  /** Request ID */
  requestId: string;
  /** Client IP */
  clientIp: string;
  /** Request path */
  path: string;
  /** Request method */
  method: string;
  /** Headers */
  headers: Record<string, string>;
  /** Timestamp */
  timestamp: Date;
}

/**
 * Routing result
 */
export interface RoutingResult {
  /** Selected backend */
  backend: BackendServer;
  /** Routing strategy used */
  strategy: LoadBalancingStrategy;
  /** Routing timestamp */
  timestamp: Date;
}

/**
 * Default backend server
 */
export const DEFAULT_BACKEND_SERVER: BackendServer = {
  id: '',
  address: 'localhost',
  port: 8080,
  weight: 1,
  status: BackendStatus.HEALTHY,
  activeConnections: 0,
  totalRequests: 0,
  failedRequests: 0,
  avgResponseTimeMs: 0
};

/**
 * Default health check configuration
 */
export const DEFAULT_HEALTH_CHECK_CONFIG: HealthCheckConfig = {
  enabled: true,
  intervalMs: 10000,
  timeoutMs: 5000,
  unhealthyThreshold: 3,
  healthyThreshold: 2,
  endpoint: '/health'
};

/**
 * Default circuit breaker configuration
 */
export const DEFAULT_CIRCUIT_BREAKER_CONFIG: CircuitBreakerConfig = {
  enabled: true,
  failureThreshold: 5,
  successThreshold: 3,
  timeoutMs: 30000,
  monitoringWindowMs: 60000
};

/**
 * Default load balancer configuration
 */
export const DEFAULT_LOAD_BALANCER_CONFIG: LoadBalancerConfig = {
  strategy: LoadBalancingStrategy.ROUND_ROBIN,
  backends: [],
  healthCheck: DEFAULT_HEALTH_CHECK_CONFIG,
  circuitBreaker: DEFAULT_CIRCUIT_BREAKER_CONFIG,
  stickySessions: false,
  stickySessionTtlSeconds: 300,
  maxRetries: 3,
  retryTimeoutMs: 1000,
  connectionTimeoutMs: 5000
};
