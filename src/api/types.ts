/**
 * Casper API Gateway - Type Definitions
 * 
 * TypeScript interfaces for the API gateway, middleware, and routes.
 * 
 * @module @casper/api/types
 */

/**
 * API response wrapper
 */
export interface ApiResponse<T = unknown> {
  /** Response status */
  status: 'success' | 'error';
  /** Response data */
  data?: T;
  /** Error message */
  error?: string;
  /** Error code */
  errorCode?: string;
  /** Response timestamp */
  timestamp: Date;
  /** Request ID */
  requestId: string;
  /** Pagination info */
  pagination?: PaginationInfo;
}

/**
 * Pagination information
 */
export interface PaginationInfo {
  /** Current page */
  page: number;
  /** Page size */
  pageSize: number;
  /** Total items */
  total: number;
  /** Total pages */
  totalPages: number;
  /** Has next page */
  hasNext: boolean;
  /** Has previous page */
  hasPrev: boolean;
}

/**
 * API request context
 */
export interface ApiRequestContext {
  /** Request ID */
  requestId: string;
  /** User ID (if authenticated) */
  userId?: string;
  /** User roles */
  roles?: string[];
  /** API key */
  apiKey?: string;
  /** Request timestamp */
  timestamp: Date;
  /** Client IP */
  clientIp?: string;
  /** User agent */
  userAgent?: string;
}

/**
 * Rate limit configuration
 */
export interface RateLimitConfig {
  /** Rate limiting enabled */
  enabled: boolean;
  /** Window size (ms) */
  windowMs: number;
  /** Maximum requests per window */
  maxRequests: number;
  /** Rate limit by IP */
  byIp: boolean;
  /** Rate limit by user */
  byUser: boolean;
  /** Rate limit by API key */
  byApiKey: boolean;
  /** Custom rate limits per route */
  routeLimits?: Record<string, { windowMs: number; maxRequests: number }>;
}

/**
 * Rate limit status
 */
export interface RateLimitStatus {
  /** Current request count */
  current: number;
  /** Maximum allowed */
  limit: number;
  /** Window reset time */
  resetAt: Date;
  /** Remaining requests */
  remaining: number;
}

/**
 * Authentication configuration
 */
export interface AuthConfig {
  /** Authentication enabled */
  enabled: boolean;
  /** JWT secret */
  jwtSecret: string;
  /** JWT expiration (seconds) */
  jwtExpiration: number;
  /** API key header */
  apiKeyHeader: string;
  /** Public routes (no auth required) */
  publicRoutes: string[];
  /** Admin routes */
  adminRoutes: string[];
}

/**
 * CORS configuration
 */
export interface CorsConfig {
  /** CORS enabled */
  enabled: boolean;
  /** Allowed origins */
  origins: string[];
  /** Allowed methods */
  methods: string[];
  /** Allowed headers */
  allowedHeaders: string[];
  /** Exposed headers */
  exposedHeaders: string[];
  /** Allow credentials */
  credentials: boolean;
  /** Max age (seconds) */
  maxAge: number;
}

/**
 * API Gateway configuration
 */
export interface ApiGatewayConfig {
  /** Gateway port */
  port: number;
  /** Gateway host */
  host: string;
  /** API prefix */
  apiPrefix: string;
  /** Environment */
  environment: 'development' | 'staging' | 'production';
  /** Rate limit configuration */
  rateLimit: RateLimitConfig;
  /** Authentication configuration */
  auth: AuthConfig;
  /** CORS configuration */
  cors: CorsConfig;
  /** Request timeout (ms) */
  requestTimeoutMs: number;
  /** Maximum request body size (bytes) */
  maxBodySize: number;
  /** Enable request logging */
  enableRequestLogging: boolean;
  /** Enable compression */
  enableCompression: boolean;
}

/**
 * Health check response
 */
export interface HealthCheckResponse {
  /** Service status */
  status: 'healthy' | 'unhealthy' | 'degraded';
  /** Service version */
  version: string;
  /** Uptime (seconds) */
  uptime: number;
  /** Timestamp */
  timestamp: Date;
  /** Component health */
  components: Record<string, { status: string; details?: string }>;
}

/**
 * Default rate limit configuration
 */
export const DEFAULT_RATE_LIMIT_CONFIG: RateLimitConfig = {
  enabled: true,
  windowMs: 60000,
  maxRequests: 100,
  byIp: true,
  byUser: true,
  byApiKey: true,
  routeLimits: {}
};

/**
 * Default authentication configuration
 */
export const DEFAULT_AUTH_CONFIG: AuthConfig = {
  enabled: true,
  jwtSecret: '',
  jwtExpiration: 3600,
  apiKeyHeader: 'X-API-Key',
  publicRoutes: ['/health', '/api/health'],
  adminRoutes: ['/api/admin']
};

/**
 * Default CORS configuration
 *
 * Origins are read from CORS_ALLOWED_ORIGINS (comma-separated).
 * In development, falls back to http://localhost:3000.
 * Wildcard origin ('*') with credentials is never permitted.
 */
export const DEFAULT_CORS_CONFIG: CorsConfig = {
  enabled: true,
  origins: (() => {
    const env = process.env.CORS_ALLOWED_ORIGINS;
    if (env) return env.split(',').map(o => o.trim()).filter(Boolean);
    if (process.env.NODE_ENV === 'development') return ['http://localhost:3000'];
    return [];
  })(),
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
  exposedHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'],
  credentials: true,
  maxAge: 86400
};

/**
 * Default API gateway configuration
 */
export const DEFAULT_API_GATEWAY_CONFIG: ApiGatewayConfig = {
  port: 3000,
  host: '0.0.0.0',
  apiPrefix: '/api',
  environment: 'development',
  rateLimit: DEFAULT_RATE_LIMIT_CONFIG,
  auth: DEFAULT_AUTH_CONFIG,
  cors: DEFAULT_CORS_CONFIG,
  requestTimeoutMs: 30000,
  maxBodySize: 1048576,
  enableRequestLogging: true,
  enableCompression: true
};
